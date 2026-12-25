'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DateFilterBar, EmptyState, ErrorState, LoadingState } from '@/components/ui/ApiState';
import {
  api,
  formatNum,
  HerdingData,
  RegimeRow,
  regimeBadgeVariant,
} from '@/lib/api';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';

export default function HerdingMonitor() {
  const [startDate, setStartDate] = useState('2018-01-01');
  const [endDate, setEndDate] = useState('2026-08-21');
  const [appliedRange, setAppliedRange] = useState({ start: '2018-01-01', end: '2026-08-21' });
  const [herding, setHerding] = useState<HerdingData | null>(null);
  const [regimes, setRegimes] = useState<RegimeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, rRes] = await Promise.all([
        api.herding(appliedRange.start, appliedRange.end),
        api.regimes(appliedRange.start, appliedRange.end, 'kmeans'),
      ]);
      setHerding(hRes.data);
      setRegimes(rRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load herding monitor data.');
    } finally {
      setLoading(false);
    }
  }, [appliedRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const regimeByDate = new Map(regimes.map((r) => [r.date, r.kmeans_regime || 'N/A']));
  const windows = herding?.rolling_windows || [];
  const sigCount = windows.filter((w) => w.herding_evidence).length;
  const negCount = windows.filter((w) => w.gamma2 < 0).length;
  const latest = windows[windows.length - 1];
  const fullReg = herding?.full_sample_regression;

  return (
    <div className="space-y-6">
      <DateFilterBar
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onApply={() => setAppliedRange({ start: startDate, end: endDate })}
        onReset={() => {
          setStartDate('2001-01-02');
          setEndDate('2026-08-21');
          setAppliedRange({ start: '2001-01-02', end: '2026-08-21' });
        }}
      />

      {loading && <LoadingState message="Loading rolling CSAD herding regressions..." />}
      {error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && herding && (
        <>
          <div className="glass-panel border border-hbdIndigo/30 rounded-xl p-4 text-xs text-slate-300 leading-relaxed">
            <strong className="text-white">Methodology Note:</strong> Statistical herding evidence requires{' '}
            <span className="font-mono text-hbdCyan">γ2 &lt; 0</span> AND{' '}
            <span className="font-mono text-hbdCyan">p-value &lt; 0.05</span> (252-day rolling Newey–West HAC).
            Unsupervised K-Means dispersion regimes (Low / Moderate / High Dispersion) measure return spread only and are shown separately for context.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="Full-Sample γ2 (HC3)"
              value={formatNum(fullReg?.coefficients.gamma2.estimate, 6)}
              subtitle={`p = ${formatNum(fullReg?.coefficients.gamma2.p_value, 4)}`}
              changeText={fullReg?.herding_evidence ? 'Significant Herding' : 'No Significant Herding'}
            />
            <MetricCard
              title="Windows in Range"
              value={windows.length.toLocaleString()}
              subtitle={`${negCount} with γ2 < 0`}
              changeText="252-day rolling Newey–West HAC"
            />
            <MetricCard
              title="Statistically Significant Windows"
              value={
                <span className={sigCount > 0 ? 'text-hbdRed' : 'text-hbdGreen'}>
                  {sigCount}
                </span>
              }
              subtitle="γ2 < 0 and p < 0.05"
              changeText={
                windows.length > 0
                  ? `${((sigCount / windows.length) * 100).toFixed(2)}% of selected windows`
                  : '0%'
              }
            />
            <MetricCard
              title="Latest Window Dispersion Regime"
              value={
                latest ? (
                  <StatusBadge
                    text={regimeByDate.get(latest.date) || 'N/A'}
                    variant={regimeBadgeVariant(regimeByDate.get(latest.date))}
                  />
                ) : (
                  'N/A'
                )
              }
              subtitle={latest ? `Window end: ${latest.date}` : undefined}
              changeText="K-Means dispersion state"
            />
          </div>

          {windows.length === 0 ? (
            <EmptyState
              title="No rolling herding windows in date range"
              description="Rolling 252-day regressions start on 2001-01-02. Try widening the date filter."
            />
          ) : (
            <>
              <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-80">
                <h3 className="text-sm font-medium mb-4 text-slate-300">
                  Rolling 252-Day γ2 Coefficient Over Time
                </h3>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={windows} margin={{ left: 0, right: 10 }}>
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
                    <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="4 4" />
                    <Line
                      type="monotone"
                      dataKey="gamma2"
                      name="γ2 (Rm²)"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6">
                <h3 className="text-sm font-medium mb-4 text-slate-300">
                  Recent Rolling Windows (Latest 15 in Selected Range)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead>
                      <tr className="border-b border-hbdBorder text-slate-400">
                        <th className="pb-2">Window End</th>
                        <th className="pb-2">Window Start</th>
                        <th className="pb-2">γ1</th>
                        <th className="pb-2">γ2</th>
                        <th className="pb-2">SE (HAC)</th>
                        <th className="pb-2">p-value</th>
                        <th className="pb-2">Herding Evidence</th>
                        <th className="pb-2">K-Means Dispersion</th>
                      </tr>
                    </thead>
                    <tbody>
                      {windows
                        .slice(-15)
                        .reverse()
                        .map((w) => {
                          const regLabel = regimeByDate.get(w.date) || 'N/A';
                          return (
                            <tr key={w.date} className="border-b border-hbdBorder/40 last:border-0">
                              <td className="py-2 font-mono">{w.date}</td>
                              <td className="py-2 font-mono text-slate-400">{w.window_start_date}</td>
                              <td className="py-2 font-mono">{formatNum(w.gamma1, 4)}</td>
                              <td
                                className={`py-2 font-mono ${
                                  w.gamma2 < 0 ? 'text-hbdAmber' : 'text-slate-200'
                                }`}
                              >
                                {formatNum(w.gamma2, 4)}
                              </td>
                              <td className="py-2 font-mono">{formatNum(w.gamma2_se, 4)}</td>
                              <td className="py-2 font-mono">{formatNum(w.gamma2_pvalue, 4)}</td>
                              <td className="py-2">
                                <StatusBadge
                                  text={w.herding_evidence ? 'Significant' : 'No'}
                                  variant={w.herding_evidence ? 'danger' : 'neutral'}
                                />
                              </td>
                              <td className="py-2">
                                <StatusBadge
                                  text={regLabel}
                                  variant={regimeBadgeVariant(regLabel)}
                                />
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
