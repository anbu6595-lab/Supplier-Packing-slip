/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Scale,
  ClipboardList,
  Database,
  ShieldCheck,
  FilePlus2,
  CheckCircle2,
  AlertCircle,
  Info,
  LogOut,
  UserCheck,
} from 'lucide-react';
import {
  AuthSession,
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
  loadPackingSlips,
  migrateLegacyDataIfNeeded,
  saveDraft,
  saveMasterParts,
  saveOrUpdateSlipAcrossAccounts,
  savePackingSlips,
} from './utils/storage';
import {
  clearActiveSession,
  loadAccounts,
  loadActiveSession,
  saveAccounts,
  saveActiveSession,
} from './utils/auth';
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
import { LoginScreen } from './components/LoginScreen';
import {
  auth,
  logOutFirebase,
  onAuthStateChanged,
  signInWithGoogle,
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

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const ALL_NAV_ITEMS: { id: TabId; labelEn: string; labelTa: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
  { id: 'verify', labelEn: 'Supplier Verify', labelTa: 'சப்ளையர் சரிபார்ப்பு', icon: <Scale className="w-5 h-5 shrink-0" /> },
  { id: 'reports', labelEn: 'Report Log', labelTa: 'அறிக்கை பட்டியல்', icon: <ClipboardList className="w-5 h-5 shrink-0" /> },
  { id: 'master', labelEn: 'Master Setup', labelTa: 'மாஸ்டர் அமைப்பு', icon: <Database className="w-5 h-5 shrink-0" /> },
  { id: 'admin', labelEn: 'Admin Verify', labelTa: 'அட்மின் சரிபார்ப்பு', icon: <ShieldCheck className="w-5 h-5 shrink-0" />, adminOnly: true },
];

export default function App() {
  // Ensure legacy pre-auth data is safely preserved in ADMIN scope once
  useEffect(() => {
    migrateLegacyDataIfNeeded();
  }, []);

  const [accounts, setAccounts] = useState<UserAccount[]>(() => {
    migrateLegacyDataIfNeeded();
    return loadAccounts();
  });

  const [currentUser, setCurrentUser] = useState<AuthSession | null>(() => {
    migrateLegacyDataIfNeeded();
    return loadActiveSession();
  });

  const [activeTab, setActiveTab] = useState<TabId>('verify');
  const [masterParts, setMasterParts] = useState<MasterPart[]>([]);
  const [slips, setSlips] = useState<PackingSlipRecord[]>([]);
  const [draft, setDraft] = useState<DraftState>(() => createEmptyDraft());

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

  // Load strictly the authenticated user's isolated Master Data, Draft, and Slips
  useEffect(() => {
    if (!currentUser) {
      setMasterParts([]);
      setSlips([]);
      setDraft(createEmptyDraft());
      return;
    }

    const userMaster = loadMasterParts(currentUser.userId);
    const defaultSupName = currentUser.role === 'supplier' ? currentUser.displayName : '';
    const userDraft = loadDraft(currentUser.userId, defaultSupName);
    const visibleSlips =
      currentUser.role === 'admin'
        ? loadAllPackingSlips(accounts)
        : loadPackingSlips(currentUser.userId);

    setMasterParts(userMaster);
    setDraft(userDraft);
    setSlips(visibleSlips);

    if (currentUser.role === 'supplier' && activeTab === 'admin') {
      setActiveTab('verify');
    }

    // Pull latest persistent records from Cloud SQL when Google account is connected
    if (googleUser) {
      let cancelled = false;
      void (async () => {
        const [cloudSups, cloudParts, cloudSlips, cloudDraft] = await Promise.all([
          fetchCloudSuppliers(),
          fetchCloudMasterParts(currentUser.userId),
          currentUser.role === 'admin'
            ? fetchCloudPackingSlips()
            : fetchCloudPackingSlips(currentUser.userId),
          fetchCloudDraft(currentUser.userId),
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
        } else {
          // Seed cloud with existing local accounts on first cloud connect
          void syncCloudSuppliers(loadAccounts());
        }

        if (cloudParts && cloudParts.length > 0) {
          setMasterParts(cloudParts);
          saveMasterParts(currentUser.userId, cloudParts);
        } else if (userMaster.length > 0) {
          void syncCloudMasterParts(currentUser.userId, currentUser.username, userMaster);
        }

        if (cloudSlips && cloudSlips.length > 0) {
          setSlips(cloudSlips);
          if (currentUser.role !== 'admin') {
            savePackingSlips(currentUser.userId, cloudSlips);
          }
        } else if (visibleSlips.length > 0) {
          visibleSlips.forEach((s) => {
            void syncCloudPackingSlip(currentUser.userId, currentUser.username, s);
          });
        }

        if (cloudDraft && userDraft.items.length === 0 && cloudDraft.items.length > 0) {
          setDraft(cloudDraft);
          saveDraft(currentUser.userId, cloudDraft);
        }
      })();

      return () => {
        cancelled = true;
      };
    }
  }, [currentUser?.userId, currentUser?.role, googleUser?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save draft locally immediately + debounced sync to Cloud SQL
  useEffect(() => {
    if (!currentUser) return;
    const ok = saveDraft(currentUser.userId, draft);
    if (!ok) {
      notify('Storage full — try removing large proof photos', 'error');
    }
    if (!googleUser) return;
    const timer = window.setTimeout(() => {
      void syncCloudDraft(currentUser.userId, draft);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [currentUser, draft, googleUser, notify]);

  const handleGoogleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      notify('Google account connected / சேமிப்பு இணைக்கப்பட்டது', 'success');
    } catch {
      notify('Google sign-in cancelled or failed', 'error');
    }
  }, [notify]);

  const handleGoogleSignOut = useCallback(async () => {
    try {
      await logOutFirebase();
      notify('Google account disconnected', 'info');
    } catch {
      notify('Could not sign out of Google', 'error');
    }
  }, [notify]);

  const handleLoginSuccess = useCallback(
    (session: AuthSession) => {
      saveActiveSession(session);
      setAccounts(loadAccounts());
      setCurrentUser(session);
      setActiveTab('verify');
      notify(`Welcome ${session.displayName} / வருக!`, 'success');
    },
    [notify]
  );

  const handleLogout = useCallback(() => {
    clearActiveSession();
    setPrintableSlip(null);
    setConfirmNewSlipOpen(false);
    setFocusMasterPartId(null);
    setMasterParts([]);
    setSlips([]);
    setDraft(createEmptyDraft());
    setActiveTab('verify');
    setCurrentUser(null);
  }, []);

  const handleSaveAccounts = useCallback(
    (nextAccounts: UserAccount[]) => {
      setAccounts(nextAccounts);
      const ok = saveAccounts(nextAccounts);
      if (!ok) {
        notify('Unable to save accounts to localStorage', 'error');
      } else if (currentUser?.role === 'admin') {
        setSlips(loadAllPackingSlips(nextAccounts));
      }
      if (googleUser) {
        void syncCloudSuppliers(nextAccounts);
      }
    },
    [currentUser, googleUser, notify]
  );

  const handleSaveMasterParts = useCallback(
    (nextParts: MasterPart[]) => {
      if (!currentUser) return;
      setMasterParts(nextParts);
      const ok = saveMasterParts(currentUser.userId, nextParts);
      if (!ok) {
        notify('Unable to save master list to localStorage', 'error');
      }
      if (googleUser) {
        void syncCloudMasterParts(currentUser.userId, currentUser.username, nextParts);
      }
    },
    [currentUser, googleUser, notify]
  );

  const handleUpdateDraft = useCallback((updater: (prev: DraftState) => DraftState) => {
    setDraft((prev) => updater(prev));
  }, []);

  const startFreshSlip = useCallback(
    (keepSupplier = true) => {
      const supplierToKeep = keepSupplier
        ? draft.header.supplierName ||
          (currentUser?.role === 'supplier' ? currentUser.displayName : '')
        : '';
      setDraft(createEmptyDraft(supplierToKeep));
      setActiveTab('verify');
      setConfirmNewSlipOpen(false);
      notify('New packing slip ready / புதிய சிலிப் தயார்', 'info');
    },
    [draft.header.supplierName, currentUser, notify]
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
    if (!currentUser) return;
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

    let saved = false;
    if (currentUser.role === 'admin') {
      saved = saveOrUpdateSlipAcrossAccounts(accounts, currentUser.userId, fullSlip);
      if (saved) setSlips(loadAllPackingSlips(accounts));
    } else {
      const userSlips = loadPackingSlips(currentUser.userId);
      const nextUserSlips = existingSlip
        ? userSlips.map((s) => (s.id === existingSlip.id ? fullSlip : s))
        : [fullSlip, ...userSlips];
      saved = savePackingSlips(currentUser.userId, nextUserSlips);
      if (saved) setSlips(nextUserSlips);
    }

    if (!saved) {
      notify(
        'localStorage is full! Remove the proof photo or delete old reports.',
        'error'
      );
      return;
    }

    if (googleUser) {
      void syncCloudPackingSlip(currentUser.userId, currentUser.username, fullSlip);
    }

    setPrintableSlip(fullSlip);
    setDraft(createEmptyDraft(header.supplierName));
    notify(
      existingSlip
        ? `Slip ${fullSlip.slipNo} updated / புதுப்பிக்கப்பட்டது`
        : `Slip ${fullSlip.slipNo} completed & saved / சேமிக்கப்பட்டது`,
      'success'
    );
  }, [currentUser, accounts, draft, slips, googleUser, notify]);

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
      if (!currentUser) return;
      if (currentUser.role === 'admin') {
        deleteSlipAcrossAccounts(accounts, slipId);
        setSlips(loadAllPackingSlips(accounts));
      } else {
        const next = loadPackingSlips(currentUser.userId).filter((s) => s.id !== slipId);
        savePackingSlips(currentUser.userId, next);
        setSlips(next);
      }
      if (googleUser) {
        void deleteCloudPackingSlip(slipId);
      }
      if (printableSlip?.id === slipId) setPrintableSlip(null);
      notify('Packing slip deleted / நீக்கப்பட்டது', 'info');
    },
    [currentUser, accounts, googleUser, printableSlip, notify]
  );

  const handleExportBackupJson = useCallback(() => {
    if (!currentUser) return;
    exportFullBackupJson({
      supplierScope: currentUser.username,
      accounts: currentUser.role === 'admin' ? accounts : undefined,
      masterParts,
      packingSlips: slips,
    });
    notify('Full JSON backup downloaded / காப்புப்பிரதி சேமிக்கப்பட்டது', 'success');
  }, [currentUser, accounts, masterParts, slips, notify]);

  const handleExportBackupExcel = useCallback(() => {
    if (!currentUser) return;
    exportFullBackupExcel(
      masterParts,
      slips,
      currentUser.role === 'admin' ? accounts : undefined,
      currentUser.username
    );
    notify('Full Excel backup downloaded / எக்செல் காப்புப்பிரதி சேமிக்கப்பட்டது', 'success');
  }, [currentUser, accounts, masterParts, slips, notify]);

  const handleRestoreBackupFile = useCallback(
    async (file: File) => {
      if (!currentUser) return;
      try {
        const backup = await parseBackupJsonFile(file);

        // Merge master parts cleanly by partNo (case-insensitive)
        if (backup.masterParts.length > 0) {
          const map = new Map(masterParts.map((p) => [p.partNo.toUpperCase(), p]));
          for (const p of backup.masterParts) {
            if (!p?.partNo) continue;
            map.set(p.partNo.toUpperCase(), p);
          }
          const mergedParts = Array.from(map.values());
          handleSaveMasterParts(mergedParts);
        }

        // Merge packing slips cleanly by slip.id
        if (backup.packingSlips.length > 0) {
          const slipMap = new Map(slips.map((s) => [s.id, s]));
          for (const s of backup.packingSlips) {
            if (!s?.id) continue;
            slipMap.set(s.id, s);
          }
          const mergedSlips = Array.from(slipMap.values()).sort((a, b) =>
            (b.updatedAt || '').localeCompare(a.updatedAt || '')
          );
          if (currentUser.role === 'admin') {
            mergedSlips.forEach((s) => {
              saveOrUpdateSlipAcrossAccounts(accounts, currentUser.userId, s);
              if (googleUser) {
                void syncCloudPackingSlip(currentUser.userId, currentUser.username, s);
              }
            });
            setSlips(loadAllPackingSlips(accounts));
          } else {
            savePackingSlips(currentUser.userId, mergedSlips);
            setSlips(mergedSlips);
            if (googleUser) {
              mergedSlips.forEach((s) => {
                void syncCloudPackingSlip(currentUser.userId, currentUser.username, s);
              });
            }
          }
        }

        // Admin may also restore supplier accounts safely
        if (currentUser.role === 'admin' && backup.accounts && backup.accounts.length > 0) {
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
    [currentUser, masterParts, slips, accounts, googleUser, handleSaveMasterParts, handleSaveAccounts, notify]
  );

  const handleJumpToMasterPart = useCallback((partId: string) => {
    setFocusMasterPartId(partId);
    setActiveTab('master');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const visibleNavItems = useMemo(
    () =>
      ALL_NAV_ITEMS.filter(
        (item) => !item.adminOnly || currentUser?.role === 'admin'
      ),
    [currentUser?.role]
  );

  // STRICT AUTHENTICATION GATE:
  // Render ONLY the full-screen Login Screen when no valid user session exists.
  // No header, nav tabs, forms, or master data exist in the DOM prior to login.
  if (!currentUser) {
    return (
      <>
        <LoginScreen
          onLoginSuccess={handleLoginSuccess}
          onNotify={notify}
          googleEmail={googleUser?.email ?? null}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
        />
        {toast && (
          <div
            className="fixed bottom-6 right-4 left-4 md:left-auto z-50 md:max-w-sm pointer-events-none"
            role="status"
            aria-live="polite"
          >
            <div className="rounded-xl px-4 py-3 shadow-lg bg-slate-900 border border-slate-700 text-white text-sm font-bold flex items-center gap-2">
              <Info className="w-4 h-4 text-[#10b981] shrink-0" />
              <span>{toast.message}</span>
            </div>
          </div>
        )}
      </>
    );
  }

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
                {currentUser.username} · {currentUser.role === 'admin' ? 'Admin' : currentUser.displayName}
              </div>
            </div>
          </button>

          {/* Right: Supplier Username Badge + Install App + New Slip + Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full bg-emerald-500/15 border border-[#10b981]/50 text-[#10b981] font-mono text-xs font-bold whitespace-nowrap"
              title={`Logged in as ${currentUser.displayName}`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              {currentUser.username}
            </span>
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
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout / வெளியேறு"
              title="Logout / வெளியேறு"
              className="min-h-[40px] px-3 sm:px-4 rounded-full bg-red-600/90 hover:bg-red-600 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Logout / வெளியேறு</span>
              <span className="md:hidden">Exit</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-12 space-y-5 print-main-unwrapped">
        {/* Rounded Card Navigation Tabs (3 for Supplier, 4 for Admin) */}
        <nav
          className={`grid grid-cols-2 ${
            visibleNavItems.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          } gap-3 no-print`}
          aria-label="Workspace sections"
        >
          {visibleNavItems.map((item) => {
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

        {activeTab === 'admin' && currentUser.role === 'admin' && (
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
