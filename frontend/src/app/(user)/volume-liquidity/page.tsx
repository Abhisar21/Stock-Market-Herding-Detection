'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { DateFilterBar, EmptyState, ErrorState, LoadingState } from '@/components/ui/ApiState';
import { api, formatNum, LiquidityData } from '@/lib/api';
import { Activity, BarChart3, DollarSign, Info, Layers } from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

function formatBillions(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
  return `$${val.toFixed(0)}`;
}

function formatSci(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return val.toExponential(2);
}

export default function VolumeLiquidity() {
  const [startDate, setStartDate] = useState('2024-01-01');
  const [endDate, setEndDate] = useState('2026-08-21');
  const [selectedSector, setSelectedSector] = useState('');
  const [applied, setApplied] = useState({
    start: '2024-01-01',
    end: '2026-08-21',
    sector: '',
  });

  const [data, setData] = useState<LiquidityData | null>(null);
  const [availableSectors, setAvailableSectors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.liquidity(
        applied.start,
        applied.end,
        applied.sector || undefined
      );
      setData(res.data);
      if (res.meta?.available_sectors) {
        setAvailableSectors(res.meta.available_sectors);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load volume and liquidity data.'
      );
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const marketRows = data?.market_liquidity || [];
  const sectorRows = data?.sector_summary || [];
  const latest = marketRows[marketRows.length - 1];

  // Scale dollar volume to Billions and Amihud to 1e-10 units for clean chart axes
  const chartRows = useMemo(
    () =>
      marketRows.map((r) => ({
        date: r.date,
        total_dv_b: r.total_dollar_volume / 1e9,
        rolling_20d_dv_b:
          r.rolling_20d_dollar_volume_mean !== null
            ? r.rolling_20d_dollar_volume_mean / 1e9
            : null,
        amihud_median_scaled: r.amihud_median !== null ? r.amihud_median * 1e10 : null,
        amihud_p95_scaled: r.amihud_p95 !== null ? r.amihud_p95 * 1e10 : null,
        log_volume_std: r.log_volume_std,
        log_volume_mad: r.log_volume_mad,
        intraday_range_pct: r.intraday_range_median * 100,
      })),
    [marketRows]
  );

  const sectorChartRows = useMemo(
    () =>
      sectorRows.map((s) => ({
        sector: s.sector,
        avg_total_dv_b: s.avg_daily_total_dollar_volume / 1e9,
        avg_median_dv_m: s.avg_median_dollar_volume / 1e6,
        avg_amihud_scaled:
          s.avg_median_amihud_illiq !== null ? s.avg_median_amihud_illiq * 1e10 : null,
        avg_stocks: s.avg_stocks,
      })),
    [sectorRows]
  );

  return (
    <div className="space-y-6">
      <DateFilterBar
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onApply={() =>
          setApplied({ start: startDate, end: endDate, sector: selectedSector })
        }
        onReset={() => {
          setStartDate('2000-01-03');
          setEndDate('2026-08-21');
          setSelectedSector('');
          setApplied({ start: '2000-01-03', end: '2026-08-21', sector: '' });
        }}
        extraControls={
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              GICS Sector (Summary Filter)
            </label>
            <select
              value={selectedSector}
              onChange={(e) => setSelectedSector(e.target.value)}
              className="bg-hbdDark border border-hbdBorder rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-hbdIndigo"
            >
              <option value="">All Sectors (11)</option>
              {availableSectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {loading && <LoadingState message="Loading volume and liquidity proxies..." />}
      {error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && marketRows.length === 0 && (
        <EmptyState
          title="No liquidity observations found"
          description="No trading dates matched the selected date range."
        />
      )}

      {!loading && !error && marketRows.length > 0 && latest && (
        <>
          {/* KPI Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="Total Dollar Volume (Proxy)"
              value={<span className="text-hbdCyan">{formatBillions(latest.total_dollar_volume)}</span>}
              iconColor="cyan"
              icon={<DollarSign size={18} />}
              subtitle={`Latest: ${latest.date} (${latest.n_stocks} stocks)`}
              changeText={
                latest.dollar_volume_20d_ratio !== null
                  ? `${formatNum(latest.dollar_volume_20d_ratio, 2)}x vs 20d avg`
                  : '20d warmup'
              }
            />
            <MetricCard
              title="Median Stock Dollar Volume"
              value={formatBillions(latest.median_dollar_volume)}
              iconColor="indigo"
              icon={<Layers size={18} />}
              subtitle={`Mean: ${formatBillions(latest.mean_dollar_volume)}`}
              changeText="Close × Volume proxy"
            />
            <MetricCard
              title="Median Amihud Illiquidity"
              value={<span className="text-hbdAmber">{formatSci(latest.amihud_median)}</span>}
              iconColor="amber"
              icon={<Activity size={18} />}
              subtitle={`95th Pct: ${formatSci(latest.amihud_p95)}`}
              changeText={`${latest.n_amihud_stocks} non-zero volume stocks`}
            />
            <MetricCard
              title="Log-Volume Dispersion (Std)"
              value={formatNum(latest.log_volume_std, 4)}
              iconColor="green"
              icon={<BarChart3 size={18} />}
              subtitle={`MAD: ${formatNum(latest.log_volume_mad, 4)}`}
              changeText={`Median Intraday Range: ${(latest.intraday_range_median * 100).toFixed(2)}%`}
            />
          </div>

          {/* Charts Row 1: Dollar Volume 20d Trend + Amihud Illiquidity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-80">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-sm font-medium text-slate-300">
                  Total Dollar Volume vs. 20-Day Rolling Mean ($B)
                </h3>
                <span className="text-[11px] text-slate-400">Close × Volume</span>
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartRows} margin={{ left: 0, right: 10 }}>
                  <CartesianGrid stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#1e293b',
                      borderRadius: '8px',
                    }}
                    formatter={(v) => [`$${Number(v).toFixed(2)}B`]}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="total_dv_b"
                    name="Daily Total ($B)"
                    stroke="#38bdf8"
                    strokeWidth={1.6}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="rolling_20d_dv_b"
                    name="20d Rolling Mean ($B)"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-80">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-sm font-medium text-slate-300">
                  Amihud Illiquidity Proxy (× 10⁻¹⁰)
                </h3>
                <span className="text-[11px] text-slate-400">|Return| / Dollar Volume</span>
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartRows} margin={{ left: 0, right: 10 }}>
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
                  <Line
                    type="monotone"
                    dataKey="amihud_median_scaled"
                    name="Median ILLIQ (×1e-10)"
                    stroke="#22c55e"
                    strokeWidth={1.8}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="amihud_p95_scaled"
                    name="95th Pct ILLIQ (×1e-10)"
                    stroke="#ef4444"
                    strokeWidth={1.5}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Charts Row 2: Volume Dispersion + Sector Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-80">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-sm font-medium text-slate-300">
                  Cross-Sectional Volume Dispersion — log(1 + volume)
                </h3>
                <span className="text-[11px] text-slate-400">Std Dev &amp; MAD</span>
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartRows} margin={{ left: 0, right: 10 }}>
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
                  <Line
                    type="monotone"
                    dataKey="log_volume_std"
                    name="Log-Volume Std"
                    stroke="#5033e0"
                    strokeWidth={1.8}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="log_volume_mad"
                    name="Log-Volume MAD"
                    stroke="#38bdf8"
                    strokeWidth={1.8}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-80">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-sm font-medium text-slate-300">
                  Sector Average Daily Dollar Volume ($B)
                </h3>
                <span className="text-[11px] text-slate-400">
                  {applied.sector || 'All 11 Sectors'}
                </span>
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sectorChartRows}
                  layout="vertical"
                  margin={{ left: 10, right: 15 }}
                >
                  <CartesianGrid stroke="#1e293b" horizontal={true} vertical={false} />
                  <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis
                    dataKey="sector"
                    type="category"
                    stroke="#64748b"
                    width={150}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: '#1e293b' }}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}
                    formatter={(v) => [`$${Number(v).toFixed(2)}B`, 'Avg Daily Dollar Volume']}
                  />
                  <Bar
                    dataKey="avg_total_dv_b"
                    name="Avg Daily Dollar Volume ($B)"
                    fill="#38bdf8"
                    radius={[0, 4, 4, 0]}
                    barSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Sector Liquidity Table */}
          <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6">
            <h3 className="text-sm font-medium mb-4 text-slate-300">
              Sector Liquidity Comparison (Selected Date Range)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead>
                  <tr className="border-b border-hbdBorder text-slate-400">
                    <th className="pb-2">GICS Sector</th>
                    <th className="pb-2">Avg Stocks</th>
                    <th className="pb-2">Avg Daily Total Dollar Volume</th>
                    <th className="pb-2">Avg Median Stock Dollar Volume</th>
                    <th className="pb-2">Avg Median Amihud ILLIQ</th>
                  </tr>
                </thead>
                <tbody>
                  {sectorRows.map((s) => (
                    <tr key={s.sector} className="border-b border-hbdBorder/40 last:border-0">
                      <td className="py-2 font-medium text-white">{s.sector}</td>
                      <td className="py-2 font-mono">{s.avg_stocks}</td>
                      <td className="py-2 font-mono text-hbdCyan">
                        {formatBillions(s.avg_daily_total_dollar_volume)}
                      </td>
                      <td className="py-2 font-mono">
                        {formatBillions(s.avg_median_dollar_volume)}
                      </td>
                      <td className="py-2 font-mono text-hbdAmber">
                        {formatSci(s.avg_median_amihud_illiq)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Methodology & Limitations Note */}
          <div className="glass-panel border border-hbdAmber/30 bg-hbdAmber/5 rounded-xl p-5 space-y-2 text-xs text-slate-300">
            <div className="flex items-center gap-2 text-hbdAmber font-semibold text-sm">
              <Info size={16} />
              <span>Methodology &amp; Dataset Limitations</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                <strong>Dollar Volume Proxy:</strong> Calculated as <span className="font-mono">Close × Volume</span> using raw closing prices (no adjusted close column is provided).
              </li>
              <li>
                <strong>Amihud Illiquidity Proxy:</strong> Calculated as <span className="font-mono">|Daily Return| / Dollar Volume</span>; it measures price impact per dollar traded rather than direct transaction costs.
              </li>
              <li>
                <strong>Zero-Volume Exclusions:</strong> All 6,492 zero-volume stock-day observations (and initial first-day NaN returns) are excluded from Amihud calculations to prevent division by zero.
              </li>
              <li>
                <strong>Intraday Range Proxy:</strong> <span className="font-mono">(High − Low) / Close</span> reflects daily price range, not a bid-ask spread.
              </li>
              <li>
                <strong>Unavailable Measures &amp; Bias:</strong> True share turnover, market-cap-weighted liquidity, and bid-ask spreads cannot be calculated because shares outstanding, market cap, and quote data are absent. Survivorship bias applies across the 502 S&amp;P 500 constituents.
              </li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
