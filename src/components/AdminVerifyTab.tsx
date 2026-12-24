import React, { useMemo, useState } from 'react';
import {
  Search,
  QrCode,
  Printer,
  Image as ImageIcon,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { PackingSlipRecord, UserAccount, VerifiedItem } from '../types';
import { formatWeightKg, parseQrText, round2 } from '../utils/weight';
import { downloadBagQrPng } from '../utils/qrSticker';
import { StatusLabel, statusSurfaceClasses } from './StatusLabel';
import { PhotoViewerModal } from './PhotoViewerModal';
import { WhatsAppShareButton } from './WhatsAppShareButton';
import { DownloadPdfButton } from './DownloadPdfButton';
import { sharePackingSlipToWhatsApp } from '../utils/whatsappShare';
import { SupplierUserManagement } from './SupplierUserManagement';

interface AdminVerifyTabProps {
  slips: PackingSlipRecord[];
  accounts: UserAccount[];
  onSaveAccounts: (accounts: UserAccount[]) => void;
  onViewSlip: (slip: PackingSlipRecord) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface MatchedItem {
  slip: PackingSlipRecord;
  item: VerifiedItem;
}

export const AdminVerifyTab: React.FC<AdminVerifyTabProps> = ({
  slips,
  accounts,
  onSaveAccounts,
  onViewSlip,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [photoModal, setPhotoModal] = useState<{ slip: PackingSlipRecord } | null>(null);

  const parsedQr = useMemo(() => {
    if (!query.includes('|') || !query.includes(':')) return null;
    const obj = parseQrText(query);
    return Object.keys(obj).length > 0 ? obj : null;
  }, [query]);

  const { matchedSlips, matchedItems } = useMemo(() => {
    const raw = query.trim();
    if (!raw) {
      return { matchedSlips: [] as PackingSlipRecord[], matchedItems: [] as MatchedItem[] };
    }

    if (parsedQr) {
      const qrSlip = (parsedQr.SLIP || '').toLowerCase();
      const qrCnt = (parsedQr.CNT || '').toLowerCase();
      const qrPart = (parsedQr.PART || '').toLowerCase();

      const items: MatchedItem[] = [];
      const slipSet = new Map<string, PackingSlipRecord>();

      for (const slip of slips) {
        const slipMatches = qrSlip && slip.slipNo.toLowerCase() === qrSlip;
        if (slipMatches) {
          slipSet.set(slip.id, slip);
        }
        for (const item of slip.items) {
          const cntMatch = qrCnt && qrCnt.split(',').includes(item.containerCode.toLowerCase());
          const partMatch = qrPart && item.partNo.toLowerCase() === qrPart;
          if ((slipMatches && (cntMatch || partMatch || (!qrCnt && !qrPart))) || (!qrSlip && (cntMatch || partMatch))) {
            items.push({ slip, item });
          }
        }
      }

      return {
        matchedSlips: Array.from(slipSet.values()),
        matchedItems: items,
      };
    }

    const q = raw.toLowerCase();
    const slipMatches: PackingSlipRecord[] = [];
    const itemMatches: MatchedItem[] = [];

    for (const slip of slips) {
      const headerHit =
        slip.slipNo.toLowerCase().includes(q) ||
        slip.vehicleNo.toLowerCase().includes(q) ||
        slip.supplierName.toLowerCase().includes(q) ||
        slip.qrText.toLowerCase().includes(q);
      if (headerHit) {
        slipMatches.push(slip);
      }

      for (const item of slip.items) {
        if (
          item.containerCode.toLowerCase().includes(q) ||
          item.partNo.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        ) {
          itemMatches.push({ slip, item });
        }
      }
    }

    return { matchedSlips: slipMatches, matchedItems: itemMatches };
  }, [query, parsedQr, slips]);

  const hasQuery = query.trim().length > 0;
  const totalResults = matchedSlips.length + matchedItems.length;

  return (
    <div className="space-y-5">
      {/* Supplier User Management (Admin Only) */}
      <SupplierUserManagement
        accounts={accounts}
        onSaveAccounts={onSaveAccounts}
        onNotify={onNotify}
      />

      {/* Search / Paste QR Input Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3.5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Admin Verify / அட்மின் சரிபார்ப்பு
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Search by Pallet / Container No (e.g. PLT-01), Packing Slip No, Part No, or paste scanned QR text.
            <br />
            பேலட் எண், சிலிப் எண், பார்ட் எண் அல்லது QR உரையை ஒட்டி தேடவும்.
          </p>
        </div>

        <div className="relative">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-4 pointer-events-none" />
          <textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            rows={2}
            placeholder="e.g. PLT-01, PS-2026-001, BRK-1042, or paste SWV-BAG|... QR text"
            className="w-full pl-11 pr-11 py-3 rounded-xl border border-slate-300 bg-white font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 resize-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="min-h-[44px] min-w-[44px] absolute right-1 top-1.5 flex items-center justify-center text-slate-400 hover:text-slate-700"
              aria-label="Clear search"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {parsedQr && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="font-bold text-blue-950 flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-blue-700" />
              QR Payload Decoded / QR தகவல் படிக்கப்பட்டது
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
              {Object.entries(parsedQr).map(([k, v]) => (
                <div key={k} className="bg-white border border-blue-100 rounded-lg px-2.5 py-1.5">
                  <div className="text-[10px] font-bold text-slate-500">{k}</div>
                  <div className="font-mono font-bold text-slate-900 truncate" title={v}>
                    {v}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Results Area */}
      {!hasQuery ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 shadow-sm">
          <div className="text-base font-bold text-slate-800">
            Ready to Verify / சரிபார்க்க தயார்
          </div>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {slips.length === 0
              ? 'No finalized slips saved yet. Complete a packing slip in the Verify tab first.'
              : `Enter a Container ID, Slip No, Part No, or paste QR text to search ${slips.length} saved packing slip(s).`}
          </p>
        </div>
      ) : totalResults === 0 ? (
        <div className="bg-red-50 border border-red-300 rounded-2xl p-8 text-center space-y-2">
          <AlertTriangle className="w-8 h-8 text-red-600 mx-auto" />
          <div className="text-base font-bold text-red-900">
            No Local Record Found / பதிவு கிடைக்கவில்லை
          </div>
          <p className="text-sm text-red-800 max-w-md mx-auto">
            No packing slip or container matched your search in this device&apos;s localStorage.
            {parsedQr && ' The decoded QR payload values are shown above for manual inspection.'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Matched Individual Containers */}
          {matchedItems.length > 0 && (
            <div className="space-y-3">
              <div className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                Matched Containers / பொருந்திய கண்டெய்னர்கள் ({matchedItems.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {matchedItems.map(({ slip, item }) => (
                  <div
                    key={`${slip.id}-${item.id}`}
                    className={`border-2 rounded-2xl p-4 space-y-3 shadow-sm ${statusSurfaceClasses(
                      item.status
                    )}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-lg font-extrabold text-slate-900">
                            {item.containerCode}
                          </span>
                          <span className="text-xs font-semibold opacity-75">
                            {item.containerType}
                          </span>
                        </div>
                        <div className="text-xs font-mono opacity-80">
                          Slip: {slip.slipNo} · {slip.date}
                        </div>
                      </div>
                      <StatusLabel status={item.status} compact />
                    </div>

                    <div className="bg-white/85 rounded-xl p-3 space-y-2 border border-black/5">
                      <div>
                        <div className="font-mono font-bold text-base text-slate-900">
                          {item.partNo}
                        </div>
                        <div className="text-xs text-slate-600">{item.description}</div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs tabular-nums border-t border-slate-200 pt-2">
                        <div>
                          <div className="text-slate-500">Qty</div>
                          <div className="font-mono font-bold text-slate-900">
                            {item.supplierQty} Nos
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Std Wt</div>
                          <div className="font-mono font-bold text-slate-900">
                            {formatWeightKg(item.stdWeightG)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Actual Wt</div>
                          <div className="font-mono font-bold text-slate-900">
                            {formatWeightKg(item.actualWeightG)}
                          </div>
                        </div>
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap gap-x-2">
                        <span>{slip.supplierName}</span>
                        <span>·</span>
                        <span className="font-mono font-semibold">{slip.vehicleNo}</span>
                        <span>·</span>
                        <span className="font-mono">Diff: {item.diffG > 0 ? '+' : ''}{round2(item.diffG)} g</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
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
                        onClick={() => onViewSlip(slip)}
                        className="min-h-[42px] px-3.5 rounded-full bg-white border border-slate-300 text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50"
                      >
                        <Printer className="w-4 h-4 text-[#0f172a]" />
                        Open Slip
                      </button>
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
                        className="min-h-[42px] px-3.5 rounded-full bg-white border border-slate-300 text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50"
                      >
                        <QrCode className="w-4 h-4 text-[#0f172a]" />
                        Bag QR
                      </button>
                      {slip.photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPhotoModal({ slip })}
                          className="min-h-[42px] px-3.5 rounded-full bg-white border border-slate-300 text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50"
                        >
                          <ImageIcon className="w-4 h-4 text-[#10b981]" />
                          Zoom Photo
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Matched Full Packing Slips */}
          {matchedSlips.length > 0 && (
            <div className="space-y-3">
              <div className="text-sm font-bold text-slate-800">
                Matched Packing Slips / பொருந்திய சிலிப்புகள் ({matchedSlips.length})
              </div>
              <div className="space-y-2.5">
                {matchedSlips.map((slip) => (
                  <div
                    key={slip.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <span className="font-mono text-base font-extrabold text-slate-900">
                          {slip.slipNo}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="font-mono text-xs text-slate-600">{slip.date}</span>
                        <span className="text-xs text-slate-400">·</span>
                        <StatusLabel status={slip.overallStatus} compact />
                      </div>
                      <div className="text-sm font-semibold text-slate-800">
                        {slip.supplierName} · <span className="font-mono">{slip.vehicleNo}</span>
                      </div>
                      <div className="text-xs text-slate-600 tabular-nums">
                        {slip.items.length} containers · {slip.totalQty} Nos ·{' '}
                        {formatWeightKg(slip.totalActualWeightG)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                      {slip.photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPhotoModal({ slip })}
                          title="Tap to zoom Packing Slip photo"
                          className="w-10 aspect-[1/1.414] rounded-lg overflow-hidden border border-slate-300 hover:border-[#10b981] bg-white shrink-0 shadow-sm transition"
                        >
                          <img
                            src={slip.photoDataUrl}
                            alt={`Slip ${slip.slipNo} thumbnail`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onViewSlip(slip)}
                        className="min-h-[42px] px-4 rounded-full bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Printer className="w-4 h-4 text-[#10b981]" />
                        Open Slip
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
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
    </div>
  );
};
