import crypto from 'node:crypto';
import { and, desc, eq, notInArray } from 'drizzle-orm';
import { db } from './index.ts';
import { drafts, masterParts, packingSlips, suppliers, users } from './schema.ts';
import type {
  DraftState,
  MasterPart,
  PackingSlipRecord,
  UserAccount,
  UserRole,
  WeightStatus,
} from '../types.ts';

function normalizeUsername(raw: string): string {
  return raw.trim().toUpperCase();
}

export function hashPinServer(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin.trim(), salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPinHashServer(pin: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hex] = parts;
    const actual = crypto.scryptSync(pin.trim(), salt, 32);
    const expected = Buffer.from(hex, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  }
  // Support deterministic offline client hash migration on first cloud sync
  const legacySalt = 'SWV_AUTH_SALT_2026_V1';
  const input = `${legacySalt}:${pin.trim()}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const legacyHash = `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
  return storedHash === legacyHash;
}

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const [row] = await db
      .insert(users)
      .values({ uid, email: email || '' })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: email || '' },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database operation failed. Please try again.', { cause: error });
  }
}

export async function ensureAdminSeeded(ownerUid: string): Promise<void> {
  try {
    const existing = await db
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(and(eq(suppliers.ownerUid, ownerUid), eq(suppliers.username, 'ADMIN')))
      .limit(1);

    if (existing.length > 0) return;

    const now = new Date().toISOString();
    await db
      .insert(suppliers)
      .values({
        ownerUid,
        supplierId: 'USR-ADMIN',
        username: 'ADMIN',
        displayName: 'Administrator',
        role: 'admin',
        pinHash: hashPinServer('9999'),
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
  } catch (error) {
    console.error('Failed to ensure default admin account:', error);
    throw new Error('Database operation failed. Please try again.', { cause: error });
  }
}

export interface SafeSupplierAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export async function listSuppliers(ownerUid: string): Promise<SafeSupplierAccount[]> {
  try {
    await ensureAdminSeeded(ownerUid);
    const rows = await db
      .select({
        supplierId: suppliers.supplierId,
        username: suppliers.username,
        displayName: suppliers.displayName,
        role: suppliers.role,
        createdAt: suppliers.createdAt,
        updatedAt: suppliers.updatedAt,
      })
      .from(suppliers)
      .where(eq(suppliers.ownerUid, ownerUid));

    return rows.map((r) => ({
      id: r.supplierId,
      username: r.username,
      displayName: r.displayName,
      role: (r.role === 'admin' ? 'admin' : 'supplier') as UserRole,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
  } catch (error) {
    console.error('Failed to list suppliers:', error);
    throw new Error('Database query failed. Please try again.', { cause: error });
  }
}

export async function verifySupplierLogin(
  ownerUid: string,
  usernameInput: string,
  pinInput: string
): Promise<SafeSupplierAccount | null> {
  try {
    await ensureAdminSeeded(ownerUid);
    const cleanUser = normalizeUsername(usernameInput);
    const [row] = await db
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.ownerUid, ownerUid), eq(suppliers.username, cleanUser)))
      .limit(1);

    if (!row) return null;
    if (!verifyPinHashServer(pinInput, row.pinHash)) return null;

    // Upgrade legacy offline hash to scrypt transparently
    if (!row.pinHash.startsWith('scrypt:')) {
      await db
        .update(suppliers)
        .set({ pinHash: hashPinServer(pinInput), updatedAt: new Date().toISOString() })
        .where(eq(suppliers.id, row.id));
    }

    return {
      id: row.supplierId,
      username: row.username,
      displayName: row.displayName,
      role: (row.role === 'admin' ? 'admin' : 'supplier') as UserRole,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  } catch (error) {
    console.error('Supplier login check failed:', error);
    throw new Error('Database query failed. Please try again.', { cause: error });
  }
}

export async function upsertSuppliersBulk(
  ownerUid: string,
  accounts: Array<UserAccount & { plainPin?: string }>
): Promise<SafeSupplierAccount[]> {
  try {
    await ensureAdminSeeded(ownerUid);
    const now = new Date().toISOString();
    const keepIds: string[] = [];

    for (const acc of accounts) {
      const cleanId = acc.id.trim();
      const cleanUsername = normalizeUsername(acc.username);
      if (!cleanId || !cleanUsername) continue;
      keepIds.push(cleanId);

      const [existing] = await db
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.ownerUid, ownerUid), eq(suppliers.supplierId, cleanId)))
        .limit(1);

      const nextHash = acc.plainPin
        ? hashPinServer(acc.plainPin)
        : acc.pinHash && acc.pinHash.length > 0
          ? acc.pinHash
          : existing?.pinHash || hashPinServer('0000');

      await db
        .insert(suppliers)
        .values({
          ownerUid,
          supplierId: cleanId,
          username: cleanUsername,
          displayName: acc.displayName.trim() || cleanUsername,
          role: acc.role === 'admin' ? 'admin' : 'supplier',
          pinHash: nextHash,
          createdAt: acc.createdAt || now,
          updatedAt: acc.updatedAt || now,
        })
        .onConflictDoUpdate({
          target: [suppliers.ownerUid, suppliers.supplierId],
          set: {
            username: cleanUsername,
            displayName: acc.displayName.trim() || cleanUsername,
            role: acc.role === 'admin' ? 'admin' : 'supplier',
            pinHash: nextHash,
            updatedAt: acc.updatedAt || now,
          },
        });
    }

    if (keepIds.length > 0) {
      // Remove suppliers deleted by Admin (never delete ADMIN)
      await db
        .delete(suppliers)
        .where(
          and(
            eq(suppliers.ownerUid, ownerUid),
            eq(suppliers.role, 'supplier'),
            notInArray(suppliers.supplierId, keepIds)
          )
        );
    }

    return listSuppliers(ownerUid);
  } catch (error) {
    console.error('Failed to sync suppliers:', error);
    throw new Error('Database update failed. Please try again.', { cause: error });
  }
}

