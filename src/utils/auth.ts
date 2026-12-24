import { AuthSession, UserAccount } from '../types';
import { generateId } from './weight';

const ACCOUNTS_KEY = 'swv_persistent_accounts_v1';
const SESSION_KEY = 'swv_active_session_v1';
const PIN_SALT = 'SWV_AUTH_SALT_2026_V1';

/**
 * Deterministic salted hash for 4-digit PINs (synchronous, works fully offline).
 */
export function hashPin(pin: string): string {
  const input = `${PIN_SALT}:${pin.trim()}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

function createDefaultAdmin(): UserAccount {
  const now = new Date().toISOString();
  return {
    id: 'USR-ADMIN',
    username: 'ADMIN',
    displayName: 'Administrator',
    role: 'admin',
    pinHash: hashPin('9999'),
    createdAt: now,
    updatedAt: now,
  };
}

export function loadAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed: UserAccount[] = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    const hasAdmin = list.some((a) => a.role === 'admin' && a.username === 'ADMIN');
    if (!hasAdmin) {
      const withAdmin = [createDefaultAdmin(), ...list];
      saveAccounts(withAdmin);
      return withAdmin;
    }
    return list;
  } catch {
    const fallback = [createDefaultAdmin()];
    saveAccounts(fallback);
    return fallback;
  }
}

export function saveAccounts(accounts: UserAccount[]): boolean {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    return true;
  } catch {
    return false;
  }
}

export function authenticateUser(
  usernameInput: string,
  pinInput: string
): AuthSession | null {
  const username = normalizeUsername(usernameInput);
  const pin = pinInput.trim();
  if (!username || !isValidFourDigitPin(pin)) return null;

  const accounts = loadAccounts();
  const matched = accounts.find((a) => normalizeUsername(a.username) === username);
  if (!matched) return null;

  if (matched.pinHash !== hashPin(pin)) return null;

  return {
    userId: matched.id,
    username: matched.username,
    displayName: matched.displayName,
    role: matched.role,
    loggedInAt: new Date().toISOString(),
  };
}

export function loadActiveSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.userId || !parsed?.username || !parsed?.role) return null;

    // Confirm user account still exists
    const exists = loadAccounts().some((a) => a.id === parsed.userId);
    if (!exists) {
      clearActiveSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveSession(session: AuthSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota error
  }
}

export function clearActiveSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage error
  }
}

export function createSupplierAccount(
  username: string,
  displayName: string,
  pin: string
): UserAccount {
  const now = new Date().toISOString();
  return {
    id: generateId('SUP'),
    username: normalizeUsername(username),
    displayName: displayName.trim() || normalizeUsername(username),
    role: 'supplier',
    pinHash: hashPin(pin.trim()),
    createdAt: now,
    updatedAt: now,
  };
}
