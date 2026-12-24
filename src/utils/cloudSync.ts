import { auth, authFetch } from '../lib/firebase';
import type {
  DraftState,
  MasterPart,
  PackingSlipRecord,
  UserAccount,
  UserRole,
} from '../types';

export interface CloudSupplierRecord {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export function isCloudReady(): boolean {
  return Boolean(auth.currentUser);
}

export async function fetchCloudSuppliers(): Promise<CloudSupplierRecord[] | null> {
  if (!isCloudReady()) return null;
  try {
    const res = await authFetch('/api/suppliers');
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.suppliers) ? data.suppliers : null;
  } catch {
    return null;
  }
}

export async function verifyCloudSupplierPin(
  username: string,
  pin: string
): Promise<CloudSupplierRecord | null | 'offline'> {
  if (!isCloudReady()) return 'offline';
  try {
    const res = await authFetch('/api/suppliers/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ username, pin }),
    });
    if (res.status === 401) return null;
    if (!res.ok) return 'offline';
    const data = await res.json();
    return data.supplier ?? null;
  } catch {
    return 'offline';
  }
}

export async function syncCloudSuppliers(accounts: UserAccount[]): Promise<boolean> {
  if (!isCloudReady()) return false;
  try {
    const res = await authFetch('/api/suppliers', {
      method: 'PUT',
      body: JSON.stringify({ accounts }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchCloudMasterParts(supplierId: string): Promise<MasterPart[] | null> {
  if (!isCloudReady()) return null;
  try {
    const res = await authFetch(
      `/api/master-parts?supplierId=${encodeURIComponent(supplierId)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.parts) ? data.parts : null;
  } catch {
    return null;
  }
}

export async function syncCloudMasterParts(
  supplierId: string,
  supplierUsername: string,
  parts: MasterPart[]
): Promise<boolean> {
  if (!isCloudReady()) return false;
  try {
    const res = await authFetch('/api/master-parts', {
      method: 'PUT',
      body: JSON.stringify({ supplierId, supplierUsername, parts }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchCloudPackingSlips(
  supplierId?: string
): Promise<PackingSlipRecord[] | null> {
  if (!isCloudReady()) return null;
  try {
    const qs = supplierId ? `?supplierId=${encodeURIComponent(supplierId)}` : '';
    const res = await authFetch(`/api/packing-slips${qs}`);
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.slips) ? data.slips : null;
  } catch {
    return null;
  }
}

export async function syncCloudPackingSlip(
  supplierId: string,
  supplierUsername: string,
  slip: PackingSlipRecord
): Promise<boolean> {
  if (!isCloudReady()) return false;
  try {
    const res = await authFetch(`/api/packing-slips/${encodeURIComponent(slip.id)}`, {
      method: 'PUT',
      body: JSON.stringify({ supplierId, supplierUsername, slip }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteCloudPackingSlip(slipId: string): Promise<boolean> {
  if (!isCloudReady()) return false;
  try {
    const res = await authFetch(`/api/packing-slips/${encodeURIComponent(slipId)}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchCloudDraft(supplierId: string): Promise<DraftState | null> {
  if (!isCloudReady()) return null;
  try {
    const res = await authFetch(`/api/draft?supplierId=${encodeURIComponent(supplierId)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.draft ?? null;
  } catch {
    return null;
  }
}

export async function syncCloudDraft(supplierId: string, draft: DraftState): Promise<boolean> {
  if (!isCloudReady()) return false;
  try {
    const res = await authFetch('/api/draft', {
      method: 'PUT',
      body: JSON.stringify({ supplierId, draft }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
