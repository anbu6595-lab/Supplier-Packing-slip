import { ContainerCounters, DraftState, MasterPart, PackingSlipRecord, UserAccount } from '../types';
import { todayIsoDate } from './weight';

/**
 * Legacy v1 keys (migrated safely once into ADMIN scope so zero existing data is ever lost).
 */
const LEGACY_KEYS = {
  MASTER: 'swv_master_parts_v1',
  SLIPS: 'swv_packing_slips_v1',
  DRAFT: 'swv_draft_slip_v1',
  MIGRATED_FLAG: 'swv_migrated_to_scoped_v1',
};

function userScopeKey(userId: string): string {
  return userId.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function masterKey(userId: string): string {
  return `swv_master_parts_user_${userScopeKey(userId)}`;
}

function slipsKey(userId: string): string {
  return `swv_packing_slips_user_${userScopeKey(userId)}`;
}

function draftKey(userId: string): string {
  return `swv_draft_slip_user_${userScopeKey(userId)}`;
}

export const DEFAULT_COUNTERS: ContainerCounters = {
  Pallet: 1,
  Bin: 1,
  'PP Box': 1,
  'Carton Box': 1,
};

export function createEmptyDraft(keepSupplierName = ''): DraftState {
  return {
    header: {
      supplierName: keepSupplierName,
      slipNo: '',
      vehicleNo: '',
      tripNo: '',
      date: todayIsoDate(),
      locked: false,
    },
    items: [],
    photoDataUrl: null,
    counters: { ...DEFAULT_COUNTERS },
    editingSlipId: null,
  };
}

/**
 * One-time safe migration of any pre-auth data into the ADMIN isolated namespace.
 * Never deletes or wipes existing keys.
 */
export function migrateLegacyDataIfNeeded(): void {
  try {
    if (localStorage.getItem(LEGACY_KEYS.MIGRATED_FLAG)) return;
    const adminMasterKey = masterKey('USR-ADMIN');
    const adminSlipsKey = slipsKey('USR-ADMIN');
    const adminDraftKey = draftKey('USR-ADMIN');

    const legacyMaster = localStorage.getItem(LEGACY_KEYS.MASTER);
    if (legacyMaster && !localStorage.getItem(adminMasterKey)) {
      localStorage.setItem(adminMasterKey, legacyMaster);
    }

    const legacySlips = localStorage.getItem(LEGACY_KEYS.SLIPS);
    if (legacySlips && !localStorage.getItem(adminSlipsKey)) {
      localStorage.setItem(adminSlipsKey, legacySlips);
    }

    const legacyDraft = localStorage.getItem(LEGACY_KEYS.DRAFT);
    if (legacyDraft && !localStorage.getItem(adminDraftKey)) {
      localStorage.setItem(adminDraftKey, legacyDraft);
    }

    localStorage.setItem(LEGACY_KEYS.MIGRATED_FLAG, '1');
  } catch {
    // Ignore storage errors
  }
}

export function loadMasterParts(userId: string): MasterPart[] {
  try {
    const raw = localStorage.getItem(masterKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMasterParts(userId: string, parts: MasterPart[]): boolean {
  try {
    localStorage.setItem(masterKey(userId), JSON.stringify(parts));
    return true;
  } catch {
    return false;
  }
}

export function loadPackingSlips(userId: string): PackingSlipRecord[] {
  try {
    const raw = localStorage.getItem(slipsKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePackingSlips(userId: string, slips: PackingSlipRecord[]): boolean {
  try {
    localStorage.setItem(slipsKey(userId), JSON.stringify(slips));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads all packing slips across all accounts (used strictly by Admin Verify / Admin Report Log).
 */
export function loadAllPackingSlips(accounts: UserAccount[]): PackingSlipRecord[] {
  const seen = new Set<string>();
  const all: PackingSlipRecord[] = [];
  for (const acc of accounts) {
    const list = loadPackingSlips(acc.id);
    for (const slip of list) {
      if (!seen.has(slip.id)) {
        seen.add(slip.id);
        all.push(slip);
      }
    }
  }
  return all.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function loadDraft(userId: string, defaultSupplierName = ''): DraftState {
  try {
    const raw = localStorage.getItem(draftKey(userId));
    if (!raw) return createEmptyDraft(defaultSupplierName);
    const parsed = JSON.parse(raw);
    return {
      header: {
        supplierName: parsed?.header?.supplierName || defaultSupplierName,
        slipNo: parsed?.header?.slipNo ?? '',
        vehicleNo: parsed?.header?.vehicleNo ?? '',
        tripNo: parsed?.header?.tripNo ?? '',
        date: parsed?.header?.date ?? todayIsoDate(),
        locked: Boolean(parsed?.header?.locked),
      },
      items: Array.isArray(parsed?.items) ? parsed.items : [],
      photoDataUrl: parsed?.photoDataUrl ?? null,
      counters: {
        ...DEFAULT_COUNTERS,
        ...(parsed?.counters || {}),
      },
      editingSlipId: parsed?.editingSlipId ?? null,
    };
  } catch {
    return createEmptyDraft(defaultSupplierName);
  }
}

export function saveDraft(userId: string, draft: DraftState): boolean {
  try {
    localStorage.setItem(draftKey(userId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/**
 * Updates or deletes a slip in whichever user bucket owns it (used when Admin edits/deletes).
 */
export function saveOrUpdateSlipAcrossAccounts(
  accounts: UserAccount[],
  targetOwnerId: string,
  slip: PackingSlipRecord
): boolean {
  for (const acc of accounts) {
    const existing = loadPackingSlips(acc.id);
    if (existing.some((s) => s.id === slip.id)) {
      const updated = existing.map((s) => (s.id === slip.id ? slip : s));
      return savePackingSlips(acc.id, updated);
    }
  }
  const current = loadPackingSlips(targetOwnerId);
  return savePackingSlips(targetOwnerId, [slip, ...current]);
}

export function deleteSlipAcrossAccounts(accounts: UserAccount[], slipId: string): void {
  for (const acc of accounts) {
    const existing = loadPackingSlips(acc.id);
    if (existing.some((s) => s.id === slipId)) {
      savePackingSlips(acc.id, existing.filter((s) => s.id !== slipId));
    }
  }
}
