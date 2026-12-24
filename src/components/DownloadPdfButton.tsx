import React, { useState } from 'react';
import { FileDown } from 'lucide-react';
import { VerifiedItem } from '../types';
import { PdfSlipHeader, downloadPackingSlipPdf } from '../utils/pdfSlip';

interface DownloadPdfButtonProps {
  header: PdfSlipHeader;
  items: VerifiedItem[];
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  compact?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
  variant?: 'navy' | 'emerald' | 'outline';
}

export const DownloadPdfButton: React.FC<DownloadPdfButtonProps> = ({
  header,
  items,
  onNotify,
  compact = false,
  fullWidth = false,
  disabled = false,
  variant = 'navy',
}) => {
  const [downloading, setDownloading] = useState(false);

  const handleDownload = () => {
    if (disabled || items.length === 0) return;
    setDownloading(true);
    try {
      const filename = downloadPackingSlipPdf(header, items);
      onNotify?.(`PDF downloaded: ${filename} / PDF பதிவிறக்கப்பட்டது`, 'success');
    } catch {
      onNotify?.('Failed to generate PDF / PDF உருவாக்க முடியவில்லை', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const variantClasses =
    variant === 'emerald'
      ? 'bg-[#10b981] hover:bg-emerald-400 text-slate-950'
      : variant === 'outline'
        ? 'bg-white hover:bg-slate-50 border border-slate-300 text-slate-900'
        : 'bg-[#0f172a] hover:bg-slate-800 text-white border border-slate-700/60';

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={disabled || downloading || items.length === 0}
      className={`${fullWidth ? 'w-full' : ''} ${
        compact ? 'min-h-[42px] px-4 text-xs' : 'min-h-[42px] px-4 text-xs sm:text-sm'
      } rounded-full disabled:bg-slate-300 disabled:text-slate-500 disabled:border-slate-300 disabled:cursor-not-allowed font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition whitespace-nowrap ${variantClasses}`}
    >
      <FileDown
        className={`w-4 h-4 shrink-0 ${
          variant === 'navy' ? 'text-[#10b981]' : variant === 'outline' ? 'text-[#0f172a]' : ''
        }`}
      />
      <span>
        {downloading
          ? 'Saving PDF...'
          : compact
            ? 'PDF / பதிவிறக்கு'
            : 'Download PDF / PDF பதிவிறக்கு'}
      </span>
    </button>
  );
};