export async function listMasterPartsForSupplier(
  ownerUid: string,
  supplierId: string
): Promise<MasterPart[]> {
  try {
    const rows = await db
      .select()
      .from(masterParts)
      .where(and(eq(masterParts.ownerUid, ownerUid), eq(masterParts.supplierId, supplierId)));

    return rows.map((r) => ({
      id: r.partId,
      partNo: r.partNo,
      description: r.description,
      unitWeightG: Number(r.unitWeightG),
      palletQty: r.palletQty,
      tolerancePct: r.tolerancePct !== null ? Number(r.tolerancePct) : undefined,
      updatedAt: r.updatedAt,
    }));
  } catch (error) {
    console.error('Failed to list master parts:', error);
    throw new Error('Database query failed. Please try again.', { cause: error });
  }
}

export async function replaceMasterPartsForSupplier(
  ownerUid: string,
  supplierId: string,
  supplierUsername: string,
  parts: MasterPart[]
): Promise<MasterPart[]> {
  try {
    const now = new Date().toISOString();
    const keepIds: string[] = [];

    for (const part of parts) {
      if (!part.id || !part.partNo) continue;
      keepIds.push(part.id);

      await db
        .insert(masterParts)
        .values({
          ownerUid,
          supplierId,
          supplierUsername: normalizeUsername(supplierUsername),
          partId: part.id,
          partNo: part.partNo.trim().toUpperCase(),
          description: part.description || '',
          unitWeightG: Number(part.unitWeightG) || 0,
          palletQty: Number(part.palletQty) || 1,
          tolerancePct:
            part.tolerancePct && Number(part.tolerancePct) > 0
              ? Number(part.tolerancePct)
              : null,
          updatedAt: part.updatedAt || now,
        })
        .onConflictDoUpdate({
          target: [masterParts.ownerUid, masterParts.supplierId, masterParts.partId],
          set: {
            supplierUsername: normalizeUsername(supplierUsername),
            partNo: part.partNo.trim().toUpperCase(),
            description: part.description || '',
            unitWeightG: Number(part.unitWeightG) || 0,
            palletQty: Number(part.palletQty) || 1,
            tolerancePct:
              part.tolerancePct && Number(part.tolerancePct) > 0
                ? Number(part.tolerancePct)
                : null,
            updatedAt: part.updatedAt || now,
          },
        });
    }

    if (keepIds.length === 0) {
      await db
        .delete(masterParts)
        .where(and(eq(masterParts.ownerUid, ownerUid), eq(masterParts.supplierId, supplierId)));
    } else {
      await db
        .delete(masterParts)
        .where(
          and(
            eq(masterParts.ownerUid, ownerUid),
            eq(masterParts.supplierId, supplierId),
            notInArray(masterParts.partId, keepIds)
          )
        );
    }

    return listMasterPartsForSupplier(ownerUid, supplierId);
  } catch (error) {
    console.error('Failed to save master parts:', error);
    throw new Error('Database update failed. Please try again.', { cause: error });
  }
}

