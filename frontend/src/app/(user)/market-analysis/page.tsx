'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { DateFilterBar, EmptyState, ErrorState, LoadingState } from '@/components/ui/ApiState';
import { api, formatNum, formatPct, MarketRow } from '@/lib/api';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

export default function MarketAnalysis() {
  const [startDate, setStartDate] = useState('2024-01-01');
  const [endDate, setEndDate] = useState('2026-08-21');
  const [appliedRange, setAppliedRange] = useState({ start: '2024-01-01', end: '2026-08-21' });
  const [rows, setRows] = useState<MarketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.market(appliedRange.start, appliedRange.end);
      setRows(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load market analysis data.');
    } finally {
      setLoading(false);
    }
  }, [appliedRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const meanReturn =
    rows.length > 0 ? rows.reduce((acc, r) => acc + r.market_return, 0) / rows.length : null;
  const maxAbsReturn =
    rows.length > 0 ? Math.max(...rows.map((r) => Math.abs(r.market_return))) : null;
  const meanCsad = rows.length > 0 ? rows.reduce((acc, r) => acc + r.csad, 0) / rows.length : null;
  const meanCssd = rows.length > 0 ? rows.reduce((acc, r) => acc + r.cssd, 0) / rows.length : null;

  return (
    <div className="space-y-6">
      <DateFilterBar
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onApply={() => setAppliedRange({ start: startDate, end: endDate })}
        onReset={() => {
          setStartDate('2000-01-04');
          setEndDate('2026-08-21');
          setAppliedRange({ start: '2000-01-04', end: '2026-08-21' });
        }}
      />

      {loading && <LoadingState message="Loading daily equal-weighted market metrics..." />}
      {error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && rows.length === 0 && (
        <EmptyState
          title="No market data found"
          description="No trading dates matched the selected date range."
        />
      )}

      {!loading && !error && rows.length > 0 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <MetricCard
              title="Trading Days"
              value={rows.length.toLocaleString()}
              subtitle={`${rows[0].date} → ${rows[rows.length - 1].date}`}
            />
            <MetricCard
              title="Mean Daily Return (EW)"
              value={formatPct(meanReturn, 3)}
              subtitle="Equal-weighted proxy"
            />
            <MetricCard
              title="Max |Daily Return|"
              value={formatPct(maxAbsReturn, 2)}
              subtitle="Peak absolute move in range"
            />
            <MetricCard
              title="Mean CSAD / CSSD"
              value={`${formatNum(meanCsad, 4)} / ${formatNum(meanCssd, 4)}`}
              subtitle="Average daily dispersion"
            />
          </div>

          <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-80">
            <h3 className="text-sm font-medium mb-4 text-slate-300">
              Equal-Weighted Daily Market Return
            </h3>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ left: 0, right: 10 }}>
                <CartesianGrid stroke="#1e293b" vertical={false} />
                <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis
                  stroke="#64748b"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `${(v * 100).toFixed(1)}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e293b',
                    borderRadius: '8px',
                  }}
                  formatter={(v) => [formatPct(Number(v), 3), 'Market Return']}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                <Line
                  type="monotone"
                  dataKey="market_return"
                  name="Market Return (EW)"
                  stroke="#38bdf8"
                  strokeWidth={1.8}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}
