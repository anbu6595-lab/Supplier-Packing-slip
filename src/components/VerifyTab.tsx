import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Lock,
  Unlock,
  Plus,
  Minus,
  ChevronRight,
  Search,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  X,
  RotateCcw,
  Package,
  Box,
  Layers,
  Archive,
  Printer,
} from 'lucide-react';
import {
  ContainerType,
  DraftState,
  MasterPart,
  VerifiedItem,
  WeightUnit,
} from '../types';
import {
  CONTAINER_META,
  CONTAINER_TYPES,
  calculateVerification,
  formatContainerCode,
  formatWeightG,
  formatWeightKg,
  generateId,
  round2,
} from '../utils/weight';
import { downloadBagQrPng } from '../utils/qrSticker';
import { compressProofPhoto, estimateDataUrlKb } from '../utils/photo';
import { StatusLabel, statusSurfaceClasses } from './StatusLabel';
import { ConfirmModal } from './ConfirmModal';
import { PhotoViewerModal } from './PhotoViewerModal';
import { PackingSlipDocument } from './PackingSlipDocument';
import { WhatsAppShareButton } from './WhatsAppShareButton';
import { DownloadPdfButton } from './DownloadPdfButton';
import { sharePackingSlipToWhatsApp } from '../utils/whatsappShare';

interface VerifyTabProps {
  masterParts: MasterPart[];
  draft: DraftState;
  onUpdateDraft: (updater: (prev: DraftState) => DraftState) => void;
  onCompleteSlip: () => void;
  onRequestNewSlip: () => void;
  onJumpToMasterPart: (partId: string) => void;
  onJumpToMaster: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  suppressInlinePrint?: boolean;
}

const CONTAINER_ICONS: Record<ContainerType, React.ReactNode> = {
  Pallet: <Layers className="w-5 h-5" />,
  Bin: <Archive className="w-5 h-5" />,
  'PP Box': <Box className="w-5 h-5" />,
  'Carton Box': <Package className="w-5 h-5" />,
};

