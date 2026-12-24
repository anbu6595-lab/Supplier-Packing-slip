/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Scale,
  ClipboardList,
  Database,
  ShieldCheck,
  FilePlus2,
  CheckCircle2,
  AlertCircle,
  Info,
} from 'lucide-react';
import {
  ContainerCounters,
  DraftState,
  MasterPart,
  PackingSlipRecord,
  TabId,
  UserAccount,
} from './types';
import {
  DEFAULT_COUNTERS,
  createEmptyDraft,
  deleteSlipAcrossAccounts,
  loadAllPackingSlips,
  loadDraft,
  loadMasterParts,
  migrateLegacyDataIfNeeded,
  saveDraft,
  saveMasterParts,
  saveOrUpdateSlipAcrossAccounts,
} from './utils/storage';
import { loadAccounts, saveAccounts } from './utils/auth';
import {
  buildSlipQrText,
  computeOverallStatus,
  generateId,
  round2,
  todayIsoDate,
} from './utils/weight';
import { VerifyTab } from './components/VerifyTab';
import { ReportsTab } from './components/ReportsTab';
import { MasterSetupTab } from './components/MasterSetupTab';
import { AdminVerifyTab } from './components/AdminVerifyTab';
import { PrintableSlipModal } from './components/PrintableSlipModal';
import { ConfirmModal } from './components/ConfirmModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  auth,
  onAuthStateChanged,
  type User as FirebaseUser,
} from './lib/firebase';
import {
  deleteCloudPackingSlip,
  fetchCloudDraft,
  fetchCloudMasterParts,
  fetchCloudPackingSlips,
  fetchCloudSuppliers,
  syncCloudDraft,
  syncCloudMasterParts,
  syncCloudPackingSlip,
  syncCloudSuppliers,
} from './utils/cloudSync';
import {
  exportFullBackupExcel,
  exportFullBackupJson,
  parseBackupJsonFile,
} from './utils/backup';

const DEFAULT_WORKSPACE_ID = 'USR-ADMIN';
const DEFAULT_WORKSPACE_NAME = 'ADMIN';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const ALL_NAV_ITEMS: { id: TabId; labelEn: string; labelTa: string; icon: React.ReactNode }[] = [
  { id: 'verify', labelEn: 'Supplier Verify', labelTa: 'சப்ளையர் சரிபார்ப்பு', icon: <Scale className="w-5 h-5 shrink-0" /> },
  { id: 'reports', labelEn: 'Report Log', labelTa: 'அறிக்கை பட்டியல்', icon: <ClipboardList className="w-5 h-5 shrink-0" /> },
  { id: 'master', labelEn: 'Master Setup', labelTa: 'மாஸ்டர் அமைப்பு', icon: <Database className="w-5 h-5 shrink-0" /> },
  { id: 'admin', labelEn: 'Admin Verify', labelTa: 'அட்மின் சரிபார்ப்பு', icon: <ShieldCheck className="w-5 h-5 shrink-0" /> },
];

