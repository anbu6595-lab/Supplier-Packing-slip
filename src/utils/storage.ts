import { ContainerCounters, DraftState, MasterPart, PackingSlipRecord } from '../types';
import { todayIsoDate } from './weight';

const KEYS = {
  MASTER: 'swv_master_parts_v1',
  SLIPS: 'swv_packing_slips_v1',
  DRAFT: 'swv_draft_slip_v1',
};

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

export function loadMasterParts(): MasterPart[] {
  try {
    const raw = localStorage.getItem(KEYS.MASTER);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMasterParts(parts: MasterPart[]): boolean {
  try {
    localStorage.setItem(KEYS.MASTER, JSON.stringify(parts));
    return true;
  } catch {
    return false;
  }
}

export function loadPackingSlips(): PackingSlipRecord[] {
  try {
    const raw = localStorage.getItem(KEYS.SLIPS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePackingSlips(slips: PackingSlipRecord[]): boolean {
  try {
    localStorage.setItem(KEYS.SLIPS, JSON.stringify(slips));
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(): DraftState {
  try {
    const raw = localStorage.getItem(KEYS.DRAFT);
    if (!raw) return createEmptyDraft();
    const parsed = JSON.parse(raw);
    return {
      header: {
        supplierName: parsed?.header?.supplierName ?? '',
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
    return createEmptyDraft();
  }
}

export function saveDraft(draft: DraftState): boolean {
  try {
    localStorage.setItem(KEYS.DRAFT, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}
