import React from 'react';

interface StatusBadgeProps {
  text: string;
  variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
}

export function StatusBadge({ text, variant }: StatusBadgeProps) {
  const variantStyles = {
    success: 'bg-hbdGreen/10 text-hbdGreen border-hbdGreen/20',
    warning: 'bg-hbdAmber/10 text-hbdAmber border-hbdAmber/20',
    danger: 'bg-hbdRed/10 text-hbdRed border-hbdRed/20',
    info: 'bg-hbdCyan/10 text-hbdCyan border-hbdCyan/20',
    neutral: 'bg-slate-800 text-slate-300 border-slate-700',
  };

  return (
    <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border inline-block ${variantStyles[variant]}`}>
      {text}
    </span>
  );
}
