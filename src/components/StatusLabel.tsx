import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { WeightStatus } from '../types';

interface StatusLabelProps {
  status: WeightStatus;
  compact?: boolean;
}

export const StatusLabel: React.FC<StatusLabelProps> = ({ status, compact = false }) => {
  if (status === 'OK') {
    return (
      <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className={compact ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
        <span>{compact ? 'OK' : 'WEIGHT OK / எடை சரி'}</span>
      </span>
    );
  }

  if (status === 'SHORTAGE') {
    return (
      <span className="inline-flex items-center gap-1.5 font-bold text-red-700 whitespace-nowrap">
        <XCircle className={compact ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
        <span>{compact ? 'SHORTAGE' : 'SHORTAGE / குறைவு'}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 font-bold text-amber-700 whitespace-nowrap">
      <AlertTriangle className={compact ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
      <span>{compact ? 'EXCESS' : 'EXCESS / அதிகம்'}</span>
    </span>
  );
};

export function statusSurfaceClasses(status: WeightStatus): string {
  if (status === 'OK') {
    return 'bg-emerald-50 border-emerald-300 text-emerald-950';
  }
  if (status === 'SHORTAGE') {
    return 'bg-red-50 border-red-300 text-red-950';
  }
  return 'bg-amber-50 border-amber-300 text-amber-950';
}