export default function App() {
  const [accounts, setAccounts] = useState<UserAccount[]>(() => {
    migrateLegacyDataIfNeeded();
    return loadAccounts();
  });

  const [activeTab, setActiveTab] = useState<TabId>('verify');
  const [masterParts, setMasterParts] = useState<MasterPart[]>(() => {
    migrateLegacyDataIfNeeded();
    return loadMasterParts(DEFAULT_WORKSPACE_ID);
  });
  const [slips, setSlips] = useState<PackingSlipRecord[]>(() => {
    migrateLegacyDataIfNeeded();
    return loadAllPackingSlips(loadAccounts());
  });
  const [draft, setDraft] = useState<DraftState>(() => {
    migrateLegacyDataIfNeeded();
    return loadDraft(DEFAULT_WORKSPACE_ID, '');
  });

  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [focusMasterPartId, setFocusMasterPartId] = useState<string | null>(null);
  const [printableSlip, setPrintableSlip] = useState<PackingSlipRecord | null>(null);
  const [confirmNewSlipOpen, setConfirmNewSlipOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setGoogleUser(user);
    });
    return () => unsub();
  }, []);

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      const id = Date.now();
      setToast({ id, message, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3400);
    },
    []
  );

  // Sync seamlessly with Cloud SQL if a Google auth session is already active
  useEffect(() => {
    if (!googleUser) return;
    let cancelled = false;
    void (async () => {
      const [cloudSups, cloudParts, cloudSlips, cloudDraft] = await Promise.all([
        fetchCloudSuppliers(),
        fetchCloudMasterParts(DEFAULT_WORKSPACE_ID),
        fetchCloudPackingSlips(),
        fetchCloudDraft(DEFAULT_WORKSPACE_ID),
      ]);
      if (cancelled) return;

      if (cloudSups && cloudSups.length > 0) {
        const localList = loadAccounts();
        const byId = new Map(localList.map((a) => [a.id, a]));
        const merged: UserAccount[] = cloudSups.map((cs) => {
          const localMatch = byId.get(cs.id);
          return {
            id: cs.id,
            username: cs.username,
            displayName: cs.displayName,
            role: cs.role,
            pinHash: localMatch?.pinHash ?? '',
            createdAt: cs.createdAt,
            updatedAt: cs.updatedAt,
          };
        });
        setAccounts(merged);
        saveAccounts(merged);
      }

      if (cloudParts && cloudParts.length > 0) {
        setMasterParts(cloudParts);
        saveMasterParts(DEFAULT_WORKSPACE_ID, cloudParts);
      }

      if (cloudSlips && cloudSlips.length > 0) {
        setSlips(cloudSlips);
      }

      if (cloudDraft && draft.items.length === 0 && cloudDraft.items.length > 0) {
        setDraft(cloudDraft);
        saveDraft(DEFAULT_WORKSPACE_ID, cloudDraft);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [googleUser?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save draft locally immediately + debounced sync to Cloud SQL if signed in
  useEffect(() => {
    const ok = saveDraft(DEFAULT_WORKSPACE_ID, draft);
    if (!ok) {
      notify('Storage full — try removing large proof photos', 'error');
    }
    if (!googleUser) return;
    const timer = window.setTimeout(() => {
      void syncCloudDraft(DEFAULT_WORKSPACE_ID, draft);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [draft, googleUser, notify]);

  const handleSaveAccounts = useCallback(
    (nextAccounts: UserAccount[]) => {
      setAccounts(nextAccounts);
      const ok = saveAccounts(nextAccounts);
      if (!ok) {
        notify('Unable to save accounts to localStorage', 'error');
      } else {
        setSlips(loadAllPackingSlips(nextAccounts));
      }
      if (googleUser) {
        void syncCloudSuppliers(nextAccounts);
      }
    },
    [googleUser, notify]
  );

  const handleSaveMasterParts = useCallback(
    (nextParts: MasterPart[]) => {
      setMasterParts(nextParts);
      const ok = saveMasterParts(DEFAULT_WORKSPACE_ID, nextParts);
      if (!ok) {
        notify('Unable to save master list to localStorage', 'error');
      }
      if (googleUser) {
        void syncCloudMasterParts(DEFAULT_WORKSPACE_ID, DEFAULT_WORKSPACE_NAME, nextParts);
      }
    },
    [googleUser, notify]
  );

  const handleUpdateDraft = useCallback((updater: (prev: DraftState) => DraftState) => {
    setDraft((prev) => updater(prev));
  }, []);

  const startFreshSlip = useCallback(
    (keepSupplier = true) => {
      const supplierToKeep = keepSupplier ? draft.header.supplierName : '';
      setDraft(createEmptyDraft(supplierToKeep));
      setActiveTab('verify');
      setConfirmNewSlipOpen(false);
      notify('New packing slip ready / புதிய சிலிப் தயார்', 'info');
    },
    [draft.header.supplierName, notify]
  );

  const handleRequestNewSlip = useCallback(() => {
    const hasUnsavedWork =
      draft.items.length > 0 ||
      Boolean(draft.header.slipNo.trim()) ||
      Boolean(draft.header.vehicleNo.trim()) ||
      Boolean(draft.photoDataUrl) ||
      Boolean(draft.editingSlipId);

    if (hasUnsavedWork) {
      setConfirmNewSlipOpen(true);
    } else {
      startFreshSlip(true);
    }
  }, [draft, startFreshSlip]);

  const handleCompleteSlip = useCallback(() => {
    const { header, items, photoDataUrl, editingSlipId } = draft;
    const totalQty = items.reduce((s, i) => s + i.supplierQty, 0);
    const totalStdWeightG = round2(items.reduce((s, i) => s + i.stdWeightG, 0));
    const totalActualWeightG = round2(items.reduce((s, i) => s + i.actualWeightG, 0));
    const overallStatus = computeOverallStatus(items);
    const now = new Date().toISOString();

    const existingSlip = editingSlipId
      ? slips.find((s) => s.id === editingSlipId)
      : undefined;

    const baseSlip: Omit<PackingSlipRecord, 'qrText'> = {
      id: existingSlip ? existingSlip.id : generateId('SLP'),
      slipNo: header.slipNo.trim().toUpperCase(),
      supplierName: header.supplierName.trim(),
      vehicleNo: header.vehicleNo.trim().toUpperCase(),
      tripNo: header.tripNo.trim(),
      date: header.date || todayIsoDate(),
      items,
      totalQty,
      totalStdWeightG,
      totalActualWeightG,
      overallStatus,
      photoDataUrl,
      createdAt: existingSlip ? existingSlip.createdAt : now,
      updatedAt: now,
      editedCount: existingSlip ? existingSlip.editedCount + 1 : 0,
    };

    const fullSlip: PackingSlipRecord = {
      ...baseSlip,
      qrText: buildSlipQrText(baseSlip),
    };

    const saved = saveOrUpdateSlipAcrossAccounts(accounts, DEFAULT_WORKSPACE_ID, fullSlip);
    if (!saved) {
      notify(
        'localStorage is full! Remove the proof photo or delete old reports.',
        'error'
      );
      return;
    }

    setSlips(loadAllPackingSlips(accounts));

    if (googleUser) {
      void syncCloudPackingSlip(DEFAULT_WORKSPACE_ID, DEFAULT_WORKSPACE_NAME, fullSlip);
    }

    setPrintableSlip(fullSlip);
    setDraft(createEmptyDraft(header.supplierName));
    notify(
      existingSlip
        ? `Slip ${fullSlip.slipNo} updated / புதுப்பிக்கப்பட்டது`
        : `Slip ${fullSlip.slipNo} completed & saved / சேமிக்கப்பட்டது`,
      'success'
    );
  }, [accounts, draft, slips, googleUser, notify]);

  const handleEditFinalizedSlip = useCallback(
    (slip: PackingSlipRecord) => {
      const counters: ContainerCounters = { ...DEFAULT_COUNTERS };
      for (const item of slip.items) {
        const current = counters[item.containerType] || 1;
        if (item.containerSeq >= current) {
          counters[item.containerType] = item.containerSeq + 1;
        }
      }

      setDraft({
        header: {
          supplierName: slip.supplierName,
          slipNo: slip.slipNo,
          vehicleNo: slip.vehicleNo,
          tripNo: slip.tripNo,
          date: slip.date,
          locked: true,
        },
        items: slip.items,
        photoDataUrl: slip.photoDataUrl,
        counters,
        editingSlipId: slip.id,
      });

      setPrintableSlip(null);
      setActiveTab('verify');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify(`Loaded Slip ${slip.slipNo} for editing`, 'info');
    },
    [notify]
  );

  const handleDeleteSlip = useCallback(
    (slipId: string) => {
      deleteSlipAcrossAccounts(accounts, slipId);
      setSlips(loadAllPackingSlips(accounts));
      if (googleUser) {
        void deleteCloudPackingSlip(slipId);
      }
      if (printableSlip?.id === slipId) setPrintableSlip(null);
      notify('Packing slip deleted / நீக்கப்பட்டது', 'info');
    },
    [accounts, googleUser, printableSlip, notify]
  );

  const handleExportBackupJson = useCallback(() => {
    exportFullBackupJson({
      supplierScope: 'workspace',
      accounts,
      masterParts,
      packingSlips: slips,
    });
    notify('Full JSON backup downloaded / காப்புப்பிரதி சேமிக்கப்பட்டது', 'success');
  }, [accounts, masterParts, slips, notify]);

  const handleExportBackupExcel = useCallback(() => {
    exportFullBackupExcel(masterParts, slips, accounts, 'workspace');
    notify('Full Excel backup downloaded / எக்செல் காப்புப்பிரதி சேமிக்கப்பட்டது', 'success');
  }, [accounts, masterParts, slips, notify]);

  const handleRestoreBackupFile = useCallback(
    async (file: File) => {
      try {
        const backup = await parseBackupJsonFile(file);

        if (backup.masterParts.length > 0) {
          const map = new Map(masterParts.map((p) => [p.partNo.toUpperCase(), p]));
          for (const p of backup.masterParts) {
            if (!p?.partNo) continue;
            map.set(p.partNo.toUpperCase(), p);
          }
          handleSaveMasterParts(Array.from(map.values()));
        }

        if (backup.packingSlips.length > 0) {
          const slipMap = new Map(slips.map((s) => [s.id, s]));
          for (const s of backup.packingSlips) {
            if (!s?.id) continue;
            slipMap.set(s.id, s);
          }
          const mergedSlips = Array.from(slipMap.values()).sort((a, b) =>
            (b.updatedAt || '').localeCompare(a.updatedAt || '')
          );
          mergedSlips.forEach((s) => {
            saveOrUpdateSlipAcrossAccounts(accounts, DEFAULT_WORKSPACE_ID, s);
            if (googleUser) {
              void syncCloudPackingSlip(DEFAULT_WORKSPACE_ID, DEFAULT_WORKSPACE_NAME, s);
            }
          });
          setSlips(loadAllPackingSlips(accounts));
        }

        if (backup.accounts && backup.accounts.length > 0) {
          const accMap = new Map(accounts.map((a) => [a.username.toUpperCase(), a]));
          for (const a of backup.accounts) {
            if (!a?.username) continue;
            accMap.set(a.username.toUpperCase(), a);
          }
          handleSaveAccounts(Array.from(accMap.values()));
        }

        notify(
          `Restored ${backup.masterParts.length} parts & ${backup.packingSlips.length} slips / மீட்டெடுக்கப்பட்டது`,
          'success'
        );
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Failed to restore backup file',
          'error'
        );
      }
    },
    [masterParts, slips, accounts, googleUser, handleSaveMasterParts, handleSaveAccounts, notify]
  );

  const handleJumpToMasterPart = useCallback((partId: string) => {
    setFocusMasterPartId(partId);
    setActiveTab('master');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const missingMasterCount = masterParts.filter((p) => !p.unitWeightG || p.unitWeightG <= 0).length;
  const totalSavedContainers = slips.reduce((sum, s) => sum + s.items.length, 0);

  const tabCounts: Record<TabId, number> = {
    verify: draft.items.length,
    reports: slips.length,
    master: masterParts.length,
    admin: totalSavedContainers,
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f1f5f9] text-slate-900">
      {/* Dark Navy Brand Header (#0f172a) with Emerald Weighing Scale Badge */}
      <header className="sticky top-0 z-30 bg-[#0f172a] border-b border-slate-800 shadow-md pt-safe no-print">
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Emerald Scale Icon Badge + Bold White Title + Emerald Tamil Subtitle */}
          <button
            type="button"
            onClick={() => setActiveTab('verify')}
            className="flex items-center gap-3 text-left min-w-0 group"
          >
            <div className="w-11 h-11 rounded-2xl bg-[#10b981] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:bg-emerald-400 transition">
              <Scale className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-sm sm:text-xl font-extrabold tracking-tight text-white leading-tight truncate">
                Supplier Weight Verification
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-[#10b981] leading-snug truncate mt-0.5">
                சப்ளையர் எடை சரிபார்ப்பு — Master Weight Fix
              </div>
            </div>
          </button>

          {/* Right: Install App + New Slip */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton
              onInstalled={() =>
                notify('App installed! / ஆப் இன்ஸ்டால் செய்யப்பட்டது', 'success')
              }
            />
            <button
              type="button"
              onClick={handleRequestNewSlip}
              className="min-h-[40px] px-3 sm:px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition"
            >
              <FilePlus2 className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">New Slip</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-12 space-y-5 print-main-unwrapped">
        {/* All 4 Rounded Card Navigation Tabs Directly Accessible */}
        <nav
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print"
          aria-label="Workspace sections"
        >
          {ALL_NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const count = tabCounts[item.id];
            const showMissingAlert = item.id === 'master' && missingMasterCount > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[68px] rounded-2xl px-4 py-3 flex items-center justify-between gap-2.5 text-left transition active:scale-[0.99] border ${
                  active
                    ? 'bg-[#0f172a] border-[#0f172a] text-white shadow-md'
                    : 'bg-white border-slate-200 text-slate-900 hover:border-slate-300 shadow-sm'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      active ? 'bg-white/12 text-[#10b981]' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold leading-tight truncate">
                      {item.labelEn}
                    </div>
                    <div
                      className={`text-[11px] leading-snug truncate mt-0.5 ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {item.labelTa}
                    </div>
                  </div>
                </div>

                {/* Count Badge Pill */}
                <div className="flex flex-col items-end shrink-0 gap-1">
                  <span
                    className={`min-w-[28px] px-2.5 py-0.5 rounded-full text-xs font-mono font-bold text-center tabular-nums ${
                      active
                        ? 'bg-[#10b981] text-slate-950'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {count}
                  </span>
                  {showMissingAlert && (
                    <span
                      className={`text-[10px] font-bold tabular-nums whitespace-nowrap ${
                        active ? 'text-red-300' : 'text-red-600'
                      }`}
                    >
                      {missingMasterCount} no wt
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </nav>

        {activeTab === 'verify' && (
          <VerifyTab
            masterParts={masterParts}
            draft={draft}
            onUpdateDraft={handleUpdateDraft}
            onCompleteSlip={handleCompleteSlip}
            onRequestNewSlip={handleRequestNewSlip}
            onJumpToMasterPart={handleJumpToMasterPart}
            onJumpToMaster={() => setActiveTab('master')}
            onNotify={notify}
            suppressInlinePrint={Boolean(printableSlip)}
          />
        )}

        {activeTab === 'reports' && (
          <div className="no-print">
            <ReportsTab
              slips={slips}
              onViewSlip={(slip) => setPrintableSlip(slip)}
              onEditSlip={handleEditFinalizedSlip}
              onDeleteSlip={handleDeleteSlip}
              onNotify={notify}
            />
          </div>
        )}

        {activeTab === 'master' && (
          <div className="no-print">
            <MasterSetupTab
              parts={masterParts}
              onSaveParts={handleSaveMasterParts}
              focusPartId={focusMasterPartId}
              onClearFocusPart={() => setFocusMasterPartId(null)}
              onNotify={notify}
              onExportBackupJson={handleExportBackupJson}
              onExportBackupExcel={handleExportBackupExcel}
              onRestoreBackupFile={handleRestoreBackupFile}
            />
          </div>
        )}

        {activeTab === 'admin' && (
          <div className="no-print">
            <AdminVerifyTab
              slips={slips}
              accounts={accounts}
              onSaveAccounts={handleSaveAccounts}
              onViewSlip={(slip) => setPrintableSlip(slip)}
              onNotify={notify}
            />
          </div>
        )}
      </main>

      {/* Printable Slip + QR Modal */}
      <PrintableSlipModal
        slip={printableSlip}
        onClose={() => setPrintableSlip(null)}
        onEditSlip={handleEditFinalizedSlip}
        onNotify={notify}
      />

      {/* Confirm New Packing Slip Modal */}
      <ConfirmModal
        open={confirmNewSlipOpen}
        title="Start New Packing Slip? / புதிய சிலிப்?"
        description="This clears Vehicle No, Trip No, Slip No, draft items, and photo for a fresh slip. Supplier Name will be kept editable/lockable for the next slip."
        confirmLabel="Start New Slip / புதிய சிலிப்"
        onConfirm={() => startFreshSlip(true)}
        onCancel={() => setConfirmNewSlipOpen(false)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className="fixed bottom-6 right-4 left-4 md:left-auto z-50 md:max-w-sm pointer-events-none no-print"
          role="status"
          aria-live="polite"
        >
          <div
            className={`rounded-xl px-4 py-3 shadow-lg border text-sm font-bold flex items-center gap-2.5 ${
              toast.tone === 'success'
                ? 'bg-emerald-700 border-emerald-800 text-white'
                : toast.tone === 'error'
                  ? 'bg-red-700 border-red-800 text-white'
                  : 'bg-slate-900 border-slate-950 text-white'
            }`}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : toast.tone === 'error' ? (
              <AlertCircle className="w-5 h-5 shrink-0" />
            ) : (
              <Info className="w-5 h-5 shrink-0" />
            )}
            <span className="leading-snug">{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
