import {
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { DraftState, VerifiedItem } from '../types.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const suppliers = pgTable(
  'suppliers',
  {
    id: serial('id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    supplierId: text('supplier_id').notNull(),
    username: text('username').notNull(),
    displayName: text('display_name').notNull(),
    role: text('role').notNull(), // 'admin' | 'supplier'
    pinHash: text('pin_hash').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('suppliers_owner_supplier_id_idx').on(table.ownerUid, table.supplierId),
    uniqueIndex('suppliers_owner_username_idx').on(table.ownerUid, table.username),
  ]
);

export const masterParts = pgTable(
  'master_parts',
  {
    id: serial('id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    supplierId: text('supplier_id').notNull(),
    supplierUsername: text('supplier_username').notNull(),
    partId: text('part_id').notNull(),
    partNo: text('part_no').notNull(),
    description: text('description').notNull(),
    unitWeightG: doublePrecision('unit_weight_g').notNull().default(0),
    palletQty: integer('pallet_qty').notNull().default(100),
    tolerancePct: doublePrecision('tolerance_pct'),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('master_parts_owner_supplier_part_idx').on(
      table.ownerUid,
      table.supplierId,
      table.partId
    ),
  ]
);

export const packingSlips = pgTable(
  'packing_slips',
  {
    id: serial('id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    supplierId: text('supplier_id').notNull(),
    supplierUsername: text('supplier_username').notNull(),
    slipId: text('slip_id').notNull(),
    slipNo: text('slip_no').notNull(),
    supplierName: text('supplier_name').notNull(),
    vehicleNo: text('vehicle_no').notNull(),
    tripNo: text('trip_no').notNull(),
    date: text('date').notNull(),
    totalQty: integer('total_qty').notNull().default(0),
    totalStdWeightG: doublePrecision('total_std_weight_g').notNull().default(0),
    totalActualWeightG: doublePrecision('total_actual_weight_g').notNull().default(0),
    overallStatus: text('overall_status').notNull(), // 'OK' | 'SHORTAGE' | 'EXCESS'
    photoDataUrl: text('photo_data_url'),
    itemsJson: jsonb('items_json').$type<VerifiedItem[]>().notNull(),
    qrText: text('qr_text').notNull(),
    editedCount: integer('edited_count').notNull().default(0),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('packing_slips_owner_slip_id_idx').on(table.ownerUid, table.slipId),
  ]
);

export const drafts = pgTable(
  'drafts',
  {
    id: serial('id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    supplierId: text('supplier_id').notNull(),
    draftJson: jsonb('draft_json').$type<DraftState>().notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('drafts_owner_supplier_idx').on(table.ownerUid, table.supplierId),
  ]
);
