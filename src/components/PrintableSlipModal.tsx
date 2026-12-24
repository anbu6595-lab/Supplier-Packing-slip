import React, { useEffect, useState } from 'react';
import { X, Printer, Copy, Check, QrCode, Edit3 } from 'lucide-react';
import { PackingSlipRecord } from '../types';
import { generateQrDataUrl, downloadBagQrPng } from '../utils/qrSticker';
import { formatWeightKg, round2 } from '../utils/weight';
import { StatusLabel } from './StatusLabel';

interface PrintableSlipModalProps {
  slip: PackingSlipRecord | null;
  onClose: () => void;
  onEditSlip?: (slip: PackingSlipRecord) => void;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const PrintableSlipModal: React.FC<PrintableSlipModalProps> = ({
  slip,
  onClose,
  onEditSlip,
  onNotify,
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!slip) {
      setQrUrl('');
      return;
    }
    generateQrDataUrl(slip.qrText, 240)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [slip]);

  if (!slip) return null;

  const handleCopyQr = async () => {
    try {
      await navigator.clipboard.writeText(slip.qrText);
      setCopied(true);
      onNotify?.('QR text copied / QR உரை நகலெடுக்கப்பட்டது', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.('Unable to copy automatically — please select and copy', 'error');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/65 p-0 sm:p-4 overflow-y-auto print:bg-white print:p-0 print:static"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white sm:rounded-2xl shadow-2xl border border-slate-200 my-0 sm:my-6 overflow-hidden print-slip-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Action Toolbar (hidden on print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 no-print">
          <div className="text-sm font-bold text-slate-900">
            Printable Packing Slip / அச்சு சிலிப்
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onEditSlip && (
              <button
                type="button"
                onClick={() => onEditSlip(slip)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-800 font-semibold text-sm flex items-center gap-1.5 hover:bg-slate-100 whitespace-nowrap"
              >
                <Edit3 className="w-4 h-4" />
                Edit / திருத்து
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[44px] px-4 rounded-xl bg-blue-700 text-white font-bold text-sm flex items-center gap-1.5 hover:bg-blue-800 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print / அச்சிடு
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-200 hover:text-slate-900"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Body */}
        <div className="p-5 sm:p-8 space-y-6">
          {/* Header Grid */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 border-b-2 border-slate-900 pb-5">
            <div className="space-y-1.5">
              <div className="text-xs font-bold tracking-wide text-slate-500">
                Supplier Weight Verification App · சப்ளையர் எடை சரிபார்ப்பு
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900 leading-tight">
                Packing Slip #{slip.slipNo}
              </h2>
              <div className="pt-1">
                <StatusLabel status={slip.overallStatus} />
              </div>
            </div>

            {qrUrl && (
              <div className="flex flex-col items-center shrink-0">
                <img
                  src={qrUrl}
                  alt={`QR Code for slip ${slip.slipNo}`}
                  className="w-28 h-28 border border-slate-300 rounded-lg p-1 bg-white"
                />
                <span className="text-[11px] font-mono text-slate-600 mt-1">
                  SLIP QR
                </span>
              </div>
            )}
          </div>

          {/* Slip Metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div>
              <div className="text-xs font-semibold text-slate-500">Supplier / சப்ளையர்</div>
              <div className="font-bold text-slate-900 mt-0.5 break-words">{slip.supplierName}</div>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-500">Vehicle / வாகனம்</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">{slip.vehicleNo}</div>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-500">Trip No / டிரிப் எண்</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">{slip.tripNo || '-'}</div>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-500">Date / தேதி</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">{slip.date}</div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-700">
                  <th className="py-3 px-3 whitespace-nowrap">Container</th>
                  <th className="py-3 px-3">Part No / Description</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Qty</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Std Wt</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Actual Wt</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Diff / Tol</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 text-right no-print whitespace-nowrap">Bag QR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {slip.items.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="py-3 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {item.containerCode}
                      <div className="font-sans text-[11px] font-normal text-slate-500">
                        {item.containerType}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono font-bold text-slate-900">{item.partNo}</div>
                      <div className="text-xs text-slate-600">{item.description}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                      {item.supplierQty}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatWeightKg(item.stdWeightG)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                      {formatWeightKg(item.actualWeightG)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <div
                        className={
                          item.status === 'SHORTAGE'
                            ? 'text-red-700 font-bold'
                            : item.status === 'EXCESS'
                              ? 'text-amber-700 font-bold'
                              : 'text-emerald-700 font-semibold'
                        }
                      >
                        {item.diffG > 0 ? '+' : ''}
                        {round2(item.diffG)} g
                      </div>
                      <div className="text-slate-500">±{round2(item.toleranceG)} g</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <StatusLabel status={item.status} compact />
                      {item.status === 'SHORTAGE' && (
                        <div className="text-[11px] font-bold text-red-700 tabular-nums mt-0.5">
                          Miss: {round2(item.missingNos)} Nos
                        </div>
                      )}
                      {item.status === 'EXCESS' && (
                        <div className="text-[11px] font-bold text-amber-700 tabular-nums mt-0.5">
                          +{round2(item.extraNos)} Nos
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right no-print whitespace-nowrap">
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
                            onNotify?.(`Downloaded QR for ${item.containerCode}`, 'success')
                          )
                        }
                        className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        PNG
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t-2 border-slate-300 font-bold text-slate-900">
                  <td className="py-3 px-3" colSpan={2}>
                    Total / மொத்தம் ({slip.items.length} containers)
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {slip.totalQty}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {formatWeightKg(slip.totalStdWeightG)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {formatWeightKg(slip.totalActualWeightG)}
                  </td>
                  <td className="py-3 px-3" colSpan={3}></td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Proof Photo + QR Text */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {slip.photoDataUrl ? (
              <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="text-xs font-bold text-slate-600">
                  Loading Proof Photo / ஆதாரப் புகைப்படம்
                </div>
                <img
                  src={slip.photoDataUrl}
                  alt="Proof of loading"
                  className="w-full max-h-56 object-contain rounded-lg bg-slate-100"
                />
              </div>
            ) : (
              <div className="border border-dashed border-slate-300 rounded-xl p-4 text-xs text-slate-500">
                No proof photo attached / ஆதாரப் புகைப்படம் இணைக்கப்படவில்லை
              </div>
            )}

            <div className="border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-600">
                  QR Verification Text / QR உரை
                </div>
                <button
                  type="button"
                  onClick={handleCopyQr}
                  className="no-print min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy QR'}
                </button>
              </div>
              <textarea
                readOnly
                value={slip.qrText}
                rows={4}
                className="w-full text-[11px] font-mono bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-800 break-all resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-200 text-xs text-slate-500">
            <span>Verified locally · Revisions: {slip.editedCount}</span>
            <span>Supervisor Sign / மேற்பார்வையாளர் கையொப்பம்: ___________________</span>
          </div>
        </div>
      </div>
    </div>
  );
};
