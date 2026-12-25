import React, { ReactNode } from 'react';
import { Info } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: ReactNode;
  subtitle?: string;
  changeText?: string;
  trend?: 'up' | 'down' | 'neutral';
  icon?: ReactNode;
  iconColor?: 'red' | 'amber' | 'green' | 'cyan' | 'indigo';
}

export function MetricCard({
  title,
  value,
  subtitle,
  changeText,
  trend,
  icon,
  iconColor = 'indigo'
}: MetricCardProps) {
  let trendColor = 'text-slate-400';
  if (trend === 'up') trendColor = 'text-hbdGreen';
  if (trend === 'down') trendColor = 'text-hbdRed';

  const ringMap: Record<string, string> = {
    red: 'bg-hbdRed/10 text-hbdRed',
    amber: 'bg-hbdAmber/10 text-hbdAmber',
    green: 'bg-hbdGreen/10 text-hbdGreen',
    cyan: 'bg-hbdCyan/10 text-hbdCyan',
    indigo: 'bg-hbdIndigo/10 text-hbdIndigo',
  };

  return (
    <div className="glass-panel rounded-xl p-5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs text-slate-400 font-medium">{title}</h3>
          <Info size={12} className="text-slate-500" />
        </div>
        {icon && (
          <div className={`w-9 h-9 rounded-full flex items-center justify-center ${ringMap[iconColor]}`}>
            {icon}
          </div>
        )}
      </div>
      <div className="text-2xl font-extrabold font-mono mt-1.5">
        {value}
      </div>
      {subtitle && <div className="text-xs text-slate-400 mt-1">{subtitle}</div>}
      {changeText && (
        <div className={`text-[11px] mt-2 ${trendColor}`}>
          {changeText}
        </div>
      )}
    </div>
  );
}