function rowToPackingSlip(r: typeof packingSlips.$inferSelect): PackingSlipRecord {
  return {
    id: r.slipId,
    slipNo: r.slipNo,
    supplierName: r.supplierName,
    vehicleNo: r.vehicleNo,
    tripNo: r.tripNo,
    date: r.date,
    items: Array.isArray(r.itemsJson) ? r.itemsJson : [],
    totalQty: r.totalQty,
    totalStdWeightG: Number(r.totalStdWeightG),
    totalActualWeightG: Number(r.totalActualWeightG),
    overallStatus: r.overallStatus as WeightStatus,
    photoDataUrl: r.photoDataUrl ?? null,
    qrText: r.qrText,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    editedCount: r.editedCount,
  };
}

export async function listPackingSlips(
  ownerUid: string,
  supplierId?: string
): Promise<PackingSlipRecord[]> {
  try {
    const condition = supplierId
      ? and(eq(packingSlips.ownerUid, ownerUid), eq(packingSlips.supplierId, supplierId))
      : eq(packingSlips.ownerUid, ownerUid);

    const rows = await db
      .select()
      .from(packingSlips)
      .where(condition)
      .orderBy(desc(packingSlips.updatedAt));

    return rows.map(rowToPackingSlip);
  } catch (error) {
    console.error('Failed to list packing slips:', error);
    throw new Error('Database query failed. Please try again.', { cause: error });
  }
}

