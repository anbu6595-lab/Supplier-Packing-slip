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
} from './types';
import {
  DEFAULT_COUNTERS,
  createEmptyDraft,
  loadDraft,
  loadMasterParts,
  loadPackingSlips,
  saveDraft,
  saveMasterParts,
  savePackingSlips,
} from './utils/storage';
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

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const NAV_ITEMS: { id: TabId; labelEn: string; labelTa: string; icon: React.ReactNode }[] = [
  { id: 'verify', labelEn: 'Verify', labelTa: 'சரிபார்ப்பு', icon: <Scale className="w-5 h-5" /> },
  { id: 'reports', labelEn: 'Reports', labelTa: 'அறிக்கை', icon: <ClipboardList className="w-5 h-5" /> },
  { id: 'master', labelEn: 'Master', labelTa: 'மாஸ்டர்', icon: <Database className="w-5 h-5" /> },
  { id: 'admin', labelEn: 'Admin', labelTa: 'அட்மின்', icon: <ShieldCheck className="w-5 h-5" /> },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('verify');
  const [masterParts, setMasterParts] = useState<MasterPart[]>(() => loadMasterParts());
  const [slips, setSlips] = useState<PackingSlipRecord[]>(() => loadPackingSlips());
  const [draft, setDraft] = useState<DraftState>(() => loadDraft());

  const [focusMasterPartId, setFocusMasterPartId] = useState<string | null>(null);
  const [printableSlip, setPrintableSlip] = useState<PackingSlipRecord | null>(null);
  const [confirmNewSlipOpen, setConfirmNewSlipOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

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

  // Persist draft automatically to localStorage
  useEffect(() => {
    const ok = saveDraft(draft);
    if (!ok) {
      notify('Storage full — try removing large proof photos', 'error');
    }
  }, [draft, notify]);

  const handleSaveMasterParts = useCallback(
    (nextParts: MasterPart[]) => {
      setMasterParts(nextParts);
      const ok = saveMasterParts(nextParts);
      if (!ok) {
        notify('Unable to save master list to localStorage', 'error');
      }
    },
    [notify]
  );

  const handleUpdateDraft = useCallback((updater: (prev: DraftState) => DraftState) => {
    setDraft((prev) => updater(prev));
  }, []);

  const startFreshSlip = useCallback(
    (keepSupplier = true) => {
      // Clear Vehicle No, Trip No, and Slip No so they are entered fresh,
      // while keeping Supplier Name editable/lockable per slip.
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

    const nextSlips = existingSlip
      ? slips.map((s) => (s.id === existingSlip.id ? fullSlip : s))
      : [fullSlip, ...slips];

    const saved = savePackingSlips(nextSlips);
    if (!saved) {
      notify(
        'localStorage is full! Remove the proof photo or delete old reports.',
        'error'
      );
      return;
    }

    setSlips(nextSlips);
    setPrintableSlip(fullSlip);
    // Reset draft for next slip (clears Vehicle No, Trip No, Slip No; keeps Supplier Name)
    setDraft(createEmptyDraft(header.supplierName));
    notify(
      existingSlip
        ? `Slip ${fullSlip.slipNo} updated / புதுப்பிக்கப்பட்டது`
        : `Slip ${fullSlip.slipNo} completed & saved / சேமிக்கப்பட்டது`,
      'success'
    );
  }, [draft, slips, notify]);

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
      const next = slips.filter((s) => s.id !== slipId);
      setSlips(next);
      savePackingSlips(next);
      if (printableSlip?.id === slipId) setPrintableSlip(null);
      notify('Packing slip deleted / நீக்கப்பட்டது', 'info');
    },
    [slips, printableSlip, notify]
  );

  const handleJumpToMasterPart = useCallback((partId: string) => {
    setFocusMasterPartId(partId);
    setActiveTab('master');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const missingMasterCount = masterParts.filter((p) => !p.unitWeightG || p.unitWeightG <= 0).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F8] text-slate-900">
      {/* Clean Single-Row Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 md:gap-6 no-print">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('verify')}
          className="text-sm sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink min-w-0 truncate"
        >
          Supplier Weight Check
        </button>

        {/* Zone 2: Desktop single-line nav links */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-semibold shrink-0">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-4 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-blue-700 font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.labelEn}
                {item.id === 'master' && missingMasterCount > 0 && (
                  <span className="ml-1.5 text-xs font-mono font-bold text-red-600">
                    ({missingMasterCount})
                  </span>
                )}
                {active && (
                  <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-blue-700 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install App + New Slip actions */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton
            onInstalled={() =>
              notify('App installed! / ஆப் இன்ஸ்டால் செய்யப்பட்டது', 'success')
            }
          />
          <button
            type="button"
            onClick={handleRequestNewSlip}
            className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition"
          >
            <FilePlus2 className="w-4 h-4 shrink-0" />
            <span>New Slip</span>
          </button>
        </div>
      </header>

      {/* Main Content Area (generous bottom padding on mobile for fixed tab bar) */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-10 no-print">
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
          />
        )}

        {activeTab === 'reports' && (
          <ReportsTab
            slips={slips}
            onViewSlip={(slip) => setPrintableSlip(slip)}
            onEditSlip={handleEditFinalizedSlip}
            onDeleteSlip={handleDeleteSlip}
            onNotify={notify}
          />
        )}

        {activeTab === 'master' && (
          <MasterSetupTab
            parts={masterParts}
            onSaveParts={handleSaveMasterParts}
            focusPartId={focusMasterPartId}
            onClearFocusPart={() => setFocusMasterPartId(null)}
            onNotify={notify}
          />
        )}

        {activeTab === 'admin' && (
          <AdminVerifyTab
            slips={slips}
            onViewSlip={(slip) => setPrintableSlip(slip)}
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (64px height; top+bottom <= 15% of viewport height) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-16 pb-safe no-print"
        aria-label="Primary navigation"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition ${
                active ? 'text-blue-700 font-bold' : 'text-slate-500 font-medium'
              }`}
            >
              {item.icon}
              <span className="text-[11px] leading-none whitespace-nowrap">
                {item.labelEn}
                {item.id === 'master' && missingMasterCount > 0 && (
                  <span className="text-red-600 font-bold"> *</span>
                )}
              </span>
            </button>
          );
        })}
      </nav>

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
          className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto z-50 md:max-w-sm pointer-events-none no-print"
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
