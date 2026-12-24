import React from 'react';
import { Info } from 'lucide-react';

interface ToleranceNoteProps {
  compact?: boolean;
}

export const ToleranceNote: React.FC<ToleranceNoteProps> = ({ compact = false }) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 text-slate-900 shadow-sm">
      <div className="flex items-start gap-2.5">
        <Info className="w-5 h-5 text-[#10b981] shrink-0 mt-0.5" />
        <div className="space-y-1.5 min-w-0">
          <div className="text-sm font-extrabold text-slate-900">
            Automatic Tolerance Rule / தானியங்கி எடை சகிப்புத்தன்மை விதி
          </div>
          {!compact && (
            <p className="text-xs text-slate-600 leading-relaxed">
              Applied automatically from 1 Pc Weight (g) when custom Tolerance % is left blank.
              <br />
              தனிப்பயன் சகிப்புத்தன்மை % காலியாக இருந்தால் 1 பீஸ் எடையின் அடிப்படையில் தானாக கணக்கிடப்படும்.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <div className="font-mono font-bold text-slate-900 tabular-nums">≤ 20 g / pc</div>
              <div className="font-semibold text-emerald-700 tabular-nums">±1.5% (min ±5 g)</div>
              <div className="text-slate-500">குறைந்தது ±5 g</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <div className="font-mono font-bold text-slate-900 tabular-nums">21–200 g / pc</div>
              <div className="font-semibold text-emerald-700 tabular-nums">±1.0% (min ±10 g)</div>
              <div className="text-slate-500">குறைந்தது ±10 g</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <div className="font-mono font-bold text-slate-900 tabular-nums">&gt; 200 g / pc</div>
              <div className="font-semibold text-emerald-700 tabular-nums">±0.5% (min ±20 g)</div>
              <div className="text-slate-500">குறைந்தது ±20 g</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
