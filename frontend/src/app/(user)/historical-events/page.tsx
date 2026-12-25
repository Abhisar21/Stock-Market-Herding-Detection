'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DateFilterBar, EmptyState, ErrorState, LoadingState } from '@/components/ui/ApiState';
import { api, EventRow, formatNum, formatPct, regimeBadgeVariant } from '@/lib/api';

export default function HistoricalEvents() {
  const [startDate, setStartDate] = useState('2000-01-04');
  const [endDate, setEndDate] = useState('2026-08-21');
  const [appliedRange, setAppliedRange] = useState({ start: '2000-01-04', end: '2026-08-21' });
  const [events, setEvents] = useState<EventRow[]>([]);
  const [threshold, setThreshold] = useState<number | null>(null);
  const [disclaimer, setDisclaimer] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.events(appliedRange.start, appliedRange.end, 95);
      setEvents(res.data);
      setThreshold(res.meta?.csad_threshold ?? null);
      setDisclaimer(res.meta?.disclaimer ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load high-dispersion events.');
    } finally {
      setLoading(false);
    }
  }, [appliedRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const maxCsadEvent =
    events.length > 0
      ? events.reduce((best, cur) => (cur.csad > best.csad ? cur : best), events[0])
      : null;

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

      {loading && <LoadingState message="Loading high-dispersion historical dates..." />}
      {error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && (
        <>
          <div className="glass-panel border border-hbdAmber/30 rounded-xl p-4 text-xs text-slate-300">
            <strong className="text-hbdAmber">Important Distinction:</strong>{' '}
            {disclaimer ||
              'These dates represent unusually high cross-sectional return dispersion (CSAD >= 95th percentile) and are NOT confirmed herding events.'}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <MetricCard
              title="High-Dispersion Dates"
              value={events.length.toLocaleString()}
              subtitle="CSAD >= 95th percentile"
            />
            <MetricCard
              title="CSAD Threshold (95th Pct)"
              value={formatNum(threshold, 5)}
              subtitle="Full-sample benchmark"
            />
            <MetricCard
              title="Peak CSAD in Range"
              value={maxCsadEvent ? formatNum(maxCsadEvent.csad, 5) : 'N/A'}
              subtitle={maxCsadEvent ? `Date: ${maxCsadEvent.date}` : undefined}
            />
          </div>

          {events.length === 0 ? (
            <EmptyState
              title="No high-dispersion dates in range"
              description="No trading dates exceeded the 95th percentile CSAD threshold in the selected period."
            />
          ) : (
            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6">
              <h3 className="text-sm font-medium mb-4 text-slate-300">
                Top 25 Highest-Dispersion Dates in Selected Range
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead>
                    <tr className="border-b border-hbdBorder text-slate-400">
                      <th className="pb-2">Date</th>
                      <th className="pb-2">CSAD</th>
                      <th className="pb-2">CSSD</th>
                      <th className="pb-2">Market Return (EW)</th>
                      <th className="pb-2">Stocks</th>
                      <th className="pb-2">K-Means Dispersion</th>
                      <th className="pb-2">Rolling Herding Flag</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...events]
                      .sort((a, b) => b.csad - a.csad)
                      .slice(0, 25)
                      .map((ev) => (
                        <tr key={ev.date} className="border-b border-hbdBorder/40 last:border-0">
                          <td className="py-2 font-mono">{ev.date}</td>
                          <td className="py-2 font-mono text-hbdCyan">{formatNum(ev.csad, 5)}</td>
                          <td className="py-2 font-mono">{formatNum(ev.cssd, 5)}</td>
                          <td
                            className={`py-2 font-mono ${
                              ev.market_return >= 0 ? 'text-hbdGreen' : 'text-hbdRed'
                            }`}
                          >
                            {formatPct(ev.market_return, 2)}
                          </td>
                          <td className="py-2 font-mono">{ev.n_stocks}</td>
                          <td className="py-2">
                            <StatusBadge
                              text={ev.kmeans_regime || 'N/A'}
                              variant={regimeBadgeVariant(ev.kmeans_regime)}
                            />
                          </td>
                          <td className="py-2">
                            <StatusBadge
                              text={
                                ev.rolling_herding_evidence === null
                                  ? 'N/A'
                                  : ev.rolling_herding_evidence
                                  ? 'Significant γ2'
                                  : 'No'
                              }
                              variant={ev.rolling_herding_evidence ? 'danger' : 'neutral'}
                            />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
