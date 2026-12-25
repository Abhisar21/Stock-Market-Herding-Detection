'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ErrorState, LoadingState } from '@/components/ui/ApiState';
import {
  api,
  DashboardData,
  formatNum,
  formatPct,
  HealthData,
  regimeBadgeVariant,
} from '@/lib/api';
import { Activity, BarChart3, Layers, ShieldAlert, TrendingUp } from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from 'recharts';

export default function Dashboard() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, healthRes] = await Promise.all([api.dashboard(), api.health()]);
      setDashboard(dashRes.data);
      setHealth(healthRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) return <LoadingState message="Loading latest market & regime metrics..." />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;
  if (!dashboard) return null;

  const {
    latest_date,
    latest_market_metrics: mkt,
    latest_dispersion_regime: reg,
    latest_rolling_herding: herd,
    summary_statistics: stats,
    recent_30d,
  } = dashboard;

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <MetricCard
          title="Latest Market Return (EW)"
          value={
            <span className={mkt.market_return >= 0 ? 'text-hbdGreen' : 'text-hbdRed'}>
              {formatPct(mkt.market_return, 2)}
            </span>
          }
          iconColor={mkt.market_return >= 0 ? 'green' : 'red'}
          icon={<TrendingUp size={18} />}
          subtitle={`Date: ${latest_date}`}
          changeText={`${mkt.n_stocks} active stocks`}
        />
        <MetricCard
          title="Latest CSAD"
          value={<span className="text-hbdCyan">{formatNum(mkt.csad, 5)}</span>}
          iconColor="cyan"
          icon={<Activity size={18} />}
          subtitle={`Sample Mean: ${formatNum(stats.mean_csad, 5)}`}
          changeText="Cross-Sectional Abs Deviation"
        />
        <MetricCard
          title="Latest CSSD"
          value={<span className="text-hbdIndigo">{formatNum(mkt.cssd, 5)}</span>}
          iconColor="indigo"
          icon={<BarChart3 size={18} />}
          subtitle={`Sample Mean: ${formatNum(stats.mean_cssd, 5)}`}
          changeText="Cross-Sectional Std Dev"
        />
        <MetricCard
          title="K-Means Dispersion Regime"
          value={
            <StatusBadge
              text={reg.kmeans_regime}
              variant={regimeBadgeVariant(reg.kmeans_regime)}
            />
          }
          iconColor="amber"
          icon={<Layers size={18} />}
          subtitle={`GMM Comparison: ${reg.gmm_regime}`}
          changeText="Dispersion state (not herding)"
        />
        <MetricCard
          title="Rolling 252d Herding Test"
          value={
            <StatusBadge
              text={herd.herding_evidence ? 'Evidence Detected' : 'No Evidence'}
              variant={herd.herding_evidence ? 'danger' : 'success'}
            />
          }
          iconColor={herd.herding_evidence ? 'red' : 'green'}
          icon={<ShieldAlert size={18} />}
          subtitle={`γ2 = ${formatNum(herd.gamma2, 4)} (p = ${formatNum(herd.gamma2_pvalue, 4)})`}
          changeText={`${stats.rolling_windows_with_herding_evidence} / ${stats.total_rolling_windows} windows significant`}
        />
      </div>

      {/* Charts Row: Recent 30-Day Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-80">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-medium text-slate-300">
              Recent 30-Day Dispersion Trend (CSAD &amp; CSSD)
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              Latest: {latest_date}
            </span>
          </div>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={recent_30d} margin={{ left: 0, right: 10 }}>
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
              <Area
                type="monotone"
                dataKey="csad"
                name="CSAD"
                stroke="#38bdf8"
                fill="#38bdf8"
                fillOpacity={0.18}
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="cssd"
                name="CSSD"
                stroke="#5033e0"
                fill="#5033e0"
                fillOpacity={0.12}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-80">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-medium text-slate-300">
              Recent 30-Day Equal-Weighted Market Return
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              Mean CSAD: {formatNum(stats.mean_csad, 5)}
            </span>
          </div>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={recent_30d} margin={{ left: 0, right: 10 }}>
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
              <Line
                type="monotone"
                dataKey="market_return"
                name="Equal-Weighted Return"
                stroke="#22c55e"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom Summary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-200">
            Full-Sample Econometric Herding Summary (2000–2026)
          </h3>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-slate-400 text-xs block">γ2 Estimate (Rm²)</span>
              <span className="font-mono font-bold text-white">
                {formatNum(stats.full_sample_gamma2, 6)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 text-xs block">γ2 p-value (HC3)</span>
              <span className="font-mono font-bold text-white">
                {formatNum(stats.full_sample_gamma2_pvalue, 4)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 text-xs block">Full-Sample Evidence</span>
              <StatusBadge
                text={stats.full_sample_herding_evidence ? 'Significant' : 'Not Significant'}
                variant={stats.full_sample_herding_evidence ? 'danger' : 'success'}
              />
            </div>
            <div>
              <span className="text-slate-400 text-xs block">Total Trading Days</span>
              <span className="font-mono font-bold text-white">
                {stats.total_market_days.toLocaleString()}
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-400 pt-1">{reg.note}</p>
        </div>

        <div className="glass-panel rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-200">
            Backend Data Availability
          </h3>
          {health ? (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-hbdDark/60 border border-hbdBorder rounded-lg p-3">
                <span className="text-slate-400 block">API Status</span>
                <span className="text-hbdGreen font-semibold">
                  {health.healthy ? 'Healthy & Loaded' : 'Unavailable'}
                </span>
              </div>
              <div className="bg-hbdDark/60 border border-hbdBorder rounded-lg p-3">
                <span className="text-slate-400 block">Market Coverage</span>
                <span className="text-white font-mono">
                  {health.date_coverage.market_min} → {health.date_coverage.market_max}
                </span>
              </div>
              <div className="bg-hbdDark/60 border border-hbdBorder rounded-lg p-3">
                <span className="text-slate-400 block">Regime Predictions</span>
                <span className="text-white font-mono">
                  {health.datasets.regime_predictions_rows.toLocaleString()} rows
                </span>
              </div>
              <div className="bg-hbdDark/60 border border-hbdBorder rounded-lg p-3">
                <span className="text-slate-400 block">Rolling Windows</span>
                <span className="text-white font-mono">
                  {health.datasets.rolling_herding_rows.toLocaleString()} rows
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
