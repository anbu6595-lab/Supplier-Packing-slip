import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Upload,
  Trash2,
  Edit3,
  AlertTriangle,
  Search,
  Download,
  X,
  Check,
  FileSpreadsheet,
} from 'lucide-react';
import { MasterPart } from '../types';
import {
  escapeCsvCell,
  formatWeightKg,
  generateId,
  getToleranceRule,
  parseCsvLine,
  round2,
} from '../utils/weight';
import { triggerCsvDownload } from '../utils/qrSticker';
import { ToleranceNote } from './ToleranceNote';
import { ConfirmModal } from './ConfirmModal';

interface MasterSetupTabProps {
  parts: MasterPart[];
  onSaveParts: (parts: MasterPart[]) => void;
  focusPartId: string | null;
  onClearFocusPart: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const MasterSetupTab: React.FC<MasterSetupTabProps> = ({
  parts,
  onSaveParts,
  focusPartId,
  onClearFocusPart,
  onNotify,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [partNo, setPartNo] = useState('');
  const [description, setDescription] = useState('');
  const [unitWeightG, setUnitWeightG] = useState('');
  const [palletQty, setPalletQty] = useState('100');

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'missing'>('all');

  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MasterPart | null>(null);

  const weightInputRef = useRef<HTMLInputElement>(null);
  const partNoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focusPartId) return;
    const target = parts.find((p) => p.id === focusPartId);
    if (target) {
      setEditingId(target.id);
      setPartNo(target.partNo);
      setDescription(target.description);
      setUnitWeightG(target.unitWeightG > 0 ? String(target.unitWeightG) : '');
      setPalletQty(String(target.palletQty || 1));
      setTimeout(() => {
        weightInputRef.current?.focus();
        weightInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
    onClearFocusPart();
  }, [focusPartId, parts, onClearFocusPart]);

  const missingCount = useMemo(
    () => parts.filter((p) => !p.unitWeightG || p.unitWeightG <= 0).length,
    [parts]
  );

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parts.filter((p) => {
      if (filterMode === 'missing' && p.unitWeightG > 0) return false;
      if (!q) return true;
      return (
        p.partNo.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [parts, search, filterMode]);

  const parsedWeight = parseFloat(unitWeightG);
  const parsedPalletQty = parseInt(palletQty, 10);
  const validWeight = Number.isFinite(parsedWeight) && parsedWeight > 0 ? parsedWeight : 0;
  const validPalletQty = Number.isFinite(parsedPalletQty) && parsedPalletQty > 0 ? parsedPalletQty : 0;
  const stdPalletWeightG = round2(validWeight * validPalletQty);
  const previewRule = validWeight > 0 ? getToleranceRule(validWeight, stdPalletWeightG) : null;

  const resetForm = () => {
    setEditingId(null);
    setPartNo('');
    setDescription('');
    setUnitWeightG('');
    setPalletQty('100');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPartNo = partNo.trim().toUpperCase();
    const cleanDesc = description.trim();
    if (!cleanPartNo) {
      onNotify('Enter Part No / பார்ட் எண்ணை உள்ளிடவும்', 'error');
      partNoInputRef.current?.focus();
      return;
    }

    const weightVal = Number.isFinite(parsedWeight) && parsedWeight > 0 ? round2(parsedWeight) : 0;
    const qtyVal = Number.isFinite(parsedPalletQty) && parsedPalletQty > 0 ? parsedPalletQty : 1;

    const duplicate = parts.find(
      (p) => p.partNo.toUpperCase() === cleanPartNo && p.id !== editingId
    );
    if (duplicate) {
      onNotify(
        `Part No ${cleanPartNo} already exists / ஏற்கனவே உள்ளது`,
        'error'
      );
      return;
    }

    const now = new Date().toISOString();
    if (editingId) {
      const updated = parts.map((p) =>
        p.id === editingId
          ? {
              ...p,
              partNo: cleanPartNo,
              description: cleanDesc,
              unitWeightG: weightVal,
              palletQty: qtyVal,
              updatedAt: now,
            }
          : p
      );
      onSaveParts(updated);
      onNotify(`Updated ${cleanPartNo} / புதுப்பிக்கப்பட்டது`, 'success');
    } else {
      const newPart: MasterPart = {
        id: generateId('PRT'),
        partNo: cleanPartNo,
        description: cleanDesc,
        unitWeightG: weightVal,
        palletQty: qtyVal,
        updatedAt: now,
      };
      onSaveParts([newPart, ...parts]);
      onNotify(`Added ${cleanPartNo} / சேர்க்கப்பட்டது`, 'success');
    }
    resetForm();
  };

  const startEdit = (part: MasterPart, focusWeight = false) => {
    setEditingId(part.id);
    setPartNo(part.partNo);
    setDescription(part.description);
    setUnitWeightG(part.unitWeightG > 0 ? String(part.unitWeightG) : '');
    setPalletQty(String(part.palletQty || 1));
    setTimeout(() => {
      if (focusWeight) {
        weightInputRef.current?.focus();
      } else {
        partNoInputRef.current?.focus();
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 80);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    onSaveParts(parts.filter((p) => p.id !== deleteTarget.id));
    if (editingId === deleteTarget.id) resetForm();
    onNotify(`Deleted ${deleteTarget.partNo}`, 'info');
    setDeleteTarget(null);
  };

  const processImportedText = (rawText: string) => {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      onNotify('No rows found to import / தரவு இல்லை', 'error');
      return;
    }

    const nextMap = new Map<string, MasterPart>();
    for (const p of parts) {
      nextMap.set(p.partNo.toUpperCase(), p);
    }

    let addedCount = 0;
    let updatedCount = 0;
    const now = new Date().toISOString();

    for (let idx = 0; idx < lines.length; idx++) {
      const cols = parseCsvLine(lines[idx]);
      if (cols.length === 0) continue;

      const first = (cols[0] || '').trim();
      const lowerFirst = first.toLowerCase();
      // Skip common CSV header rows
      if (
        idx === 0 &&
        (lowerFirst === 'part no' ||
          lowerFirst === 'part_no' ||
          lowerFirst === 'partno' ||
          lowerFirst === 'part number')
      ) {
        continue;
      }

      const cleanPartNo = first.toUpperCase();
      if (!cleanPartNo) continue;

      const desc = (cols[1] || '').trim();
      const maybeWeight = cols[2] !== undefined ? parseFloat(cols[2]) : NaN;
      const maybeQty = cols[3] !== undefined ? parseInt(cols[3], 10) : NaN;

      const existing = nextMap.get(cleanPartNo);
      if (existing) {
        nextMap.set(cleanPartNo, {
          ...existing,
          description: desc || existing.description,
          unitWeightG:
            Number.isFinite(maybeWeight) && maybeWeight > 0
              ? round2(maybeWeight)
              : existing.unitWeightG,
          palletQty:
            Number.isFinite(maybeQty) && maybeQty > 0
              ? maybeQty
              : existing.palletQty,
          updatedAt: now,
        });
        updatedCount++;
      } else {
        nextMap.set(cleanPartNo, {
          id: generateId('PRT'),
          partNo: cleanPartNo,
          description: desc || cleanPartNo,
          unitWeightG:
            Number.isFinite(maybeWeight) && maybeWeight > 0
              ? round2(maybeWeight)
              : 0,
          palletQty:
            Number.isFinite(maybeQty) && maybeQty > 0 ? maybeQty : 100,
          updatedAt: now,
        });
        addedCount++;
      }
    }

    onSaveParts(Array.from(nextMap.values()));
    setImportText('');
    setShowImport(false);
    onNotify(
      `Imported: ${addedCount} new, ${updatedCount} updated`,
      'success'
    );
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      processImportedText(String(reader.result || ''));
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const handleExportMasterCsv = () => {
    const headers = [
      'Part No',
      'Description',
      '1 Pc Weight (g)',
      'Pallet Qty (Nos)',
      'Std Pallet Weight (g)',
      'Std Pallet Weight (kg)',
      'Auto Tolerance (±g)',
    ];
    const rows = parts.map((p) => {
      const stdG = round2(p.unitWeightG * p.palletQty);
      const tolG = p.unitWeightG > 0 ? getToleranceRule(p.unitWeightG, stdG).toleranceG : 0;
      return [
        escapeCsvCell(p.partNo),
        escapeCsvCell(p.description),
        escapeCsvCell(p.unitWeightG),
        escapeCsvCell(p.palletQty),
        escapeCsvCell(stdG),
        escapeCsvCell((stdG / 1000).toFixed(3)),
        escapeCsvCell(tolG),
      ].join(',');
    });
    triggerCsvDownload('master_parts_list.csv', [headers.join(','), ...rows].join('\n'));
    onNotify('Master CSV downloaded / மாஸ்டர் CSV பதிவிறக்கப்பட்டது', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Tolerance Rule Banner */}
      <ToleranceNote />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add / Edit Part Form + CSV Import */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId ? 'Edit Part / பார்ட் திருத்து' : 'Add Master Part / புதிய பார்ட்'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Standard pallet weight & tolerance calculate automatically
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1"
                >
                  <X className="w-4 h-4" />
                  Cancel
                </button>
              )}
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Part No / பார்ட் எண் <span className="text-red-600">*</span>
                </label>
                <input
                  ref={partNoInputRef}
                  type="text"
                  value={partNo}
                  onChange={(e) => setPartNo(e.target.value)}
                  placeholder="e.g. BRK-1042"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white font-mono text-base font-semibold text-slate-900 uppercase placeholder:normal-case placeholder:font-sans placeholder:font-normal placeholder:text-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Part Name / Description / பார்ட் பெயர்
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Bracket Clamp Assembly"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    1 Pc Weight (g) / 1 பீஸ் எடை
                  </label>
                  <input
                    ref={weightInputRef}
                    type="number"
                    step="any"
                    min="0"
                    inputMode="decimal"
                    value={unitWeightG}
                    onChange={(e) => setUnitWeightG(e.target.value)}
                    placeholder="e.g. 45.5"
                    className={`w-full min-h-[48px] px-3.5 rounded-xl border font-mono text-base font-semibold tabular-nums text-slate-900 ${
                      editingId && validWeight <= 0
                        ? 'border-red-400 bg-red-50'
                        : 'border-slate-300 bg-white'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Pallet Qty (Nos) / பேலட் எண்.
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    inputMode="numeric"
                    value={palletQty}
                    onChange={(e) => setPalletQty(e.target.value)}
                    placeholder="e.g. 100"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white font-mono text-base font-semibold tabular-nums text-slate-900"
                  />
                </div>
              </div>

              {/* Auto-calculated Standard Pallet Weight & Tolerance Preview */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">
                    Std Pallet Weight / பேலட் நிலையான எடை
                  </span>
                  <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                    {validWeight > 0 && validPalletQty > 0
                      ? `${formatWeightKg(stdPalletWeightG)} (${stdPalletWeightG.toLocaleString('en-IN')} g)`
                      : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs border-t border-slate-200 pt-2">
                  <span className="font-semibold text-slate-600">
                    Auto Tolerance / தானியங்கி சகிப்புத்தன்மை
                  </span>
                  <span className="font-mono font-bold text-blue-800 tabular-nums">
                    {previewRule
                      ? `±${previewRule.toleranceG} g (${previewRule.pct}%)`
                      : 'Set 1 Pc Weight'}
                  </span>
                </div>
                {previewRule && (
                  <div className="text-[11px] text-slate-500">
                    Rule applied: {previewRule.ruleLabelEn} · {previewRule.ruleLabelTa}
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[52px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-base flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-sm"
            >
              {editingId ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
              {editingId ? 'Save Part Changes / மாற்றங்களை சேமி' : 'Save Part / பார்ட் சேமி'}
            </button>
          </form>

          {/* CSV / Text Paste Import Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3.5">
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="w-full flex items-center justify-between text-left min-h-[44px]"
            >
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-blue-700 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Import Master List (CSV / Paste)
                  </div>
                  <div className="text-xs text-slate-500">
                    CSV பதிவேற்றம் அல்லது உரை ஒட்டுக (Part No, Description)
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-blue-700">
                {showImport ? 'Hide' : 'Open'}
              </span>
            </button>

            {showImport && (
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="text-xs text-slate-600 leading-relaxed">
                  Format: <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">Part No, Description</code>{' '}
                  (optional 3rd/4th columns: <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">Weight_g, Pallet_Qty</code>).
                  Parts without weight are highlighted and blocked from weight check until updated.
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleCsvFile}
                    className="hidden"
                    id="master-csv-upload"
                  />
                  <label
                    htmlFor="master-csv-upload"
                    className="w-full min-h-[48px] rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-blue-800 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Upload className="w-4 h-4" />
                    Upload CSV File / CSV கோப்பை தேர்ந்தெடுக்கவும்
                  </label>
                </div>

                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  rows={4}
                  placeholder={`BRK-101, Front Brake Bracket\nBOL-205, Hex Flange Bolt M8, 18.5, 500\nHSG-310, Gear Housing Cover, 280, 40`}
                  className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400"
                />

                <button
                  type="button"
                  onClick={() => processImportedText(importText)}
                  disabled={!importText.trim()}
                  className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm transition"
                >
                  Import Pasted Rows / ஒட்டிய தரவை சேர்க்கவும்
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Master Parts Directory */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Master Parts List / மாஸ்டர் பட்டியல்
                </h2>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {parts.length} parts ·{' '}
                  <span className={missingCount > 0 ? 'font-bold text-red-700' : 'text-emerald-700 font-semibold'}>
                    {missingCount} missing weight
                  </span>
                </div>
              </div>

              {parts.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportMasterCsv}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </button>
              )}
            </div>

            {missingCount > 0 && (
              <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-900">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">
                    {missingCount} part(s) have missing weight (≤ 0 g).
                  </span>{' '}
                  Weight check is blocked for these parts until weight is entered. /
                  எடை இல்லாத பார்ட்களுக்கு எடை சரிபார்ப்பு தடுக்கப்படும்.
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search part no or name / பார்ட் தேடுக"
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    filterMode === 'all'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({parts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('missing')}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    filterMode === 'missing'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-red-700'
                  }`}
                >
                  Missing ({missingCount})
                </button>
              </div>
            </div>
          </div>

          {filteredParts.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <div className="text-base font-bold text-slate-800">
                {parts.length === 0
                  ? 'No master parts yet / மாஸ்டர் பார்ட் இல்லை'
                  : 'No matching parts / பொருத்தமான பார்ட் இல்லை'}
              </div>
              <p className="text-sm text-slate-500 max-w-sm mx-auto">
                {parts.length === 0
                  ? 'Add a part using the form or import a CSV list to start verifying supplier weights.'
                  : 'Try clearing the search query or switching filter.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[680px] overflow-y-auto">
              {filteredParts.map((part) => {
                const isMissing = !part.unitWeightG || part.unitWeightG <= 0;
                const stdPalletG = round2(part.unitWeightG * part.palletQty);
                const rule = isMissing
                  ? null
                  : getToleranceRule(part.unitWeightG, stdPalletG);

                return (
                  <div
                    key={part.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                      isMissing ? 'bg-red-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="font-mono font-bold text-base text-slate-900">
                          {part.partNo}
                        </span>
                        {isMissing && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            Weight Missing / எடை இல்லை
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-slate-700 break-words">
                        {part.description || '—'}
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                        <span className={isMissing ? 'font-bold text-red-700' : 'font-mono font-semibold text-slate-800'}>
                          1 Pc: {isMissing ? '0 g' : `${part.unitWeightG} g`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">Pallet Qty: {part.palletQty}</span>
                        {!isMissing && rule && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-slate-900">
                              Std Pallet: {formatWeightKg(stdPalletG)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-blue-700 font-semibold">
                              Tol: ±{rule.toleranceG} g
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(part, isMissing)}
                        className={`min-h-[44px] px-3.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                          isMissing
                            ? 'bg-red-600 hover:bg-red-700 text-white'
                            : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <Edit3 className="w-4 h-4" />
                        {isMissing ? 'Set Weight' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(part)}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 bg-white text-red-600 hover:bg-red-50 hover:border-red-300 flex items-center justify-center transition"
                        aria-label={`Delete ${part.partNo}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Part? / பார்ட்டை நீக்கவா?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.partNo} (${deleteTarget.description}) from the master list? Past saved packing slips will keep their recorded values.`
            : ''
        }
        confirmLabel="Delete / நீக்கு"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
