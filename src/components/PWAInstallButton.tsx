import React, { useState } from 'react';
import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onInstalled?: () => void;
  variant?: 'header' | 'login';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onInstalled,
  variant = 'header',
}) => {
  const { isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Automatically hide once running in standalone / installed mode
  if (isInstalled) return null;

  const handleClick = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      setShowGuide(false);
      onInstalled?.();
      return;
    }
    if (outcome === 'unavailable') {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install App / ஆப்பை இன்ஸ்டால் செய்க"
        title="Install App / ஆப்பை இன்ஸ்டால் செய்க"
        className={
          variant === 'login'
            ? 'min-h-[42px] px-4 rounded-full border border-emerald-300/80 bg-[#10b981] hover:bg-emerald-400 text-[#0f172a] font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 active:scale-[0.98] transition shadow-md'
            : 'min-h-[40px] px-3 sm:px-4 rounded-full border border-emerald-400/70 bg-[#10b981] hover:bg-emerald-400 text-[#0f172a] font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition shadow-sm'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        {variant === 'login' ? (
          <span>Install App / ஆப்பை இன்ஸ்டால் செய்க</span>
        ) : (
          <>
            <span className="hidden lg:inline">Install App / ஆப்பை இன்ஸ்டால் செய்க</span>
            <span className="hidden sm:inline lg:hidden">Install App</span>
            <span className="sm:hidden">Install</span>
          </>
        )}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 no-print"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0f172a] text-[#10b981] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                    Install App
                  </h3>
                  <p className="text-xs font-semibold text-[#10b981]">
                    ஆப்பை இன்ஸ்டால் செய்க
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[38px] min-w-[38px] -mr-1 -mt-1 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 flex items-center justify-center"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                  iPhone / iPad (Safari) — 2 Steps
                </div>
                <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-3">
                  <span className="w-7 h-7 rounded-full bg-[#0f172a] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-[#0f172a]">
                    <Share className="w-5 h-5" />
                  </div>
                  <div className="text-sm text-slate-800 leading-snug">
                    Tap <strong className="text-slate-950">Share</strong> in Safari toolbar
                    <div className="text-xs text-slate-500">Share பட்டனை அழுத்தவும்</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3">
                  <span className="w-7 h-7 rounded-full bg-[#10b981] text-[#0f172a] text-xs font-extrabold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-white border border-emerald-200 flex items-center justify-center shrink-0 text-emerald-700">
                    <PlusSquare className="w-5 h-5" />
                  </div>
                  <div className="text-sm text-slate-800 leading-snug">
                    Tap <strong className="text-slate-950">Add to Home Screen</strong>
                    <div className="text-xs text-slate-600">முகப்புத் திரையில் சேர்க்கவும்</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                  Android / Chrome — 2 Steps
                </div>
                <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-3">
                  <span className="w-7 h-7 rounded-full bg-[#0f172a] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-[#0f172a]">
                    <MoreVertical className="w-5 h-5" />
                  </div>
                  <div className="text-sm text-slate-800 leading-snug">
                    Tap menu <strong className="text-slate-950">⋮</strong> at top right
                    <div className="text-xs text-slate-500">மேலே உள்ள ⋮ மெனுவை அழுத்தவும்</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3">
                  <span className="w-7 h-7 rounded-full bg-[#10b981] text-[#0f172a] text-xs font-extrabold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-white border border-emerald-200 flex items-center justify-center shrink-0 text-emerald-700">
                    <Download className="w-5 h-5" />
                  </div>
                  <div className="text-sm text-slate-800 leading-snug">
                    Tap <strong className="text-slate-950">Install App</strong>
                    <div className="text-xs text-slate-600">Install App தேர்வு செய்யவும்</div>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[46px] rounded-full bg-[#0f172a] hover:bg-slate-800 text-white text-sm font-bold"
            >
              Got It / புரிந்தது
            </button>
          </div>
        </div>
      )}
    </>
  );
};
