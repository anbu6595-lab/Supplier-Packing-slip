import {
  ContainerType,
  PackingSlipRecord,
  ToleranceRuleResult,
  VerificationCalculation,
  VerifiedItem,
  WeightStatus,
  WeightUnit,
} from '../types';

export const CONTAINER_META: Record<
  ContainerType,
  { prefix: string; labelEn: string; labelTa: string }
> = {
  Pallet: { prefix: 'PLT', labelEn: 'Pallet', labelTa: 'பேலட்' },
  Bin: { prefix: 'BIN', labelEn: 'Bin', labelTa: 'பின்' },
  'PP Box': { prefix: 'PPB', labelEn: 'PP Box', labelTa: 'PP பாக்ஸ்' },
  'Carton Box': { prefix: 'CTN', labelEn: 'Carton Box', labelTa: 'கார்ட்டன் பாக்ஸ்' },
};

export const CONTAINER_TYPES: ContainerType[] = [
  'Pallet',
  'Bin',
  'PP Box',
  'Carton Box',
];

export function formatContainerCode(type: ContainerType, seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq || 1));
  return `${CONTAINER_META[type].prefix}-${String(safeSeq).padStart(2, '0')}`;
}

/**
 * Automatic Tolerance Rule based on 1 Pc Weight (g):
 * - <= 20g: ±1.5% (min ±5g)
 * - 21–200g: ±1.0% (min ±10g)
 * - > 200g: ±0.5% (min ±20g)
 * If customTolerancePct (> 0) is provided, it overrides the percentage while keeping min 0g.
 */
export function getToleranceRule(
  unitWeightG: number,
  targetWeightG: number,
  customTolerancePct?: number
): ToleranceRuleResult {
  if (customTolerancePct !== undefined && customTolerancePct > 0) {
    const pct = round2(customTolerancePct);
    const tolG = round2(Math.max(0, targetWeightG) * (pct / 100));
    return {
      pct,
      minG: 0,
      toleranceG: tolG,
      ruleLabelEn: `Custom: ±${pct}%`,
      ruleLabelTa: `தனிப்பயன்: ±${pct}%`,
    };
  }

  let pct = 0.5;
  let minG = 20;
  let ruleLabelEn = '> 200g: ±0.5% (min ±20g)';
  let ruleLabelTa = '> 200g: ±0.5% (குறைந்தது ±20g)';

  if (unitWeightG <= 20) {
    pct = 1.5;
    minG = 5;
    ruleLabelEn = '≤ 20g: ±1.5% (min ±5g)';
    ruleLabelTa = '≤ 20g: ±1.5% (குறைந்தது ±5g)';
  } else if (unitWeightG <= 200) {
    pct = 1.0;
    minG = 10;
    ruleLabelEn = '21–200g: ±1.0% (min ±10g)';
    ruleLabelTa = '21–200g: ±1.0% (குறைந்தது ±10g)';
  }

  const pctValueG = Math.max(0, targetWeightG) * (pct / 100);
  const toleranceG = Math.max(pctValueG, minG);

  return {
    pct,
    minG,
    toleranceG: round2(toleranceG),
    ruleLabelEn,
    ruleLabelTa,
  };
}

export function calculateVerification(
  unitWeightG: number,
  supplierQty: number,
  actualWeightInput: number,
  unit: WeightUnit,
  customTolerancePct?: number
): VerificationCalculation {
  const stdWeightG = round2(unitWeightG * supplierQty);
  const actualWeightG = round2(unit === 'kg' ? actualWeightInput * 1000 : actualWeightInput);
  const rule = getToleranceRule(unitWeightG, stdWeightG, customTolerancePct);
  const minAllowedG = round2(Math.max(0, stdWeightG - rule.toleranceG));
  const maxAllowedG = round2(stdWeightG + rule.toleranceG);
  const diffG = round2(actualWeightG - stdWeightG);

  let status: WeightStatus = 'OK';
  let missingNos = 0;
  let extraNos = 0;

  if (actualWeightG < minAllowedG - 0.0001) {
    status = 'SHORTAGE';
    missingNos = unitWeightG > 0 ? round2((stdWeightG - actualWeightG) / unitWeightG) : 0;
  } else if (actualWeightG > maxAllowedG + 0.0001) {
    status = 'EXCESS';
    extraNos = unitWeightG > 0 ? round2((actualWeightG - stdWeightG) / unitWeightG) : 0;
  }

  return {
    stdWeightG,
    tolerancePct: rule.pct,
    toleranceMinG: rule.minG,
    toleranceG: rule.toleranceG,
    minAllowedG,
    maxAllowedG,
    actualWeightG,
    diffG,
    missingNos,
    extraNos,
    status,
    ruleLabelEn: rule.ruleLabelEn,
    ruleLabelTa: rule.ruleLabelTa,
  };
}

