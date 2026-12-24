import React from 'react';
import { X } from 'lucide-react';

interface PhotoViewerModalProps {
  src: string | null;
  caption?: string;
  onClose: () => void;
}

export const PhotoViewerModal: React.FC<PhotoViewerModalProps> = ({
  src,
  caption,
  onClose,
}) => {
  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 no-print"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="relative max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div className="text-sm font-bold text-slate-900 truncate pr-4">
            {caption || 'Proof Photo / ஆதாரப் புகைப்படம்'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close photo"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto">
          <img
            src={src}
            alt={caption || 'Loading proof photo'}
            className="max-w-full max-h-[75vh] object-contain"
          />
        </div>
      </div>
    </div>
  );
};
