import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Module-level store so a `beforeinstallprompt` event captured on the Login Screen
// persists seamlessly when the user signs in and the main header mounts.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let cachedIsInstalled = false;
const listeners = new Set<() => void>();
let globalListenersAttached = false;

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    document.referrer.startsWith('android-app://')
  );
}

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function attachGlobalListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  cachedIsInstalled = detectStandalone();

  const mediaQuery = window.matchMedia('(display-mode: standalone)');
  mediaQuery.addEventListener?.('change', (e) => {
    if (e.matches) {
      cachedIsInstalled = true;
      cachedDeferredPrompt = null;
      notifyListeners();
    }
  });

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    cachedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    cachedIsInstalled = true;
    cachedDeferredPrompt = null;
    notifyListeners();
  });
}

// Attach immediately on module import so early `beforeinstallprompt` events are never missed
attachGlobalListeners();

export function usePWAInstall() {
  const [, forceUpdate] = useState(0);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    attachGlobalListeners();
    cachedIsInstalled = detectStandalone() || cachedIsInstalled;

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleChange = () => forceUpdate((n) => n + 1);
    listeners.add(handleChange);
    // Sync immediately in case standalone status changed before mount
    handleChange();

    return () => {
      listeners.delete(handleChange);
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!cachedDeferredPrompt) return 'unavailable';
    try {
      await cachedDeferredPrompt.prompt();
      const { outcome } = await cachedDeferredPrompt.userChoice;
      if (outcome === 'accepted') {
        cachedIsInstalled = true;
        cachedDeferredPrompt = null;
        notifyListeners();
      }
      return outcome;
    } catch {
      return 'unavailable';
    }
  };

  return {
    isInstallable: Boolean(cachedDeferredPrompt),
    isInstalled: cachedIsInstalled,
    isIOS,
    promptInstall,
  };
}
