'use client';

import React from 'react';
import { AlertTriangle, Calendar, DatabaseZap, Loader2, RefreshCw } from 'lucide-react';

export function LoadingState({ message = 'Loading market data...' }: { message?: string }) {
  return (
    <div className="glass-panel rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-slate-300">
      <Loader2 size={28} className="animate-spin text-hbdIndigo" />
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-hbdRed/10 border border-hbdRed/30 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertTriangle size={20} className="text-hbdRed flex-shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-white">Backend Connection Error</h3>
          <p className="text-xs text-slate-300 mt-1">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="bg-hbdCard border border-hbdBorder hover:bg-slate-800 text-slate-200 px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 self-start sm:self-center transition-colors cursor-pointer"
        >
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title = 'No matching observations',
  description = 'No records were returned for the selected filters.',
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="glass-panel rounded-xl p-10 flex flex-col items-center justify-center text-center gap-2">
      <DatabaseZap size={24} className="text-slate-500" />
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      <p className="text-xs text-slate-400 max-w-md">{description}</p>
    </div>
  );
}

export function UnavailableNotice({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="glass-panel border border-hbdAmber/30 bg-hbdAmber/5 rounded-xl p-6 space-y-2">
      <div className="flex items-center gap-2 text-hbdAmber text-sm font-semibold">
        <AlertTriangle size={18} />
        <span>{title}</span>
      </div>
      <p className="text-sm text-slate-300 leading-relaxed">{description}</p>
    </div>
  );
}

interface DateFilterBarProps {
  startDate: string;
  endDate: string;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onApply: () => void;
  onReset?: () => void;
  extraControls?: React.ReactNode;
}

export function DateFilterBar({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  onApply,
  onReset,
  extraControls,
}: DateFilterBarProps) {
  return (
    <div className="bg-hbdCard border border-hbdBorder rounded-xl p-4 flex flex-wrap items-end gap-4">
      <div className="flex flex-col gap-1">
        <label className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
          <Calendar size={12} /> Start Date
        </label>
        <input
          type="date"
          value={startDate}
          onChange={(e) => onStartDateChange(e.target.value)}
          className="bg-hbdDark border border-hbdBorder rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-hbdIndigo"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
          <Calendar size={12} /> End Date
        </label>
        <input
          type="date"
          value={endDate}
          onChange={(e) => onEndDateChange(e.target.value)}
          className="bg-hbdDark border border-hbdBorder rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-hbdIndigo"
        />
      </div>
      {extraControls}
      <div className="flex items-center gap-2 ml-auto">
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="border border-hbdBorder hover:bg-slate-800 text-slate-300 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer"
          >
            Reset
          </button>
        )}
        <button
          type="button"
          onClick={onApply}
          className="bg-hbdIndigo hover:bg-indigo-500 text-white px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
        >
          Apply Filters
        </button>
      </div>
    </div>
  );
}
