import React, { useMemo, useState } from 'react';
import {
  Download,
  Search,
  Printer,
  Edit3,
  Trash2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  QrCode,
} from 'lucide-react';
import { PackingSlipRecord, WeightStatus } from '../types';
import { escapeCsvCell, formatWeightKg, round2 } from '../utils/weight';
import { downloadBagQrPng, triggerCsvDownload } from '../utils/qrSticker';
import { StatusLabel } from './StatusLabel';
import { ConfirmModal } from './ConfirmModal';
import { PhotoViewerModal } from './PhotoViewerModal';
import { WhatsAppShareButton } from './WhatsAppShareButton';
import { DownloadPdfButton } from './DownloadPdfButton';
import { sharePackingSlipToWhatsApp } from '../utils/whatsappShare';

interface ReportsTabProps {
  slips: PackingSlipRecord[];
  onViewSlip: (slip: PackingSlipRecord) => void;
  onEditSlip: (slip: PackingSlipRecord) => void;
  onDeleteSlip: (slipId: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ReportsTab: React.FC<ReportsTabProps> = ({
  slips,
  onViewSlip,
  onEditSlip,
  onDeleteSlip,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | WeightStatus>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [photoModal, setPhotoModal] = useState<{ slip: PackingSlipRecord } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PackingSlipRecord | null>(null);

  const filteredSlips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return slips.filter((slip) => {
      if (statusFilter !== 'ALL' && slip.overallStatus !== statusFilter) return false;
      if (!q) return true;
      const inHeader =
        slip.slipNo.toLowerCase().includes(q) ||
        slip.supplierName.toLowerCase().includes(q) ||
        slip.vehicleNo.toLowerCase().includes(q) ||
        slip.tripNo.toLowerCase().includes(q) ||
        slip.date.includes(q);
      const inItems = slip.items.some(
        (it) =>
          it.partNo.toLowerCase().includes(q) ||
          it.containerCode.toLowerCase().includes(q) ||
          it.description.toLowerCase().includes(q)
      );
      return inHeader || inItems;
    });
  }, [slips, search, statusFilter]);

  const totalLineItems = useMemo(
    () => slips.reduce((sum, s) => sum + s.items.length, 0),
    [slips]
  );

  const totalWeightKg = useMemo(
    () => slips.reduce((sum, s) => sum + s.totalActualWeightG, 0) / 1000,
    [slips]
  );

  const handleExportCsv = () => {
    if (filteredSlips.length === 0) {
      onNotify('No records to export / ஏற்றுமதி செய்ய தரவு இல்லை', 'error');
      return;
    }

    const headers = [
      'Date',
      'Slip No',
      'Supplier',
      'Vehicle No',
      'Trip No',
      'Container Code',
      'Container Type',
      'Part No',
      'Description',
      'Qty (Nos)',
      '1 Pc Wt (g)',
      'Std Weight (g)',
      'Actual Weight (g)',
      'Actual Weight (kg)',
      'Tolerance (±g)',
      'Diff (g)',
      'Missing Nos',
      'Excess Nos',
      'Status',
      'Has Proof Photo',
    ];

    const rows: string[] = [];
    for (const slip of filteredSlips) {
      for (const item of slip.items) {
        rows.push(
          [
            escapeCsvCell(slip.date),
            escapeCsvCell(slip.slipNo),
            escapeCsvCell(slip.supplierName),
            escapeCsvCell(slip.vehicleNo),
            escapeCsvCell(slip.tripNo),
            escapeCsvCell(item.containerCode),
            escapeCsvCell(item.containerType),
            escapeCsvCell(item.partNo),
            escapeCsvCell(item.description),
            escapeCsvCell(item.supplierQty),
            escapeCsvCell(item.unitWeightG),
            escapeCsvCell(round2(item.stdWeightG)),
            escapeCsvCell(round2(item.actualWeightG)),
            escapeCsvCell((item.actualWeightG / 1000).toFixed(3)),
            escapeCsvCell(round2(item.toleranceG)),
            escapeCsvCell(round2(item.diffG)),
            escapeCsvCell(round2(item.missingNos)),
            escapeCsvCell(round2(item.extraNos)),
            escapeCsvCell(item.status),
            escapeCsvCell(slip.photoDataUrl ? 'YES' : 'NO'),
          ].join(',')
        );
      }
    }

    const stamp = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(
      `supplier_weight_report_${stamp}.csv`,
      [headers.join(','), ...rows].join('\n')
    );
    onNotify(`Exported ${rows.length} rows to CSV`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* Compact Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Saved Slips / சிலிப்</div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1 tabular-nums">
            {slips.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Containers / பெட்டி</div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1 tabular-nums">
            {totalLineItems}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Total Wt / மொத்தம்</div>
          <div className="text-2xl font-extrabold font-mono text-blue-800 mt-1 tabular-nums truncate">
            {totalWeightKg.toFixed(1)} kg
          </div>
        </div>
      </div>

      {/* Filter & Export Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search slip no, supplier, vehicle, part, container..."
            className="w-full min-h-[46px] pl-10 pr-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-full">
            {(['ALL', 'OK', 'SHORTAGE', 'EXCESS'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold transition whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#0f172a] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredSlips.length === 0}
            className="min-h-[46px] px-5 rounded-full bg-[#0f172a] hover:bg-slate-800 disabled:bg-slate-300 text-white font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm"
          >
            <Download className="w-4 h-4 text-[#10b981]" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Slip Records List */}
      {filteredSlips.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 shadow-sm">
          <div className="text-base font-bold text-slate-800">
            {slips.length === 0
              ? 'No finalized packing slips yet / அறிக்கை இல்லை'
              : 'No slips match your filter / பொருத்தமான சிலிப் இல்லை'}
          </div>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            Complete a verification in the Verify tab to save it to this local report log.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSlips.map((slip) => {
            const expanded = expandedId === slip.id;
            return (
              <article
                key={slip.id}
                className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
              >
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="font-mono text-lg font-extrabold text-slate-900">
                          {slip.slipNo}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                          {slip.date}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-800 break-words">
                        {slip.supplierName}
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span className="font-mono font-semibold">{slip.vehicleNo}</span>
                        {slip.tripNo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Trip {slip.tripNo}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{slip.items.length} containers</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-bold text-slate-900">
                          {slip.totalQty} Nos
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-bold text-slate-900">
                          {formatWeightKg(slip.totalActualWeightG)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 shrink-0">
                      {slip.photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPhotoModal({ slip })}
                          title="Tap to zoom Packing Slip photo"
                          className="relative w-12 aspect-[1/1.414] rounded-lg overflow-hidden border border-slate-300 hover:border-[#10b981] bg-white shrink-0 shadow-sm transition"
                        >
                          <img
                            src={slip.photoDataUrl}
                            alt={`Slip ${slip.slipNo} preview`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}
                      <StatusLabel status={slip.overallStatus} compact />
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <WhatsAppShareButton
                      photoDataUrl={slip.photoDataUrl}
                      info={{
                        supplierName: slip.supplierName,
                        slipNo: slip.slipNo,
                        vehicleNo: slip.vehicleNo,
                        tripNo: slip.tripNo,
                        date: slip.date,
                        items: slip.items,
                        totalQty: slip.totalQty,
                      }}
                      onNotify={onNotify}
                      compact
                    />

                    <DownloadPdfButton
                      header={{
                        supplierName: slip.supplierName,
                        slipNo: slip.slipNo,
                        vehicleNo: slip.vehicleNo,
                        tripNo: slip.tripNo,
                        date: slip.date,
                      }}
                      items={slip.items}
                      onNotify={onNotify}
                      variant="navy"
                      compact
                    />

                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : slip.id)}
                      className="min-h-[42px] px-3.5 rounded-full border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      {expanded ? 'Hide Items' : `Items (${slip.items.length})`}
                    </button>

                    <button
                      type="button"
                      onClick={() => onViewSlip(slip)}
                      className="min-h-[42px] px-3.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Printer className="w-4 h-4 text-[#0f172a]" />
                      Slip &amp; QR
                    </button>

                    {slip.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setPhotoModal({ slip })}
                        className="min-h-[42px] px-3.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <ImageIcon className="w-4 h-4 text-[#10b981]" />
                        Zoom
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditSlip(slip)}
                      className="min-h-[42px] px-3.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Edit3 className="w-4 h-4" />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(slip)}
                      className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-300 bg-white text-red-600 hover:bg-red-50 hover:border-red-300 flex items-center justify-center ml-auto"
                      aria-label={`Delete slip ${slip.slipNo}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Expanded Container Details */}
                {expanded && (
                  <div className="border-t border-slate-200 bg-slate-50 p-4 overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-300 text-slate-600 font-bold">
                          <th className="py-2 pr-3 whitespace-nowrap">Container</th>
                          <th className="py-2 pr-3">Part No / Description</th>
                          <th className="py-2 pr-3 text-right whitespace-nowrap">Qty</th>
                          <th className="py-2 pr-3 text-right whitespace-nowrap">Std Wt</th>
                          <th className="py-2 pr-3 text-right whitespace-nowrap">Actual Wt</th>
                          <th className="py-2 pr-3 whitespace-nowrap">Status</th>
                          <th className="py-2 text-right whitespace-nowrap">Bag QR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {slip.items.map((item) => (
                          <tr key={item.id}>
                            <td className="py-2.5 pr-3 font-mono font-bold text-blue-800 whitespace-nowrap">
                              {item.containerCode}
                              <div className="font-sans font-normal text-[11px] text-slate-500">
                                {item.containerType}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-mono font-bold text-slate-900">{item.partNo}</div>
                              <div className="text-slate-600">{item.description}</div>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                              {item.supplierQty}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                              {formatWeightKg(item.stdWeightG)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                              {formatWeightKg(item.actualWeightG)}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <StatusLabel status={item.status} compact />
                            </td>
                            <td className="py-2.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  downloadBagQrPng(item, {
                                    supplierName: slip.supplierName,
                                    slipNo: slip.slipNo,
                                    vehicleNo: slip.vehicleNo,
                                    tripNo: slip.tripNo,
                                    date: slip.date,
                                  }).then(() =>
                                    onNotify(`Downloaded QR for ${item.containerCode}`, 'success')
                                  )
                                }
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <QrCode className="w-3.5 h-3.5 text-blue-700" />
                                QR PNG
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <PhotoViewerModal
        src={photoModal?.slip.photoDataUrl || null}
        caption={photoModal ? `Slip ${photoModal.slip.slipNo} · ${photoModal.slip.supplierName}` : undefined}
        onClose={() => setPhotoModal(null)}
        onShareWhatsApp={
          photoModal
            ? () =>
                sharePackingSlipToWhatsApp(photoModal.slip.photoDataUrl, {
                  supplierName: photoModal.slip.supplierName,
                  slipNo: photoModal.slip.slipNo,
                  vehicleNo: photoModal.slip.vehicleNo,
                  tripNo: photoModal.slip.tripNo,
                  date: photoModal.slip.date,
                  items: photoModal.slip.items,
                  totalQty: photoModal.slip.totalQty,
                }).then((outcome) => {
                  if (outcome === 'shared') onNotify('Packing Slip shared', 'success');
                  if (outcome === 'fallback')
                    onNotify('Image downloaded & WhatsApp opened — attach to send!', 'info');
                })
            : undefined
        }
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Packing Slip? / சிலிப்பை நீக்கவா?"
        description={
          deleteTarget
            ? `Permanently remove packing slip ${deleteTarget.slipNo} (${deleteTarget.supplierName}) from localStorage report log?`
            : ''
        }
        confirmLabel="Delete / நீக்கு"
        destructive
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteSlip(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
