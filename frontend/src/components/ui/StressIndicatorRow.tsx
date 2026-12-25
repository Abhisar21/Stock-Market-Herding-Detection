import React from 'react';

interface StressIndicatorRowProps {
  label: string;
  percentile: number; // 0-100
  variant: 'extreme' | 'high' | 'moderate';
}

export function StressIndicatorRow({ label, percentile, variant }: StressIndicatorRowProps) {
  const colorMap = {
    extreme: 'bg-hbdRed text-hbdRed',
    high: 'bg-hbdAmber text-hbdAmber',
    moderate: 'bg-hbdCyan text-hbdCyan',
  };
  const [barColor, textColor] = colorMap[variant].split(' ');
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-xs text-slate-400 w-40 truncate">{label}</span>
      <div className="flex-1 mx-3 h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, Math.max(0, percentile))}%` }} />
      </div>
      <span className={`w-10 text-right font-mono text-xs font-semibold ${textColor}`}>{percentile}%</span>
    </div>
  );
}
