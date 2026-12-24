import * as XLSX from 'xlsx';
import { MasterPart } from '../types';
import { generateId, getToleranceRule, round2 } from './weight';

export interface ParsedExcelResult {
  parts: MasterPart[];
  added: number;
  updated: number;
}

function normalizeHeader(h: string): string {
  return String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9%]/g, '');
}

function parsePositiveNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const cleaned = String(value).replace(/[%g,\s]/gi, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) && n > 0 ? round2(n) : undefined;
}

function parsePositiveInt(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const cleaned = String(value).replace(/[,\s]/g, '');
  const n = parseInt(cleaned, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * Parses an Excel (.xlsx / .xls) or CSV File into merged MasterPart rows.
 */
export async function importMasterExcelFile(
  file: File,
  existingParts: MasterPart[]
): Promise<ParsedExcelResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('No sheet found in file');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  if (!rows || rows.length === 0) {
    throw new Error('Spreadsheet is empty');
  }

  // Detect whether row 0 is a header row
  const headerRow = (rows[0] || []).map((c) => normalizeHeader(String(c)));
  const looksLikeHeader = headerRow.some(
    (h) =>
      h.includes('part') ||
      h.includes('desc') ||
      h.includes('name') ||
      h.includes('weight') ||
      h.includes('tol')
  );

  let partNoIdx = 0;
  let descIdx = 1;
  let weightIdx = 2;
  let tolIdx = -1;
  let palletQtyIdx = -1;
  let startRow = 0;

  if (looksLikeHeader) {
    startRow = 1;
    const findIdx = (pred: (h: string) => boolean) => headerRow.findIndex(pred);

    const pIdx = findIdx((h) => h === 'partno' || h === 'partnumber' || (h.includes('part') && h.includes('no')));
    if (pIdx >= 0) partNoIdx = pIdx;

    const dIdx = findIdx((h) => h.includes('partname') || h.includes('desc') || h.includes('name'));
    if (dIdx >= 0) descIdx = dIdx;

    const wIdx = findIdx((h) => h.includes('unitweight') || h.includes('1pcweight') || h.includes('stdweight') || h.includes('standardweight') || (h.includes('weight') && !h.includes('pallet')));
    if (wIdx >= 0) weightIdx = wIdx;

    const tIdx = findIdx((h) => h.includes('tol') || h.includes('%'));
    if (tIdx >= 0) tolIdx = tIdx;

    const qIdx = findIdx((h) => h.includes('palletqty') || h.includes('qty') || h.includes('nos'));
    if (qIdx >= 0) palletQtyIdx = qIdx;
  } else {
    // Positional fallback: Part No, Part Name, Unit Weight (g), Tolerance %, Pallet Qty
    tolIdx = 3;
    palletQtyIdx = 4;
  }

  const map = new Map<string, MasterPart>();
  for (const p of existingParts) {
    map.set(p.partNo.toUpperCase(), p);
  }

  let added = 0;
  let updated = 0;
  const now = new Date().toISOString();

  for (let i = startRow; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const rawPartNo = String(row[partNoIdx] ?? '').trim();
    if (!rawPartNo) continue;
    const cleanPartNo = rawPartNo.toUpperCase();

    const desc = String(row[descIdx] ?? '').trim();
    const weight = weightIdx >= 0 ? parsePositiveNumber(row[weightIdx]) : undefined;
    const customTol = tolIdx >= 0 ? parsePositiveNumber(row[tolIdx]) : undefined;
    const palletQty = palletQtyIdx >= 0 ? parsePositiveInt(row[palletQtyIdx]) : undefined;

    const existing = map.get(cleanPartNo);
    if (existing) {
      map.set(cleanPartNo, {
        ...existing,
        description: desc || existing.description,
        unitWeightG: weight !== undefined ? weight : existing.unitWeightG,
        palletQty: palletQty !== undefined ? palletQty : existing.palletQty,
        tolerancePct: customTol !== undefined ? customTol : existing.tolerancePct,
        updatedAt: now,
      });
      updated++;
    } else {
      map.set(cleanPartNo, {
        id: generateId('PRT'),
        partNo: cleanPartNo,
        description: desc || cleanPartNo,
        unitWeightG: weight ?? 0,
        palletQty: palletQty ?? 100,
        tolerancePct: customTol,
        updatedAt: now,
      });
      added++;
    }
  }

  return {
    parts: Array.from(map.values()),
    added,
    updated,
  };
}

/**
 * Exports the current MasterPart list as a formatted .xlsx file.
 */
export function exportMasterPartsExcel(parts: MasterPart[]): void {
  const sheetRows = parts.map((p) => {
    const stdPalletG = round2(p.unitWeightG * p.palletQty);
    const hasWeight = p.unitWeightG > 0;
    const rule = hasWeight ? getToleranceRule(p.unitWeightG, stdPalletG, p.tolerancePct) : null;

    return {
      'Part No': p.partNo,
      'Part Name': p.description,
      'Unit Weight (g)': p.unitWeightG > 0 ? p.unitWeightG : 0,
      'Tolerance %': p.tolerancePct && p.tolerancePct > 0 ? p.tolerancePct : rule ? rule.pct : '',
      'Pallet Qty (Nos)': p.palletQty,
      'Std Pallet Weight (g)': hasWeight ? stdPalletG : 0,
      'Std Pallet Weight (kg)': hasWeight ? Number((stdPalletG / 1000).toFixed(3)) : 0,
      'Tolerance Mode': p.tolerancePct && p.tolerancePct > 0 ? 'Custom' : 'Auto Rule',
      'Pallet Tolerance (±g)': rule ? rule.toleranceG : 0,
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(sheetRows);
  worksheet['!cols'] = [
    { wch: 16 },
    { wch: 30 },
    { wch: 16 },
    { wch: 13 },
    { wch: 16 },
    { wch: 20 },
    { wch: 20 },
    { wch: 13 },
    { wch: 20 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Part Master');

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `master_parts_list_${stamp}.xlsx`);
}

/**
 * Downloads a clean sample Excel template showing the exact columns expected.
 */
export function downloadMasterSampleTemplate(): void {
  const sampleRows = [
    {
      'Part No': 'BRK-1042',
      'Part Name': 'Front Brake Bracket',
      'Unit Weight (g)': 45.5,
      'Tolerance %': '',
      'Pallet Qty (Nos)': 100,
    },
    {
      'Part No': 'BOL-2050',
      'Part Name': 'Hex Flange Bolt M8',
      'Unit Weight (g)': 18.2,
      'Tolerance %': 1.5,
      'Pallet Qty (Nos)': 500,
    },
    {
      'Part No': 'HSG-3100',
      'Part Name': 'Gear Housing Cover',
      'Unit Weight (g)': 285.0,
      'Tolerance %': '',
      'Pallet Qty (Nos)': 40,
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  worksheet['!cols'] = [
    { wch: 16 },
    { wch: 28 },
    { wch: 18 },
    { wch: 14 },
    { wch: 18 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Sample Template');
  XLSX.writeFile(workbook, 'part_master_sample_template.xlsx');
}
