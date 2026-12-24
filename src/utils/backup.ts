import * as XLSX from 'xlsx';
import { MasterPart, PackingSlipRecord, UserAccount } from '../types';

export interface FullBackupPayload {
  app: 'Supplier Weight Verification';
  version: 2;
  exportedAt: string;
  supplierScope?: string;
  accounts?: UserAccount[];
  masterParts: MasterPart[];
  packingSlips: PackingSlipRecord[];
}

export function exportFullBackupJson(payload: Omit<FullBackupPayload, 'app' | 'version' | 'exportedAt'>): void {
  const full: FullBackupPayload = {
    app: 'Supplier Weight Verification',
    version: 2,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
  const blob = new Blob([JSON.stringify(full, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const scope = (payload.supplierScope || 'workspace').replace(/[^a-zA-Z0-9_-]/g, '_');
  const a = document.createElement('a');
  a.href = url;
  a.download = `WeightVerify_Backup_${scope}_${stamp}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportFullBackupExcel(
  masterParts: MasterPart[],
  packingSlips: PackingSlipRecord[],
  accounts?: UserAccount[],
  scopeName = 'workspace'
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Master Parts
  const masterRows = masterParts.map((p, idx) => ({
    'S.No': idx + 1,
    'Part No': p.partNo,
    'Part Name / Description': p.description,
    '1 Pc Weight (g)': p.unitWeightG,
    'Tolerance %': p.tolerancePct ?? '',
    'Pallet Qty': p.palletQty,
    'Std Pallet Weight (g)': Math.round(p.unitWeightG * p.palletQty * 100) / 100,
    'Updated At': p.updatedAt,
  }));
  const wsMaster = XLSX.utils.json_to_sheet(
    masterRows.length > 0 ? masterRows : [{ Note: 'No master parts' }]
  );
  wsMaster['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 32 },
    { wch: 16 },
    { wch: 14 },
    { wch: 12 },
    { wch: 22 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMaster, 'Master Parts');

  // Sheet 2: Packing Slips Summary
  const slipRows = packingSlips.map((s, idx) => ({
    'S.No': idx + 1,
    'Slip No': s.slipNo,
    'Supplier Name': s.supplierName,
    'Vehicle No': s.vehicleNo,
    'Trip No': s.tripNo,
    Date: s.date,
    'Total Parts': s.items.length,
    'Total Qty': s.totalQty,
    'Std Weight (kg)': Math.round((s.totalStdWeightG / 1000) * 1000) / 1000,
    'Actual Weight (kg)': Math.round((s.totalActualWeightG / 1000) * 1000) / 1000,
    Status: s.overallStatus,
    'Updated At': s.updatedAt,
  }));
  const wsSlips = XLSX.utils.json_to_sheet(
    slipRows.length > 0 ? slipRows : [{ Note: 'No packing slips' }]
  );
  wsSlips['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 24 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 12 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSlips, 'Packing Slips');

  // Sheet 3: Slip Line Items
  const lineRows: Record<string, string | number>[] = [];
  packingSlips.forEach((s) => {
    s.items.forEach((item, idx) => {
      lineRows.push({
        'Slip No': s.slipNo,
        Date: s.date,
        Supplier: s.supplierName,
        'S.No': idx + 1,
        Container: item.containerCode,
        'Part No': item.partNo,
        Description: item.description,
        Qty: item.supplierQty,
        'Std Wt (g)': item.stdWeightG,
        'Actual Wt (g)': item.actualWeightG,
        Status: item.status,
      });
    });
  });
  const wsLines = XLSX.utils.json_to_sheet(
    lineRows.length > 0 ? lineRows : [{ Note: 'No verified line items' }]
  );
  XLSX.utils.book_append_sheet(wb, wsLines, 'Verified Items');

  // Sheet 4: Supplier Accounts (optional, Admin only, no PIN hashes exported to Excel)
  if (accounts && accounts.length > 0) {
    const accRows = accounts.map((a, idx) => ({
      'S.No': idx + 1,
      Username: a.username,
      'Display Name': a.displayName,
      Role: a.role,
      'Created At': a.createdAt,
    }));
    const wsAcc = XLSX.utils.json_to_sheet(accRows);
    XLSX.utils.book_append_sheet(wb, wsAcc, 'Suppliers');
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const cleanScope = scopeName.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `WeightVerify_Backup_${cleanScope}_${stamp}.xlsx`);
}

export async function parseBackupJsonFile(file: File): Promise<FullBackupPayload> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Invalid JSON backup file / தவறான காப்புப்பிரதி கோப்பு');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file format is invalid');
  }

  const obj = parsed as Partial<FullBackupPayload>;
  const masterParts = Array.isArray(obj.masterParts) ? obj.masterParts : [];
  const packingSlips = Array.isArray(obj.packingSlips) ? obj.packingSlips : [];
  const accounts = Array.isArray(obj.accounts) ? obj.accounts : undefined;

  if (masterParts.length === 0 && packingSlips.length === 0 && (!accounts || accounts.length === 0)) {
    throw new Error('Backup file contains no records / காப்புப்பிரதியில் தரவு இல்லை');
  }

  return {
    app: 'Supplier Weight Verification',
    version: 2,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    supplierScope: typeof obj.supplierScope === 'string' ? obj.supplierScope : undefined,
    accounts,
    masterParts,
    packingSlips,
  };
}