export const VerifyTab: React.FC<VerifyTabProps> = ({
  masterParts,
  draft,
  onUpdateDraft,
  onCompleteSlip,
  onRequestNewSlip,
  onJumpToMasterPart,
  onJumpToMaster,
  onNotify,
  suppressInlinePrint = false,
}) => {
  const { header, items, photoDataUrl, counters, editingSlipId } = draft;

  // Container selection (click-only, no free-text typing)
  const [containerType, setContainerType] = useState<ContainerType>('Pallet');
  const [manualSeq, setManualSeq] = useState<number | null>(null);

  // Part search dropdown
  const [partSearch, setPartSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Weight entry
  const [qtyInput, setQtyInput] = useState('');
  const [actualWeightInput, setActualWeightInput] = useState('');
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('kg');

  // Editing an existing draft item
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // UI modals & photo state
  const [deleteItemTarget, setDeleteItemTarget] = useState<VerifiedItem | null>(null);
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const activeSeq = manualSeq ?? counters[containerType] ?? 1;
  const activeContainerCode = formatContainerCode(containerType, activeSeq);

  const selectedPart = useMemo(
    () => masterParts.find((p) => p.id === selectedPartId) || null,
    [masterParts, selectedPartId]
  );

  // If currently selected part was updated/deleted in Master, keep dropdown label synced
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filteredParts = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    if (!q) return masterParts.slice(0, 40);
    return masterParts
      .filter(
        (p) =>
          p.partNo.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [masterParts, partSearch]);

  const parsedQty = parseInt(qtyInput, 10);
  const parsedActual = parseFloat(actualWeightInput);
  const partMissingWeight = Boolean(selectedPart && (!selectedPart.unitWeightG || selectedPart.unitWeightG <= 0));

  const liveCalc = useMemo(() => {
    if (
      !selectedPart ||
      partMissingWeight ||
      !Number.isFinite(parsedQty) ||
      parsedQty <= 0 ||
      !Number.isFinite(parsedActual) ||
      parsedActual <= 0
    ) {
      return null;
    }
    return calculateVerification(
      selectedPart.unitWeightG,
      parsedQty,
      parsedActual,
      weightUnit,
      selectedPart.tolerancePct
    );
  }, [selectedPart, partMissingWeight, parsedQty, parsedActual, weightUnit]);

  const expectedWeightPreviewG = useMemo(() => {
    if (!selectedPart || partMissingWeight || !Number.isFinite(parsedQty) || parsedQty <= 0) {
      return null;
    }
    return round2(selectedPart.unitWeightG * parsedQty);
  }, [selectedPart, partMissingWeight, parsedQty]);

  const nonOkItems = useMemo(
    () => items.filter((i) => i.status !== 'OK'),
    [items]
  );

  const totalQty = useMemo(
    () => items.reduce((acc, i) => acc + i.supplierQty, 0),
    [items]
  );
  const totalActualG = useMemo(
    () => items.reduce((acc, i) => acc + i.actualWeightG, 0),
    [items]
  );

  const updateHeaderField = (
    field: 'supplierName' | 'slipNo' | 'vehicleNo' | 'tripNo' | 'date',
    value: string
  ) => {
    onUpdateDraft((prev) => ({
      ...prev,
      header: { ...prev.header, [field]: value },
    }));
  };

  const toggleHeaderLock = () => {
    onUpdateDraft((prev) => ({
      ...prev,
      header: { ...prev.header, locked: !prev.header.locked },
    }));
  };

  const selectContainerType = (type: ContainerType) => {
    setContainerType(type);
    setManualSeq(null);
  };

  const handleNextSeq = () => {
    const next = activeSeq + 1;
    setManualSeq(next);
    if (!editingItemId) {
      onUpdateDraft((prev) => ({
        ...prev,
        counters: { ...prev.counters, [containerType]: next },
      }));
    }
  };

  const handlePrevSeq = () => {
    const prevVal = Math.max(1, activeSeq - 1);
    setManualSeq(prevVal);
    if (!editingItemId) {
      onUpdateDraft((prev) => ({
        ...prev,
        counters: { ...prev.counters, [containerType]: prevVal },
      }));
    }
  };

  const selectPart = (part: MasterPart) => {
    setSelectedPartId(part.id);
    setPartSearch(`${part.partNo} — ${part.description}`);
    setDropdownOpen(false);
    if (!qtyInput && part.palletQty > 0) {
      setQtyInput(String(part.palletQty));
    }
  };

  const clearEntryForm = () => {
    setEditingItemId(null);
    setSelectedPartId(null);
    setPartSearch('');
    setQtyInput('');
    setActualWeightInput('');
    setManualSeq(null);
  };

  const handleAddOrUpdateItem = () => {
    if (!header.supplierName.trim()) {
      onNotify('Enter Supplier Name / சப்ளையர் பெயரை உள்ளிடவும்', 'error');
      return;
    }
    if (!selectedPart) {
      onNotify('Select a Part No from Master List / பார்ட் தேர்ந்தெடுக்கவும்', 'error');
      return;
    }
    if (partMissingWeight) {
      onNotify(
        'Part weight is missing (≤ 0 g). Set it in Master Setup first.',
        'error'
      );
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      onNotify('Enter valid Supplier Qty (Nos) / எண்ணிக்கையை உள்ளிடவும்', 'error');
      return;
    }
    if (!Number.isFinite(parsedActual) || parsedActual <= 0) {
      onNotify('Enter valid Actual Weight / உண்மையான எடையை உள்ளிடவும்', 'error');
      return;
    }
    if (!liveCalc) return;

    const itemRecord: VerifiedItem = {
      id: editingItemId || generateId('ITM'),
      containerType,
      containerSeq: activeSeq,
      containerCode: activeContainerCode,
      partId: selectedPart.id,
      partNo: selectedPart.partNo,
      description: selectedPart.description,
      unitWeightG: selectedPart.unitWeightG,
      supplierQty: parsedQty,
      actualWeightInput: parsedActual,
      actualWeightUnit: weightUnit,
      actualWeightG: liveCalc.actualWeightG,
      stdWeightG: liveCalc.stdWeightG,
      tolerancePct: liveCalc.tolerancePct,
      toleranceMinG: liveCalc.toleranceMinG,
      toleranceG: liveCalc.toleranceG,
      minAllowedG: liveCalc.minAllowedG,
      maxAllowedG: liveCalc.maxAllowedG,
      diffG: liveCalc.diffG,
      missingNos: liveCalc.missingNos,
      extraNos: liveCalc.extraNos,
      status: liveCalc.status,
      verifiedAt: new Date().toISOString(),
    };

    if (editingItemId) {
      onUpdateDraft((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === editingItemId ? itemRecord : it)),
      }));
      onNotify(`Updated ${itemRecord.containerCode} (${itemRecord.partNo})`, 'success');
    } else {
      const nextCounter = Math.max(counters[containerType] || 1, activeSeq) + 1;
      onUpdateDraft((prev) => ({
        ...prev,
        // Lock Supplier Name & Vehicle No automatically after first item is added
        header: {
          ...prev.header,
          locked: true,
        },
        items: [...prev.items, itemRecord],
        counters: {
          ...prev.counters,
          [containerType]: nextCounter,
        },
      }));
      onNotify(
        `Added ${itemRecord.containerCode} — ${itemRecord.status}`,
        itemRecord.status === 'OK' ? 'success' : 'info'
      );
    }

    clearEntryForm();
  };

  const handleEditDraftItem = (item: VerifiedItem) => {
    setEditingItemId(item.id);
    setContainerType(item.containerType);
    setManualSeq(item.containerSeq);
    setSelectedPartId(item.partId);
    setPartSearch(`${item.partNo} — ${item.description}`);
    setQtyInput(String(item.supplierQty));
    setActualWeightInput(String(item.actualWeightInput));
    setWeightUnit(item.actualWeightUnit);
    window.scrollTo({ top: 180, behavior: 'smooth' });
  };

  const handleDeleteDraftItem = () => {
    if (!deleteItemTarget) return;
    onUpdateDraft((prev) => {
      const remaining = prev.items.filter((i) => i.id !== deleteItemTarget.id);
      return {
        ...prev,
        items: remaining,
        header: remaining.length === 0 ? { ...prev.header, locked: false } : prev.header,
      };
    });
    if (editingItemId === deleteItemTarget.id) clearEntryForm();
    onNotify(`Removed ${deleteItemTarget.containerCode}`, 'info');
    setDeleteItemTarget(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingPhoto(true);
    try {
      const compressed = await compressProofPhoto(file, 960, 0.78);
      onUpdateDraft((prev) => ({ ...prev, photoDataUrl: compressed }));
      onNotify('A4 cropped slip photo saved / A4 புகைப்படம் சேமிக்கப்பட்டது', 'success');
    } catch {
      onNotify('Could not read photo file', 'error');
    } finally {
      setCompressingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleFinalizeClick = () => {
    if (!header.supplierName.trim()) {
      onNotify('Enter Supplier Name / சப்ளையர் பெயர் தேவை', 'error');
      return;
    }
    if (!header.slipNo.trim()) {
      onNotify('Enter Packing Slip No / சிலிப் எண் தேவை', 'error');
      return;
    }
    if (!header.vehicleNo.trim()) {
      onNotify('Enter Vehicle No / வாகன எண் தேவை', 'error');
      return;
    }
    if (items.length === 0) {
      onNotify('Add at least 1 container item / குறைந்தது 1 பொருள் சேர்க்கவும்', 'error');
      return;
    }
    if (nonOkItems.length > 0) {
      onNotify(
        `Cannot complete: ${nonOkItems.length} item(s) not WEIGHT OK / எல்லா பொருட்களும் OK ஆக இருக்க வேண்டும்`,
        'error'
      );
      return;
    }
    onCompleteSlip();
  };

  return (
    <div className="space-y-5">
      {/* Re-editing indicator bar when modifying a finalized slip */}
      {editingSlipId && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="text-sm font-bold text-amber-950">
            Re-editing Finalized Slip #{header.slipNo} / சிலிப் திருத்தப்படுகிறது
            <div className="text-xs font-normal text-amber-800 mt-0.5">
              Completion is allowed only when all items are WEIGHT OK.
            </div>
          </div>
          <button
            type="button"
            onClick={onRequestNewSlip}
            className="min-h-[42px] px-4 rounded-full border border-amber-400 bg-white text-amber-900 font-bold text-xs inline-flex items-center gap-1.5 hover:bg-amber-100 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Cancel Edit
          </button>
        </div>
      )}

      {/* 1. Common Packing Slip Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Packing Slip Header / பேக்கிங் சிலிப் விவரம்
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Supplier & Vehicle lock automatically after first item is added
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleHeaderLock}
              className={`min-h-[42px] px-4 rounded-full font-bold text-xs inline-flex items-center gap-1.5 transition whitespace-nowrap shadow-sm ${
                header.locked
                  ? 'border border-slate-300 bg-white text-[#0f172a] hover:bg-slate-100'
                  : 'bg-[#0f172a] hover:bg-slate-800 text-white'
              }`}
            >
              {header.locked ? (
                <>
                  <Unlock className="w-4 h-4 text-[#10b981]" />
                  Unlock Header / தலைப்பை திற
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-[#10b981]" />
                  Lock Header / தலைப்பை லாக் செய்
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Supplier Name (locked after 1st item unless unlocked) */}
          <div className="lg:col-span-2">
            <label className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1">
              <span>Supplier Name / சப்ளையர் *</span>
              {header.locked && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-semibold">
                  <Lock className="w-3 h-3" /> Locked
                </span>
              )}
            </label>
            <input
              type="text"
              value={header.supplierName}
              disabled={header.locked}
              onChange={(e) => updateHeaderField('supplierName', e.target.value)}
              placeholder="e.g. Sri Murugan Engineering"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-600 text-base font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400"
            />
          </div>

          {/* Vehicle No (locked after 1st item unless unlocked) */}
          <div>
            <label className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1">
              <span>Vehicle No / வாகனம் *</span>
              {header.locked && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-semibold">
                  <Lock className="w-3 h-3" /> Locked
                </span>
              )}
            </label>
            <input
              type="text"
              value={header.vehicleNo}
              disabled={header.locked}
              onChange={(e) => updateHeaderField('vehicleNo', e.target.value.toUpperCase())}
              placeholder="TN 37 AB 1234"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-600 font-mono text-base font-bold text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400"
            />
          </div>

          {/* Packing Slip No */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Slip No / சிலிப் எண் *
            </label>
            <input
              type="text"
              value={header.slipNo}
              onChange={(e) => updateHeaderField('slipNo', e.target.value.toUpperCase())}
              placeholder="PS-2026-001"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white font-mono text-base font-bold text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400"
            />
          </div>

          {/* Trip No + Date stacked nicely on mobile, side-by-side */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Trip No
              </label>
              <input
                type="text"
                value={header.tripNo}
                onChange={(e) => updateHeaderField('tripNo', e.target.value)}
                placeholder="T-1"
                className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white font-mono text-base font-semibold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Date / தேதி
              </label>
              <input
                type="date"
                value={header.date}
                onChange={(e) => updateHeaderField('date', e.target.value)}
                className="w-full min-h-[48px] px-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-semibold text-slate-900 tabular-nums"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start print:block">
        {/* Left: Entry Form + Live Validation Card (hidden on A4 print) */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-5 no-print">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              {editingItemId
                ? `Edit Item (${activeContainerCode})`
                : 'Check Container Weight / எடை சரிபார்க்க'}
            </h2>
            {editingItemId && (
              <button
                type="button"
                onClick={clearEntryForm}
                className="min-h-[40px] px-3 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1"
              >
                <X className="w-4 h-4" /> Cancel
              </button>
            )}
          </div>

          {/* Click-only Container Buttons */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-slate-700">
              1. Select Container Type (Tap Only) / கண்டெய்னர் வகை
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CONTAINER_TYPES.map((type) => {
                const active = containerType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => selectContainerType(type)}
                    className={`min-h-[60px] px-2.5 py-2 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 transition active:scale-[0.98] ${
                      active
                        ? 'border-[#0f172a] bg-[#0f172a] text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {CONTAINER_ICONS[type]}
                      <span className="text-xs font-bold whitespace-nowrap">
                        {CONTAINER_META[type].labelEn}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        active ? 'text-[#10b981]' : 'text-slate-500'
                      }`}
                    >
                      {CONTAINER_META[type].labelTa}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Auto-increment Container Number Control */}
            <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-slate-600 pl-1">
                  Active ID:
                </span>
                <span className="font-mono text-lg font-extrabold text-[#0f172a] tabular-nums">
                  {activeContainerCode}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handlePrevSeq}
                  className="min-h-[44px] min-w-[44px] rounded-full border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 flex items-center justify-center active:scale-95"
                  aria-label="Previous container number"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextSeq}
                  className="min-h-[44px] px-4 rounded-full bg-[#0f172a] hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1 active:scale-95 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 text-[#10b981]" />
                  Next #
                </button>
              </div>
            </div>
          </div>

          {/* Type-to-search Part No Dropdown */}
          <div className="space-y-1.5" ref={dropdownRef}>
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">
                2. Search Part No / பார்ட் எண் தேடுக
              </label>
              {masterParts.length === 0 && (
                <button
                  type="button"
                  onClick={onJumpToMaster}
                  className="text-xs font-bold text-blue-700 hover:underline inline-flex items-center gap-0.5"
                >
                  Add Master Parts <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={partSearch}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setPartSearch(e.target.value);
                  setSelectedPartId(null);
                  setDropdownOpen(true);
                }}
                placeholder={
                  masterParts.length === 0
                    ? 'No parts in Master Setup yet...'
                    : 'Type part no or name / பார்ட் தட்டச்சு செய்க'
                }
                className="w-full min-h-[50px] pl-10 pr-10 rounded-xl border border-slate-300 bg-white text-base font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400"
              />
              {partSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setPartSearch('');
                    setSelectedPartId(null);
                    setDropdownOpen(true);
                  }}
                  className="min-h-[44px] min-w-[44px] absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-700"
                  aria-label="Clear part search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {dropdownOpen && (
                <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-slate-300 rounded-xl shadow-xl max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {filteredParts.length === 0 ? (
                    <div className="p-4 text-sm text-slate-500 text-center">
                      {masterParts.length === 0
                        ? 'Master List is empty. Open Master tab to add parts.'
                        : 'No matching part found / பார்ட் கிடைக்கவில்லை'}
                    </div>
                  ) : (
                    filteredParts.map((part) => {
                      const missing = !part.unitWeightG || part.unitWeightG <= 0;
                      return (
                        <button
                          key={part.id}
                          type="button"
                          onClick={() => selectPart(part)}
                          className={`w-full text-left px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 transition ${
                            missing
                              ? 'bg-red-50/70 hover:bg-red-50'
                              : 'hover:bg-blue-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-sm text-slate-900 truncate">
                              {part.partNo}
                            </div>
                            <div className="text-xs text-slate-600 truncate">
                              {part.description}
                            </div>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            {missing ? (
                              <span className="text-[11px] font-bold text-red-700 inline-flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                No Weight
                              </span>
                            ) : (
                              <>
                                <div className="font-mono text-xs font-bold text-slate-800">
                                  {part.unitWeightG} g/pc
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Plt: {part.palletQty}
                                </div>
                              </>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Selected Part Missing Weight Blocker */}
            {selectedPart && partMissingWeight && (
              <div className="mt-2 bg-red-50 border-2 border-red-400 rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-red-900">
                      Weight Missing — Check Blocked / எடை இல்லை — சரிபார்ப்பு தடை
                    </div>
                    <div className="text-xs text-red-800">
                      <span className="font-mono font-bold">{selectedPart.partNo}</span> has 0 g
                      weight in Master List. Set 1 Pc Weight before verifying this container.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToMasterPart(selectedPart.id)}
                  className="min-h-[46px] w-full rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition"
                >
                  Set Weight in Master Setup / மாஸ்டரில் எடை சேர்க்க
                </button>
              </div>
            )}

            {/* Selected Part Info Strip */}
            {selectedPart && !partMissingWeight && (
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 tabular-nums">
                <div>
                  <span className="font-semibold text-slate-600">1 Pc Wt: </span>
                  <span className="font-mono font-bold text-slate-900">
                    {selectedPart.unitWeightG} g
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setQtyInput(String(selectedPart.palletQty))}
                  className="min-h-[34px] px-2.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 font-bold text-xs hover:bg-blue-100 whitespace-nowrap"
                >
                  Use Pallet Qty ({selectedPart.palletQty})
                </button>
              </div>
            )}
          </div>

          {/* Supplier Qty & Actual Weight with Kg/g Toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                3. Supplier Qty (Nos) / எண்ணிக்கை
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                disabled={partMissingWeight}
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
                placeholder="e.g. 100"
                className="w-full min-h-[54px] px-4 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 font-mono text-xl font-bold text-slate-900 tabular-nums"
              />
              {expectedWeightPreviewG !== null && (
                <div className="text-[11px] font-mono text-slate-600 mt-1 tabular-nums">
                  Std Wt: {formatWeightKg(expectedWeightPreviewG)} ({expectedWeightPreviewG} g)
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700">
                  4. Actual Weight / எடை
                </label>
                {/* Kg / g toggle */}
                <div className="flex items-center gap-0.5 p-0.5 bg-slate-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setWeightUnit('kg')}
                    className={`min-h-[30px] px-2.5 rounded-md text-xs font-bold transition ${
                      weightUnit === 'kg'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    kg
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeightUnit('g')}
                    className={`min-h-[30px] px-2.5 rounded-md text-xs font-bold transition ${
                      weightUnit === 'g'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    g
                  </button>
                </div>
              </div>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                disabled={partMissingWeight}
                value={actualWeightInput}
                onChange={(e) => setActualWeightInput(e.target.value)}
                placeholder={weightUnit === 'kg' ? 'e.g. 4.550' : 'e.g. 4550'}
                className="w-full min-h-[54px] px-4 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 font-mono text-xl font-bold text-slate-900 tabular-nums"
              />
              {actualWeightInput && Number.isFinite(parsedActual) && parsedActual > 0 && (
                <div className="text-[11px] font-mono text-slate-600 mt-1 tabular-nums">
                  = {weightUnit === 'kg'
                    ? formatWeightG(parsedActual * 1000)
                    : formatWeightKg(parsedActual)}
                </div>
              )}
            </div>
          </div>

          {/* LIVE HIGH-CONTRAST RESULT CARD */}
          {liveCalc && (
            <div
              className={`rounded-2xl border-2 p-4 space-y-3 transition ${statusSurfaceClasses(
                liveCalc.status
              )}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusLabel status={liveCalc.status} />
                <span className="font-mono text-xs font-bold tabular-nums opacity-80">
                  Tol: ±{liveCalc.toleranceG} g ({liveCalc.tolerancePct}%)
                </span>
              </div>

              {liveCalc.status === 'SHORTAGE' && (
                <div className="bg-red-600 text-white rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold opacity-90">
                      Missing Nos / குறைந்த எண்ணிக்கை
                    </div>
                    <div className="text-2xl font-extrabold font-mono tabular-nums leading-tight">
                      {liveCalc.missingNos} Nos
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs opacity-90">Weight Short</div>
                    <div className="text-lg font-bold">
                      {round2(liveCalc.diffG)} g
                    </div>
                  </div>
                </div>
              )}

              {liveCalc.status === 'EXCESS' && (
                <div className="bg-amber-600 text-white rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold opacity-90">
                      Excess Nos / அதிக எண்ணிக்கை
                    </div>
                    <div className="text-2xl font-extrabold font-mono tabular-nums leading-tight">
                      +{liveCalc.extraNos} Nos
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs opacity-90">Weight Over</div>
                    <div className="text-lg font-bold">
                      +{round2(liveCalc.diffG)} g
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
                <div className="bg-white/75 rounded-lg p-2.5 border border-black/5">
                  <div className="text-slate-600 font-semibold">Std Weight</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">
                    {formatWeightKg(liveCalc.stdWeightG)}
                  </div>
                </div>
                <div className="bg-white/75 rounded-lg p-2.5 border border-black/5">
                  <div className="text-slate-600 font-semibold">Actual Wt</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">
                    {formatWeightKg(liveCalc.actualWeightG)}
                  </div>
                </div>
                <div className="bg-white/75 rounded-lg p-2.5 border border-black/5">
                  <div className="text-slate-600 font-semibold">Allowed Range</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">
                    {(liveCalc.minAllowedG / 1000).toFixed(2)}–{(liveCalc.maxAllowedG / 1000).toFixed(2)} kg
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Add / Update Item CTA — auto-fills the Packing Slip table */}
          <button
            type="button"
            onClick={handleAddOrUpdateItem}
            disabled={!liveCalc || partMissingWeight}
            className="w-full min-h-[54px] rounded-full bg-[#0f172a] hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-base flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-sm"
          >
            <Plus className="w-5 h-5 text-[#10b981]" />
            {editingItemId
              ? 'Update Entry / மாற்றத்தை சேமி'
              : `Add / சேர் (${activeContainerCode})`}
          </button>
        </section>

        {/* Right: Auto-Generated A4 Packing Slip Table + Proof Photo + Loading Complete */}
        <section className="lg:col-span-7 space-y-5 print:space-y-0">
          {/* Auto-Generated Packing Slip Card */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden print:border-0 print:shadow-none print:rounded-none">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  Auto-Generated Packing Slip / தானியங்கி பேக்கிங் சிலிப்
                </h2>
                <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  {items.length} entries · Qty: <strong className="font-mono">{totalQty}</strong> Nos ·{' '}
                  Actual: <strong className="font-mono">{formatWeightKg(totalActualG)}</strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <DownloadPdfButton
                  header={{
                    supplierName: header.supplierName,
                    slipNo: header.slipNo,
                    vehicleNo: header.vehicleNo,
                    tripNo: header.tripNo,
                    date: header.date,
                  }}
                  items={items}
                  onNotify={onNotify}
                  disabled={items.length === 0}
                  variant="emerald"
                  compact
                />
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={items.length === 0}
                  className="min-h-[42px] px-4 rounded-full bg-[#0f172a] hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm transition"
                >
                  <Printer className="w-4 h-4 text-[#10b981]" />
                  Print A4 Slip / அச்சிடு
                </button>
              </div>
            </div>

            {/* Compact Printable A4 Packing Slip */}
            <div className={`p-3 sm:p-4 print:p-0 ${suppressInlinePrint ? 'no-print' : ''}`}>
              <PackingSlipDocument
                header={{
                  supplierName: header.supplierName,
                  slipNo: header.slipNo,
                  vehicleNo: header.vehicleNo,
                  tripNo: header.tripNo,
                  date: header.date,
                }}
                items={items}
                onDeleteItem={(item) => setDeleteItemTarget(item)}
                onEditItem={(item) => handleEditDraftItem(item)}
                onDownloadBagQr={(item) =>
                  downloadBagQrPng(item, {
                    supplierName: header.supplierName,
                    slipNo: header.slipNo,
                    vehicleNo: header.vehicleNo,
                    tripNo: header.tripNo,
                    date: header.date,
                  }).then(() =>
                    onNotify(`Downloaded Bag QR for ${item.containerCode}`, 'success')
                  )
                }
              />
            </div>
          </div>

          {/* Non-OK weight verification summary (screen-only) */}
          {items.length > 0 && nonOkItems.length > 0 && (
            <div className="bg-white border border-red-300 rounded-2xl p-4 shadow-sm space-y-2 no-print">
              <div className="flex items-center gap-2 text-sm font-bold text-red-800">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Weight Issues Found ({nonOkItems.length}) / எடை வேறுபாடு
              </div>
              <div className="space-y-1.5">
                {nonOkItems.map((it) => (
                  <div
                    key={it.id}
                    className={`rounded-xl px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border ${statusSurfaceClasses(
                      it.status
                    )}`}
                  >
                    <div className="font-mono font-bold">
                      {it.containerCode} · {it.partNo}
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="font-bold">
                        {it.status === 'SHORTAGE'
                          ? `Missing ${it.missingNos} Nos (${round2(it.diffG)} g)`
                          : `Excess +${it.extraNos} Nos (+${round2(it.diffG)} g)`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleEditDraftItem(it)}
                        className="underline font-bold"
                      >
                        Fix
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Proof Photo Capture Card (screen-only) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3 no-print">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Loading Proof Photo / ஆதாரப் புகைப்படம்
                </h3>
                <p className="text-xs text-slate-500">
                  Automatically compressed for offline localStorage saving
                </p>
              </div>
              {photoDataUrl && (
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  ~{estimateDataUrlKb(photoDataUrl)} KB
                </span>
              )}
            </div>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoUpload}
              className="hidden"
              id="proof-photo-input"
            />

            {photoDataUrl ? (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start gap-3.5 bg-slate-50 border border-slate-200 rounded-2xl p-3">
                  <button
                    type="button"
                    onClick={() => setPhotoPreviewOpen(true)}
                    title="Tap to open full-screen zoom viewer"
                    className="relative w-28 aspect-[1/1.414] rounded-xl overflow-hidden shrink-0 border-2 border-slate-300 hover:border-[#10b981] bg-white shadow-sm group transition"
                  >
                    <img
                      src={photoDataUrl}
                      alt="A4 cropped packing slip preview"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-[#0f172a]/80 text-white text-[10px] font-bold py-1 text-center">
                      Tap to Zoom
                    </span>
                  </button>
                  <div className="flex-1 space-y-2.5 min-w-0">
                    <div className="text-xs text-slate-600">
                      Cropped to <strong>A4 portrait (1 : 1.414)</strong> with crisp contrast. Tap thumbnail to zoom &amp; inspect all rows.
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPhotoPreviewOpen(true)}
                        className="min-h-[42px] px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-4 h-4 text-[#0f172a]" /> Zoom View
                      </button>
                      <label
                        htmlFor="proof-photo-input"
                        className="min-h-[42px] px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="w-4 h-4 text-[#0f172a]" /> Retake
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDraft((prev) => ({ ...prev, photoDataUrl: null }))
                        }
                        className="min-h-[42px] px-3 rounded-full text-red-600 hover:bg-red-50 text-xs font-bold"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <WhatsAppShareButton
                    photoDataUrl={photoDataUrl}
                    info={{
                      supplierName: header.supplierName,
                      slipNo: header.slipNo,
                      vehicleNo: header.vehicleNo,
                      tripNo: header.tripNo,
                      date: header.date,
                      items,
                      totalQty,
                    }}
                    onNotify={onNotify}
                    fullWidth
                  />
                  <DownloadPdfButton
                    header={{
                      supplierName: header.supplierName,
                      slipNo: header.slipNo,
                      vehicleNo: header.vehicleNo,
                      tripNo: header.tripNo,
                      date: header.date,
                    }}
                    items={items}
                    onNotify={onNotify}
                    fullWidth
                    variant="navy"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <label
                  htmlFor="proof-photo-input"
                  className="w-full min-h-[54px] rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Camera className="w-5 h-5 text-[#10b981]" />
                  {compressingPhoto
                    ? 'Cropping to A4 & enhancing...'
                    : 'Capture / Upload Packing Slip Photo (A4 Crop)'}
                </label>

                {items.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <WhatsAppShareButton
                      photoDataUrl={null}
                      info={{
                        supplierName: header.supplierName,
                        slipNo: header.slipNo,
                        vehicleNo: header.vehicleNo,
                        tripNo: header.tripNo,
                        date: header.date,
                        items,
                        totalQty,
                      }}
                      onNotify={onNotify}
                      fullWidth
                    />
                    <DownloadPdfButton
                      header={{
                        supplierName: header.supplierName,
                        slipNo: header.slipNo,
                        vehicleNo: header.vehicleNo,
                        tripNo: header.tripNo,
                        date: header.date,
                      }}
                      items={items}
                      onNotify={onNotify}
                      fullWidth
                      variant="navy"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Loading Complete Finalize Card (screen-only) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3 no-print">
            {items.length > 0 && nonOkItems.length > 0 && (
              <div className="bg-red-50 border border-red-300 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-red-900">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">
                    {nonOkItems.length} item(s) not WEIGHT OK:
                  </span>{' '}
                  {nonOkItems.map((i) => i.containerCode).join(', ')}.
                  Fix all shortages/excesses before completing the packing slip. /
                  அனைத்து பொருட்களும் WEIGHT OK ஆக இருந்தால் மட்டுமே சிலிப்பை முடிக்க முடியும்.
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleFinalizeClick}
              disabled={items.length === 0 || nonOkItems.length > 0}
              className="w-full min-h-[56px] rounded-full bg-[#10b981] hover:bg-emerald-600 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-extrabold text-base flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-sm"
            >
              <CheckCircle2 className="w-5 h-5" />
              {editingSlipId
                ? 'Save & Complete Slip / திருத்தி முடிக்க'
                : 'Loading Complete / லோடிங் முடிந்தது'}
            </button>

            <p className="text-[11px] text-center text-slate-500">
              Saves slip to localStorage report log & generates printable slip with QR code.
            </p>
          </div>
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleteItemTarget)}
        title="Remove Container? / கண்டெய்னரை நீக்கவா?"
        description={
          deleteItemTarget
            ? `Remove ${deleteItemTarget.containerCode} (${deleteItemTarget.partNo}) from this draft packing slip?`
            : ''
        }
        confirmLabel="Remove / நீக்கு"
        destructive
        onConfirm={handleDeleteDraftItem}
        onCancel={() => setDeleteItemTarget(null)}
      />

      <PhotoViewerModal
        src={photoPreviewOpen ? photoDataUrl : null}
        caption={`Packing Slip · ${header.slipNo || 'Draft'}`}
        onClose={() => setPhotoPreviewOpen(false)}
        onShareWhatsApp={() =>
          sharePackingSlipToWhatsApp(photoDataUrl, {
            supplierName: header.supplierName,
            slipNo: header.slipNo,
            vehicleNo: header.vehicleNo,
            tripNo: header.tripNo,
            date: header.date,
            items,
            totalQty,
          }).then((outcome) => {
            if (outcome === 'shared') onNotify('Packing Slip shared', 'success');
            if (outcome === 'fallback')
              onNotify('Image downloaded & WhatsApp opened — attach to send!', 'info');
          })
        }
      />
    </div>
  );
};
