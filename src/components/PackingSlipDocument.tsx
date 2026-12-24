import React from 'react';
import { Trash2, Edit3, QrCode } from 'lucide-react';
import { VerifiedItem } from '../types';

export interface PackingSlipHeaderInfo {
  supplierName: string;
  slipNo: string;
  vehicleNo: string;
  tripNo: string;
  date: string;
}

interface PackingSlipDocumentProps {
  header: PackingSlipHeaderInfo;
  items: VerifiedItem[];
  qrUrl?: string;
  /** Optional screen-only row actions (hidden automatically on @media print). */
  onDeleteItem?: (item: VerifiedItem) => void;
  onEditItem?: (item: VerifiedItem) => void;
  onDownloadBagQr?: (item: VerifiedItem) => void;
}

export const PackingSlipDocument: React.FC<PackingSlipDocumentProps> = ({
  header,
  items,
  qrUrl,
  onDeleteItem,
  onEditItem,
  onDownloadBagQr,
}) => {
  const showActions = Boolean(onDeleteItem || onEditItem || onDownloadBagQr);
  const totalQty = items.reduce((sum, item) => sum + item.supplierQty, 0);
  const uniquePartCount = new Set(items.map((item) => item.partNo.toUpperCase())).size;

  return (
    <div className="bg-white text-black print-slip-sheet">
      {/* Compact A4 Header Grid */}
      <div className="border border-black border-b-0 p-2.5 sm:p-3 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-black pb-1.5">
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-black leading-none">
              PACKING SLIP
              <span className="ml-2 text-xs font-semibold text-slate-700">
                பேக்கிங் சிலிப்
              </span>
            </h3>
            <span className="text-[11px] font-semibold text-slate-700">
              Supplier Weight Verification
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-x-3 gap-y-1.5 text-xs">
            <div className="col-span-2 sm:col-span-2">
              <div className="text-[10px] font-bold uppercase text-slate-600">
                Supplier Name / சப்ளையர்
              </div>
              <div className="font-bold text-black break-words">
                {header.supplierName || '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-600">
                Packing Slip No
              </div>
              <div className="font-mono font-bold text-black">
                {header.slipNo || '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-600">
                Vehicle No / வாகனம்
              </div>
              <div className="font-mono font-bold text-black">
                {header.vehicleNo || '—'}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 flex sm:flex-col justify-between sm:justify-start gap-2 sm:gap-0.5">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-600">Trip: </span>
                <span className="font-mono font-bold text-black">{header.tripNo || '—'}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-600">Date: </span>
                <span className="font-mono font-bold text-black tabular-nums">{header.date || '—'}</span>
              </div>
            </div>
          </div>
        </div>

        {qrUrl && (
          <div className="shrink-0 flex flex-col items-center">
            <img
              src={qrUrl}
              alt={`Slip QR ${header.slipNo}`}
              className="w-20 h-20 border border-black p-0.5 bg-white"
            />
            <span className="text-[9px] font-mono font-bold text-black mt-0.5">
              SLIP QR
            </span>
          </div>
        )}
      </div>

      {/* Auto-Generated Compact Packing Slip Table (exact 5 print columns) */}
      <div className="overflow-x-auto print:overflow-visible">
        <table className="packing-slip-table text-xs">
          <thead>
            <tr>
              <th className="w-[46px] text-center font-bold">S.No</th>
              <th className="w-[130px] text-left font-bold">Part No</th>
              <th className="text-left font-bold">Description</th>
              <th className="w-[74px] text-right font-bold">Qty</th>
              <th className="w-[116px] text-center font-bold">Pallet / Bin</th>
              {showActions && (
                <th className="w-[104px] text-center font-bold no-print">Action</th>
              )}
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={showActions ? 6 : 5}
                  className="text-center text-slate-500 py-8 text-xs font-medium"
                >
                  No entries yet. Complete a Weight Check and click{' '}
                  <strong className="text-slate-900">Add / சேர்</strong> to auto-fill this packing slip.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="text-center font-mono font-semibold tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="font-mono font-bold text-black whitespace-nowrap">
                    {item.partNo}
                  </td>
                  <td className="text-black leading-snug">
                    {item.description || '—'}
                  </td>
                  <td className="text-right font-mono font-bold text-black tabular-nums whitespace-nowrap">
                    {item.supplierQty}
                  </td>
                  <td className="text-center font-mono font-bold text-black whitespace-nowrap">
                    {item.containerCode}
                  </td>
                  {showActions && (
                    <td className="no-print">
                      <div className="flex items-center justify-center gap-1">
                        {onDownloadBagQr && (
                          <button
                            type="button"
                            onClick={() => onDownloadBagQr(item)}
                            title={`Download Bag QR (${item.containerCode})`}
                            aria-label={`Download Bag QR for ${item.containerCode}`}
                            className="min-h-[30px] min-w-[30px] rounded-lg border border-slate-300 bg-white hover:bg-emerald-50 text-emerald-700 flex items-center justify-center transition"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onEditItem && (
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            title={`Edit ${item.partNo}`}
                            aria-label={`Edit ${item.partNo}`}
                            className="min-h-[30px] min-w-[30px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 flex items-center justify-center transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteItem && (
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item)}
                            title={`Remove ${item.partNo}`}
                            aria-label={`Remove ${item.partNo}`}
                            className="min-h-[30px] min-w-[30px] rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 flex items-center justify-center transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Totals & Signature Boxes (kept together on print) */}
      <div className="border border-black border-t-0 print-keep-together">
        <div className="grid grid-cols-2 border-b border-black text-xs bg-slate-50 print:bg-slate-100">
          <div className="px-3 py-2 border-r border-black flex items-center justify-between gap-2">
            <span className="font-bold text-slate-700">
              Total Parts / மொத்த பார்ட்:
            </span>
            <span className="font-mono text-sm font-extrabold text-black tabular-nums">
              {uniquePartCount}
              {items.length !== uniquePartCount && (
                <span className="text-[11px] font-semibold text-slate-600 ml-1">
                  ({items.length} rows)
                </span>
              )}
            </span>
          </div>
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <span className="font-bold text-slate-700">
              Total Qty / மொத்த எண்ணிக்கை:
            </span>
            <span className="font-mono text-sm font-extrabold text-black tabular-nums">
              {totalQty.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-black text-[11px]">
          <div className="p-2.5 h-20 flex flex-col justify-between">
            <div className="font-bold text-slate-700">
              Prepared By / தயாரித்தவர்
            </div>
            <div className="border-t border-slate-400 pt-0.5 text-[10px] text-slate-500">
              Signature &amp; Date
            </div>
          </div>
          <div className="p-2.5 h-20 flex flex-col justify-between">
            <div className="font-bold text-slate-700">
              Checked By / சரிபார்த்தவர்
            </div>
            <div className="border-t border-slate-400 pt-0.5 text-[10px] text-slate-500">
              Signature &amp; Date
            </div>
          </div>
          <div className="p-2.5 h-20 flex flex-col justify-between">
            <div className="font-bold text-slate-700">
              Driver / Receiver Sign
            </div>
            <div className="border-t border-slate-400 pt-0.5 text-[10px] text-slate-500">
              ஓட்டுநர் கையொப்பம்
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
