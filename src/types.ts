export type WeightStatus = 'OK' | 'SHORTAGE' | 'EXCESS';

export type WeightUnit = 'kg' | 'g';

export type ContainerType = 'Pallet' | 'Bin' | 'PP Box' | 'Carton Box';

export type TabId = 'verify' | 'reports' | 'master' | 'admin';

export type UserRole = 'admin' | 'supplier';

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  /** Encoded PIN verifier for 4-digit PIN */
  pinHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  userId: string;
  username: string;
  displayName: string;
  role: UserRole;
  loggedInAt: string;
}

export interface MasterPart {
  id: string;
  partNo: string;
  description: string;
  /** Weight of 1 piece in grams. <= 0 means missing weight (blocked from weight check). */
  unitWeightG: number;
  /** Standard pieces per pallet. */
  palletQty: number;
  /** Optional custom tolerance percentage override (e.g. 1.5). If undefined/<=0, auto rule applies. */
  tolerancePct?: number;
  updatedAt: string;
}

export interface SlipHeader {
  supplierName: string;
  slipNo: string;
  vehicleNo: string;
  tripNo: string;
  date: string; // YYYY-MM-DD
  locked: boolean;
}

export interface VerifiedItem {
  id: string;
  containerType: ContainerType;
  containerSeq: number;
  /** Formatted ID e.g. PLT-01, BIN-02, PPB-01, CTN-03 */
  containerCode: string;
  partId: string;
  partNo: string;
  description: string;
  unitWeightG: number;
  supplierQty: number;
  actualWeightInput: number;
  actualWeightUnit: WeightUnit;
  actualWeightG: number;
  stdWeightG: number;
  tolerancePct: number; // e.g. 1.5, 1.0, 0.5
  toleranceMinG: number; // e.g. 5, 10, 20
  toleranceG: number;
  minAllowedG: number;
  maxAllowedG: number;
  diffG: number; // actualWeightG - stdWeightG
  /** Positive missing pcs when SHORTAGE, 0 otherwise */
  missingNos: number;
  /** Positive extra pcs when EXCESS, 0 otherwise */
  extraNos: number;
  status: WeightStatus;
  verifiedAt: string;
}

export interface PackingSlipRecord {
  id: string;
  slipNo: string;
  supplierName: string;
  vehicleNo: string;
  tripNo: string;
  date: string;
  items: VerifiedItem[];
  totalQty: number;
  totalStdWeightG: number;
  totalActualWeightG: number;
  overallStatus: WeightStatus;
  photoDataUrl: string | null;
  qrText: string;
  createdAt: string;
  updatedAt: string;
  editedCount: number;
}

export interface ContainerCounters {
  Pallet: number;
  Bin: number;
  'PP Box': number;
  'Carton Box': number;
}

export interface DraftState {
  header: SlipHeader;
  items: VerifiedItem[];
  photoDataUrl: string | null;
  counters: ContainerCounters;
  editingSlipId: string | null;
}

export interface ToleranceRuleResult {
  pct: number; // percentage e.g. 1.5
  minG: number; // minimum tolerance in grams
  toleranceG: number;
  ruleLabelEn: string;
  ruleLabelTa: string;
}

export interface VerificationCalculation {
  stdWeightG: number;
  tolerancePct: number;
  toleranceMinG: number;
  toleranceG: number;
  minAllowedG: number;
  maxAllowedG: number;
  actualWeightG: number;
  diffG: number;
  missingNos: number;
  extraNos: number;
  status: WeightStatus;
  ruleLabelEn: string;
  ruleLabelTa: string;
}
