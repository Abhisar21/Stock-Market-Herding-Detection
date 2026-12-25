import React from 'react';

interface ProgressBarProps {
  label: string;
  value: number;
  tier: 'High' | 'Moderate' | 'Low';
}

export function ProgressBar({ label, value, tier }: ProgressBarProps) {
  // Clamp value between 0 and 100 for safety
  const safeValue = Math.min(100, Math.max(0, value));

  const tierColor: Record<string, string> = {
    High: 'bg-hbdRed',
    Moderate: 'bg-hbdAmber',
    Low: 'bg-hbdGreen'
  };

  const tierText: Record<string, string> = {
    High: 'text-hbdRed',
    Moderate: 'text-hbdAmber',
    Low: 'text-hbdGreen'
  };

  return (
    <div className="flex items-center">
      <div className="w-28 text-xs text-slate-300 truncate flex items-center">
        <span className={`inline-block w-1.5 h-1.5 rounded-full mr-2 flex-shrink-0 ${tierColor[tier]}`} />
        {label}
      </div>
      <div className="flex-1 mx-3 h-2 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full ${tierColor[tier]}`}
          style={{ width: `${safeValue}%` }}
        />
      </div>
      <div className="w-8 text-right font-mono text-xs text-slate-200">
        {Math.round(safeValue)}%
      </div>
      <div className={`w-20 text-right text-xs font-semibold ${tierText[tier]}`}>
        {tier}
      </div>
    </div>
  );
}
