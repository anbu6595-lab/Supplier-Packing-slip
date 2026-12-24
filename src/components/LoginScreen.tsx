import React, { useState } from 'react';
import { Scale, Lock, User, Delete, AlertCircle, LogIn } from 'lucide-react';
import { AuthSession } from '../types';
import { authenticateUser, isValidFourDigitPin } from '../utils/auth';
import { verifyCloudSupplierPin } from '../utils/cloudSync';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  onLoginSuccess: (session: AuthSession) => void;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'info') => void;
  googleEmail?: string | null;
  onGoogleSignIn?: () => Promise<void>;
  onGoogleSignOut?: () => Promise<void>;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'BACK'];

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginSuccess,
  onNotify,
  googleEmail,
  onGoogleSignIn,
  onGoogleSignOut,
}) => {
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handlePinChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    setPin(digits);
    if (error) setError(null);
  };

  const handleKeyTap = (key: string) => {
    if (error) setError(null);
    if (key === 'CLEAR') {
      setPin('');
      return;
    }
    if (key === 'BACK') {
      setPin((prev) => prev.slice(0, -1));
      return;
    }
    setPin((prev) => (prev.length < 4 ? prev + key : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser) {
      setError('Enter your Username / பயனர் பெயரை உள்ளிடவும்');
      return;
    }
    if (!isValidFourDigitPin(pin)) {
      setError('Enter a valid 4-digit PIN / சரியான 4-இலக்க PIN-ஐ உள்ளிடவும்');
      return;
    }

    setSubmitting(true);
    try {
      // When Google account is connected, verify against persistent Cloud SQL first
      if (googleEmail) {
        const cloudResult = await verifyCloudSupplierPin(cleanUser, pin);
        if (cloudResult && cloudResult !== 'offline') {
          setError(null);
          onLoginSuccess({
            userId: cloudResult.id,
            username: cloudResult.username,
            displayName: cloudResult.displayName,
            role: cloudResult.role,
            loggedInAt: new Date().toISOString(),
          });
          return;
        }
        if (cloudResult === null) {
          setError(
            'Invalid Username or 4-digit PIN / பயனர் பெயர் அல்லது 4-இலக்க PIN தவறானது'
          );
          setPin('');
          return;
        }
      }

      // Offline / local fallback
      const session = authenticateUser(cleanUser, pin);
      if (!session) {
        setError(
          'Invalid Username or 4-digit PIN / பயனர் பெயர் அல்லது 4-இலக்க PIN தவறானது'
        );
        setPin('');
        return;
      }

      setError(null);
      onLoginSuccess(session);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0f172a] flex flex-col pt-safe pb-safe">
      {/* Login Screen Top Header with One-Tap Install App Button */}
      <header className="w-full max-w-5xl mx-auto px-4 pt-3 pb-1 flex items-center justify-end min-h-[54px]">
        <PWAInstallButton
          variant="login"
          onInstalled={() =>
            onNotify?.('App installed! / ஆப் இன்ஸ்டால் செய்யப்பட்டது', 'success')
          }
        />
      </header>

      <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-700/40 overflow-hidden">
        {/* Card Brand Header */}
        <div className="bg-[#0f172a] px-6 pt-7 pb-6 text-center border-b border-slate-800 space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-[#10b981] text-white flex items-center justify-center mx-auto shadow-lg shadow-emerald-950/50">
            <Scale className="w-9 h-9" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Supplier Weight Verification
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-[#10b981] mt-1">
              சப்ளையர் எடை சரிபார்ப்பு
            </p>
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5" autoComplete="off">
          {/* Username */}
          <div className="space-y-1.5">
            <label
              htmlFor="login-username"
              className="block text-xs font-bold text-slate-700"
            >
              Username / பயனர் பெயர்
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value.toUpperCase());
                  if (error) setError(null);
                }}
                placeholder="e.g. ADMIN or Supplier ID"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                className="w-full min-h-[50px] pl-10 pr-4 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white font-mono text-base font-bold text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Masked 4-Digit PIN Input */}
          <div className="space-y-2">
            <label
              htmlFor="login-pin"
              className="block text-xs font-bold text-slate-700"
            >
              4-Digit PIN / 4-இலக்க PIN
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                value={pin}
                onChange={(e) => handlePinChange(e.target.value)}
                placeholder="••••"
                className="w-full min-h-[52px] pl-10 pr-4 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white font-mono text-2xl font-extrabold text-center tracking-[0.55em] text-slate-900 placeholder:tracking-[0.35em] placeholder:text-slate-400"
              />
            </div>

            {/* 4 PIN Slot Dots */}
            <div className="flex items-center justify-center gap-3 pt-0.5" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`w-3 h-3 rounded-full transition ${
                    idx < pin.length ? 'bg-[#10b981] scale-110' : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Bilingual Error Banner */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 bg-red-50 border border-red-300 text-red-900 rounded-xl p-3 text-xs font-bold leading-snug"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Touch-Friendly 4-Digit Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2">
            {KEYPAD_KEYS.map((key) => {
              const isAction = key === 'CLEAR' || key === 'BACK';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKeyTap(key)}
                  aria-label={
                    key === 'CLEAR' ? 'Clear PIN' : key === 'BACK' ? 'Backspace' : `Digit ${key}`
                  }
                  className={`min-h-[48px] rounded-xl font-bold transition active:scale-95 flex items-center justify-center ${
                    isAction
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs'
                      : 'bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-900 font-mono text-lg'
                  }`}
                >
                  {key === 'CLEAR' ? (
                    'Clear'
                  ) : key === 'BACK' ? (
                    <Delete className="w-5 h-5" />
                  ) : (
                    key
                  )}
                </button>
              );
            })}
          </div>

          {/* Login Primary Pill Button */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[54px] rounded-full bg-[#10b981] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition"
          >
            <LogIn className="w-5 h-5" />
            {submitting ? 'Checking...' : 'Login / உள்நுழைக'}
          </button>

          {/* Optional Google Account Sign-In for Cross-Device Cloud Storage */}
          {(onGoogleSignIn || onGoogleSignOut) && (
            <div className="pt-3 border-t border-slate-200 space-y-2 text-center">
              {googleEmail ? (
                <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-700 truncate">
                    {googleEmail}
                  </span>
                  {onGoogleSignOut && (
                    <button
                      type="button"
                      onClick={() => {
                        void onGoogleSignOut();
                      }}
                      className="text-slate-600 hover:text-red-700 font-bold whitespace-nowrap shrink-0"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              ) : (
                onGoogleSignIn && (
                  <button
                    type="button"
                    onClick={() => {
                      void onGoogleSignIn();
                    }}
                    className="w-full min-h-[44px] rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 transition"
                  >
                    Sign in with Google for Cloud Sync
                  </button>
                )
              )}
            </div>
          )}

          <p className="text-[11px] text-center text-slate-500">
            Authorized Suppliers &amp; Admin only · Protected session
          </p>
        </form>
        </div>
      </div>
    </div>
  );
};
