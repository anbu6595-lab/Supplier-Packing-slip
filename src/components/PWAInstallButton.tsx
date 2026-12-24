import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallButtonProps {
  onInstalled?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ onInstalled }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const checkStandalone = () =>
      mediaQuery.matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(checkStandalone());

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
      onInstalled?.();
    };

    mediaQuery.addEventListener?.('change', handleDisplayModeChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mediaQuery.removeEventListener?.('change', handleDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [onInstalled]);

  // Hide automatically once installed (or running in standalone mode)
  if (isInstalled) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install App / ஆப்பை இன்ஸ்டால் செய்க"
        title="Install App / ஆப்பை இன்ஸ்டால் செய்க"
        className="min-h-[40px] px-3 sm:px-4 rounded-full border border-emerald-400/70 bg-[#10b981] hover:bg-emerald-400 text-[#0f172a] font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition shadow-sm"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden lg:inline">Install App / ஆப்பை இன்ஸ்டால் செய்க</span>
        <span className="hidden sm:inline lg:hidden">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 no-print"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                  Install App / ஆப்பை இன்ஸ்டால் செய்க
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add Weight Verify to your home screen for one-tap offline access.
                </p>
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
              <div className="space-y-2.5 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5 leading-relaxed">
                <div className="font-bold text-slate-900 text-xs">iPhone / iPad (Safari)</div>
                <p>
                  1. Tap the <strong>Share</strong> button in Safari.
                  <br />
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.
                </p>
                <p className="text-xs text-slate-500 pt-1 border-t border-slate-200">
                  Safari-இல் <strong>Share</strong> பட்டனை அழுத்தி,{' '}
                  <strong>Add to Home Screen</strong> தேர்வு செய்யவும்.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5 leading-relaxed">
                <div className="font-bold text-slate-900 text-xs">Android / Desktop (Chrome / Edge)</div>
                <p>
                  1. Open the browser menu (<strong>⋮</strong>) at the top right.
                  <br />
                  2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
                <p className="text-xs text-slate-500 pt-1 border-t border-slate-200">
                  Chrome மெனுவை (<strong>⋮</strong>) திறந்து,{' '}
                  <strong>Install app / Add to Home screen</strong> தேர்வு செய்யவும்.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[46px] rounded-full bg-[#0f172a] hover:bg-slate-800 text-white text-sm font-bold"
            >
              Close / மூடு
            </button>
          </div>
        </div>
      )}
    </>
  );
};
