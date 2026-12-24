import React, { useEffect, useState } from 'react';
import { X, Printer, Copy, Check, Edit3 } from 'lucide-react';
import { PackingSlipRecord } from '../types';
import { generateQrDataUrl, downloadBagQrPng } from '../utils/qrSticker';
import { PackingSlipDocument } from './PackingSlipDocument';
import { WhatsAppShareButton } from './WhatsAppShareButton';
import { DownloadPdfButton } from './DownloadPdfButton';
import { PhotoViewerModal } from './PhotoViewerModal';
import { sharePackingSlipToWhatsApp } from '../utils/whatsappShare';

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
  const [zoomOpen, setZoomOpen] = useState(false);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/65 p-0 sm:p-4 overflow-y-auto print:bg-white print:p-0 print:static print:overflow-visible"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white sm:rounded-2xl shadow-2xl border border-slate-200 my-0 sm:my-6 overflow-hidden print-slip-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Action Toolbar (hidden on print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 bg-[#0f172a] text-white no-print">
          <div className="text-sm font-bold">
            A4 Packing Slip #{slip.slipNo} / அச்சு சிலிப்
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onEditSlip && (
              <button
                type="button"
                onClick={() => onEditSlip(slip)}
                className="min-h-[40px] px-4 rounded-full border border-white/25 bg-white/10 text-white font-bold text-xs flex items-center gap-1.5 hover:bg-white/20 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit / திருத்து
              </button>
            )}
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
              variant="outline"
              compact
            />
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] px-5 rounded-full bg-[#10b981] text-slate-950 font-bold text-xs flex items-center gap-1.5 hover:bg-emerald-400 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print A4 / அச்சிடு
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Crisp Compact A4 Packing Slip Body */}
        <div className="p-4 sm:p-6 print:p-0 space-y-4 print:space-y-0">
          <PackingSlipDocument
            header={{
              supplierName: slip.supplierName,
              slipNo: slip.slipNo,
              vehicleNo: slip.vehicleNo,
              tripNo: slip.tripNo,
              date: slip.date,
            }}
            items={slip.items}
            qrUrl={qrUrl}
            onDownloadBagQr={(item) =>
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
          />

          {/* Proof Photo + QR Verification Text (screen-only to keep A4 print clean & compact) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start pt-2 no-print">
            <div className="space-y-3">
              {slip.photoDataUrl ? (
                <div className="border border-slate-200 rounded-2xl p-3 space-y-2.5">
                  <div className="text-xs font-bold text-slate-600">
                    A4 Packing Slip Photo / ஆதாரப் புகைப்படம் (Tap to Zoom)
                  </div>
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    className="w-36 aspect-[1/1.414] mx-auto block rounded-xl overflow-hidden border border-slate-300 hover:border-[#10b981] bg-slate-100 shadow-sm transition"
                  >
                    <img
                      src={slip.photoDataUrl}
                      alt="A4 proof of loading"
                      className="w-full h-full object-cover"
                    />
                  </button>
                </div>
              ) : (
                <div className="border border-dashed border-slate-300 rounded-2xl p-4 text-xs text-slate-500">
                  No proof photo attached — Share to WhatsApp will send a crisp generated A4 slip image.
                </div>
              )}

              <div className="grid grid-cols-1 gap-2">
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
                  fullWidth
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
                  fullWidth
                  variant="navy"
                />
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-600">
                  QR Verification Text / QR உரை
                </div>
                <button
                  type="button"
                  onClick={handleCopyQr}
                  className="min-h-[34px] px-3 rounded-full border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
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
        </div>
      </div>

      <PhotoViewerModal
        src={zoomOpen ? slip.photoDataUrl : null}
        caption={`Packing Slip ${slip.slipNo} · ${slip.supplierName}`}
        onClose={() => setZoomOpen(false)}
        onShareWhatsApp={() =>
          sharePackingSlipToWhatsApp(slip.photoDataUrl, {
            supplierName: slip.supplierName,
            slipNo: slip.slipNo,
            vehicleNo: slip.vehicleNo,
            tripNo: slip.tripNo,
            date: slip.date,
            items: slip.items,
            totalQty: slip.totalQty,
          }).then((outcome) => {
            if (outcome === 'shared') onNotify?.('Packing Slip shared', 'success');
            if (outcome === 'fallback')
              onNotify?.('Image downloaded & WhatsApp opened — attach to send!', 'info');
          })
        }
      />
    </div>
  );
};