export function computeOverallStatus(items: VerifiedItem[]): WeightStatus {
  if (items.some((i) => i.status === 'SHORTAGE')) return 'SHORTAGE';
  if (items.some((i) => i.status === 'EXCESS')) return 'EXCESS';
  return 'OK';
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatWeightG(grams: number): string {
  return `${round2(grams).toLocaleString('en-IN', { maximumFractionDigits: 2 })} g`;
}

export function formatWeightKg(grams: number): string {
  return `${(grams / 1000).toLocaleString('en-IN', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })} kg`;
}

export function formatSmartWeight(grams: number): string {
  if (Math.abs(grams) >= 1000) {
    return `${formatWeightKg(grams)} (${round2(grams).toLocaleString('en-IN')} g)`;
  }
  return formatWeightG(grams);
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildBagQrText(item: VerifiedItem, header: {
  supplierName: string;
  slipNo: string;
  vehicleNo: string;
  tripNo: string;
  date: string;
}): string {
  return [
    'SWV-BAG',
    `DATE:${header.date}`,
    `SLIP:${header.slipNo || '-'}`,
    `SUP:${header.supplierName || '-'}`,
    `VEH:${header.vehicleNo || '-'}`,
    `TRIP:${header.tripNo || '-'}`,
    `CNT:${item.containerCode}`,
    `TYPE:${item.containerType}`,
    `PART:${item.partNo}`,
    `DESC:${item.description}`,
    `QTY:${item.supplierQty}`,
    `STD_G:${round2(item.stdWeightG)}`,
    `ACT_G:${round2(item.actualWeightG)}`,
    `TOL_G:${round2(item.toleranceG)}`,
    `DIFF_G:${round2(item.diffG)}`,
    `MISS:${round2(item.missingNos)}`,
    `STATUS:${item.status}`,
  ].join('|');
}

export function buildSlipQrText(slip: Omit<PackingSlipRecord, 'qrText'>): string {
  const containers = Array.from(new Set(slip.items.map((i) => i.containerCode))).join(',');
  const parts = slip.items
    .map((i) => `${i.containerCode}:${i.partNo}x${i.supplierQty}(${i.status})`)
    .join(';');
  return [
    'SWV-SLIP',
    `DATE:${slip.date}`,
    `SLIP:${slip.slipNo}`,
    `SUP:${slip.supplierName}`,
    `VEH:${slip.vehicleNo}`,
    `TRIP:${slip.tripNo || '-'}`,
    `ITEMS:${slip.items.length}`,
    `QTY:${slip.totalQty}`,
    `ACT_KG:${(slip.totalActualWeightG / 1000).toFixed(3)}`,
    `STD_KG:${(slip.totalStdWeightG / 1000).toFixed(3)}`,
    `CNT:${containers}`,
    `STATUS:${slip.overallStatus}`,
    `LIST:${parts}`,
  ].join('|');
}

export function parseQrText(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  const trimmed = raw.trim();
  if (!trimmed) return result;
  const segments = trimmed.split('|');
  for (const seg of segments) {
    const idx = seg.indexOf(':');
    if (idx > 0) {
      const k = seg.slice(0, idx).trim().toUpperCase();
      const v = seg.slice(idx + 1).trim();
      result[k] = v;
    }
  }
  return result;
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === '\t') && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