export async function upsertPackingSlip(
  ownerUid: string,
  supplierId: string,
  supplierUsername: string,
  slip: PackingSlipRecord
): Promise<PackingSlipRecord> {
  try {
    const now = new Date().toISOString();
    const [existing] = await db
      .select({ supplierId: packingSlips.supplierId, supplierUsername: packingSlips.supplierUsername })
      .from(packingSlips)
      .where(and(eq(packingSlips.ownerUid, ownerUid), eq(packingSlips.slipId, slip.id)))
      .limit(1);

    const ownerSupId = existing?.supplierId || supplierId;
    const ownerSupUsername = existing?.supplierUsername || normalizeUsername(supplierUsername);

    const [saved] = await db
      .insert(packingSlips)
      .values({
        ownerUid,
        supplierId: ownerSupId,
        supplierUsername: ownerSupUsername,
        slipId: slip.id,
        slipNo: slip.slipNo,
        supplierName: slip.supplierName,
        vehicleNo: slip.vehicleNo,
        tripNo: slip.tripNo,
        date: slip.date,
        totalQty: slip.totalQty,
        totalStdWeightG: slip.totalStdWeightG,
        totalActualWeightG: slip.totalActualWeightG,
        overallStatus: slip.overallStatus,
        photoDataUrl: slip.photoDataUrl,
        itemsJson: slip.items,
        qrText: slip.qrText,
        editedCount: slip.editedCount,
        createdAt: slip.createdAt || now,
        updatedAt: slip.updatedAt || now,
      })
      .onConflictDoUpdate({
        target: [packingSlips.ownerUid, packingSlips.slipId],
        set: {
          slipNo: slip.slipNo,
          supplierName: slip.supplierName,
          vehicleNo: slip.vehicleNo,
          tripNo: slip.tripNo,
          date: slip.date,
          totalQty: slip.totalQty,
          totalStdWeightG: slip.totalStdWeightG,
          totalActualWeightG: slip.totalActualWeightG,
          overallStatus: slip.overallStatus,
          photoDataUrl: slip.photoDataUrl,
          itemsJson: slip.items,
          qrText: slip.qrText,
          editedCount: slip.editedCount,
          updatedAt: slip.updatedAt || now,
        },
      })
      .returning();

    return rowToPackingSlip(saved);
  } catch (error) {
    console.error('Failed to save packing slip:', error);
    throw new Error('Database update failed. Please try again.', { cause: error });
  }
}

export async function deletePackingSlipById(ownerUid: string, slipId: string): Promise<void> {
  try {
    await db
      .delete(packingSlips)
      .where(and(eq(packingSlips.ownerUid, ownerUid), eq(packingSlips.slipId, slipId)));
  } catch (error) {
    console.error('Failed to delete packing slip:', error);
    throw new Error('Database delete failed. Please try again.', { cause: error });
  }
}

export async function getDraftForSupplier(
  ownerUid: string,
  supplierId: string
): Promise<DraftState | null> {
  try {
    const [row] = await db
      .select({ draftJson: drafts.draftJson })
      .from(drafts)
      .where(and(eq(drafts.ownerUid, ownerUid), eq(drafts.supplierId, supplierId)))
      .limit(1);

    return row ? row.draftJson : null;
  } catch (error) {
    console.error('Failed to load draft:', error);
    throw new Error('Database query failed. Please try again.', { cause: error });
  }
}

export async function saveDraftForSupplier(
  ownerUid: string,
  supplierId: string,
  draft: DraftState
): Promise<void> {
  try {
    const now = new Date().toISOString();
    await db
      .insert(drafts)
      .values({
        ownerUid,
        supplierId,
        draftJson: draft,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [drafts.ownerUid, drafts.supplierId],
        set: {
          draftJson: draft,
          updatedAt: now,
        },
      });
  } catch (error) {
    console.error('Failed to save draft:', error);
    throw new Error('Database update failed. Please try again.', { cause: error });
  }
}

export async function exportWorkspaceBackup(ownerUid: string) {
  try {
    const allSuppliers = await listSuppliers(ownerUid);
    const allMasterRows = await db
      .select()
      .from(masterParts)
      .where(eq(masterParts.ownerUid, ownerUid));
    const allSlips = await listPackingSlips(ownerUid);

    const masterBySupplier: Record<string, MasterPart[]> = {};
    for (const r of allMasterRows) {
      if (!masterBySupplier[r.supplierId]) masterBySupplier[r.supplierId] = [];
      masterBySupplier[r.supplierId].push({
        id: r.partId,
        partNo: r.partNo,
        description: r.description,
        unitWeightG: Number(r.unitWeightG),
        palletQty: r.palletQty,
        tolerancePct: r.tolerancePct !== null ? Number(r.tolerancePct) : undefined,
        updatedAt: r.updatedAt,
      });
    }

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      suppliers: allSuppliers,
      masterBySupplier,
      packingSlips: allSlips,
    };
  } catch (error) {
    console.error('Failed to export workspace backup:', error);
    throw new Error('Database query failed. Please try again.', { cause: error });
  }
}
