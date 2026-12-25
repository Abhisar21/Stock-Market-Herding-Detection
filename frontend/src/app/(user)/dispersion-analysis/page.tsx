'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DateFilterBar, EmptyState, ErrorState, LoadingState } from '@/components/ui/ApiState';
import { api, DispersionRow, formatNum, formatPct, regimeBadgeVariant } from '@/lib/api';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

export default function DispersionAnalysis() {
  const [startDate, setStartDate] = useState('2023-01-01');
  const [endDate, setEndDate] = useState('2026-08-21');
  const [appliedRange, setAppliedRange] = useState({ start: '2023-01-01', end: '2026-08-21' });
  const [rows, setRows] = useState<DispersionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.dispersion(appliedRange.start, appliedRange.end);
      setRows(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dispersion data.');
    } finally {
      setLoading(false);
    }
  }, [appliedRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const regimeCounts = rows.reduce<Record<string, number>>((acc, r) => {
    if (r.kmeans_regime) {
      acc[r.kmeans_regime] = (acc[r.kmeans_regime] || 0) + 1;
    }
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <DateFilterBar
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onApply={() => setAppliedRange({ start: startDate, end: endDate })}
        onReset={() => {
          setStartDate('2000-02-01');
          setEndDate('2026-08-21');
          setAppliedRange({ start: '2000-02-01', end: '2026-08-21' });
        }}
      />

      {loading && <LoadingState message="Loading CSAD, CSSD, and K-Means regime history..." />}
      {error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && rows.length === 0 && (
        <EmptyState
          title="No dispersion observations"
          description="No dates matched the selected date range."
        />
      )}

      {!loading && !error && rows.length > 0 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <MetricCard title="Total Observations" value={rows.length.toLocaleString()} />
            <MetricCard
              title="Low Dispersion Days"
              value={<span className="text-hbdGreen">{regimeCounts['Low Dispersion'] || 0}</span>}
              subtitle="K-Means primary model"
            />
            <MetricCard
              title="Moderate Dispersion Days"
              value={<span className="text-hbdAmber">{regimeCounts['Moderate Dispersion'] || 0}</span>}
              subtitle="K-Means primary model"
            />
            <MetricCard
              title="High Dispersion Days"
              value={<span className="text-hbdRed">{regimeCounts['High Dispersion'] || 0}</span>}
              subtitle="K-Means primary model"
            />
          </div>

          <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-80">
            <h3 className="text-sm font-medium mb-4 text-slate-300">
              Daily CSAD &amp; CSSD History
            </h3>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ left: 0, right: 10 }}>
                <CartesianGrid stroke="#1e293b" vertical={false} />
                <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e293b',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
                <Line type="monotone" dataKey="csad" name="CSAD" stroke="#38bdf8" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="cssd" name="CSSD" stroke="#5033e0" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6">
            <h3 className="text-sm font-medium mb-4 text-slate-300">
              Recent Dates with K-Means Dispersion Regimes (Latest 15)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead>
                  <tr className="border-b border-hbdBorder text-slate-400">
                    <th className="pb-2">Date</th>
                    <th className="pb-2">Stocks</th>
                    <th className="pb-2">Market Return</th>
                    <th className="pb-2">CSAD</th>
                    <th className="pb-2">CSSD</th>
                    <th className="pb-2">K-Means Regime</th>
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .slice(-15)
                    .reverse()
                    .map((r) => (
                      <tr key={r.date} className="border-b border-hbdBorder/40 last:border-0">
                        <td className="py-2 font-mono">{r.date}</td>
                        <td className="py-2 font-mono">{r.n_stocks}</td>
                        <td className="py-2 font-mono">{formatPct(r.market_return, 2)}</td>
                        <td className="py-2 font-mono">{formatNum(r.csad, 5)}</td>
                        <td className="py-2 font-mono">{formatNum(r.cssd, 5)}</td>
                        <td className="py-2">
                          <StatusBadge
                            text={r.kmeans_regime || 'Warmup'}
                            variant={regimeBadgeVariant(r.kmeans_regime)}
                          />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
