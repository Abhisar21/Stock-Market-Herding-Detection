'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/ApiState';
import {
  api,
  ExplainabilityData,
  formatNum,
  regimeBadgeVariant,
  RegimeName,
} from '@/lib/api';
import { BrainCircuit, Calendar, Info } from 'lucide-react';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';

const REGIMES: RegimeName[] = [
  'Low Dispersion',
  'Moderate Dispersion',
  'High Dispersion',
];

export default function ShapExplainability() {
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedRegime, setSelectedRegime] = useState<RegimeName>('High Dispersion');
  const [data, setData] = useState<ExplainabilityData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (dateOverride?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.explainability(dateOverride || undefined);
      setData(res.data);
      if (!dateOverride && res.data.selected_date) {
        setSelectedDate(res.data.selected_date);
      }
      if (res.data.selected_explanation?.predicted_regime) {
        setSelectedRegime(res.data.selected_explanation.predicted_regime);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load SHAP explainability data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const explanation = data?.selected_explanation || null;
  const globalImportance = data?.global_importance || [];
  const regimeImportance = data?.regime_importance?.[selectedRegime] || [];
  const availableDates = data?.available_dates || [];
  const summary = data?.summary;

  const individualBars = useMemo(() => {
    if (!explanation) return [];
    return [...explanation.features]
      .map((f) => ({
        feature: f.feature,
        value: f.value,
        definition: f.definition,
        contribution: f.shap_contributions[selectedRegime] ?? 0,
      }))
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  }, [explanation, selectedRegime]);

  const baseProb = explanation?.base_probabilities?.[selectedRegime] ?? null;
  const predProb = explanation?.probabilities?.[selectedRegime] ?? null;
  const shapSum = individualBars.reduce((acc, item) => acc + item.contribution, 0);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-hbdCard border border-hbdBorder rounded-xl p-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-hbdIndigo/15 text-hbdIndigo flex items-center justify-center">
            <BrainCircuit size={20} />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">
              SHAP Explainability — GMM Dispersion Regime Probabilities
            </h1>
            <p className="text-xs text-slate-400">
              Feature Contribution to Regime Probability (KernelExplainer on held-out test observations)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
              <Calendar size={12} /> Explained Test Date
            </label>
            <select
              aria-label="Explained Test Date"
              value={selectedDate}
              onChange={(e) => {
                const nextDate = e.target.value;
                setSelectedDate(nextDate);
                loadData(nextDate);
              }}
              className="bg-hbdDark border border-hbdBorder rounded-lg px-3 py-1.5 text-sm text-white font-mono focus:outline-none focus:border-hbdIndigo"
            >
              {[...availableDates].reverse().map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Target Regime Probability
            </label>
            <select
              aria-label="Target Regime Probability"
              value={selectedRegime}
              onChange={(e) => setSelectedRegime(e.target.value as RegimeName)}
              className="bg-hbdDark border border-hbdBorder rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-hbdIndigo"
            >
              {REGIMES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading && <LoadingState message="Loading SHAP feature attributions..." />}
      {error && <ErrorState message={error} onRetry={() => loadData(selectedDate)} />}

      {!loading && !error && data && (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="Selected Date & Regime"
              value={
                explanation ? (
                  <StatusBadge
                    text={explanation.predicted_regime}
                    variant={regimeBadgeVariant(explanation.predicted_regime)}
                  />
                ) : (
                  'Unavailable'
                )
              }
              subtitle={data.selected_date ? `Date: ${data.selected_date} (Test Split)` : undefined}
              changeText="GMM unsupervised dispersion cluster"
            />
            <MetricCard
              title={`Base Probability (${selectedRegime})`}
              value={<span className="text-slate-200">{baseProb !== null ? `${(baseProb * 100).toFixed(2)}%` : 'N/A'}</span>}
              subtitle="Training background expectation"
              changeText={`${summary?.sampling.background_sample_size ?? 0} train background rows`}
            />
            <MetricCard
              title={`Predicted Probability (${selectedRegime})`}
              value={<span className="text-hbdCyan">{predProb !== null ? `${(predProb * 100).toFixed(2)}%` : 'N/A'}</span>}
              subtitle={`Base + ΣSHAP = ${baseProb !== null ? ((baseProb + shapSum) * 100).toFixed(2) : 'N/A'}%`}
              changeText={`Max recon err: ${summary ? summary.validation.max_reconstruction_error.toExponential(1) : 'N/A'}`}
            />
            <MetricCard
              title="All 3 Regime Probabilities"
              value={
                explanation ? (
                  <span className="text-xs font-mono text-white">
                    L {(explanation.probabilities['Low Dispersion'] * 100).toFixed(1)}% · M{' '}
                    {(explanation.probabilities['Moderate Dispersion'] * 100).toFixed(1)}% · H{' '}
                    {(explanation.probabilities['High Dispersion'] * 100).toFixed(1)}%
                  </span>
                ) : (
                  'N/A'
                )
              }
              subtitle={`${summary?.sampling.explained_observations ?? 0} test dates explained`}
              changeText={`${summary?.sampling.explained_date_min} → ${summary?.sampling.explained_date_max}`}
            />
          </div>

          {/* A & B: Global & Regime-Specific Importance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-96">
              <div className="mb-3">
                <h3 className="text-sm font-medium text-slate-200">
                  Global Feature Importance (Mean |SHAP| Across All Regimes)
                </h3>
                <p className="text-xs text-slate-400">
                  Average magnitude of each feature&apos;s contribution to GMM regime probabilities across {summary?.sampling.explained_observations} test dates.
                </p>
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={globalImportance} layout="vertical" margin={{ left: 10, right: 15 }}>
                  <CartesianGrid stroke="#1e293b" horizontal={true} vertical={false} />
                  <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="feature" type="category" stroke="#64748b" width={135} tick={{ fontSize: 11 }} />
                  <Tooltip
                    cursor={{ fill: '#1e293b' }}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}
                  />
                  <Bar dataKey="mean_abs_shap" name="Mean |SHAP|" fill="#5033e0" radius={[0, 4, 4, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-96">
              <div className="mb-3">
                <h3 className="text-sm font-medium text-slate-200">
                  Regime-Specific Importance — {selectedRegime}
                </h3>
                <p className="text-xs text-slate-400">
                  Mean |SHAP| specifically for the <span className="text-slate-200">{selectedRegime}</span> probability output.
                </p>
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regimeImportance} layout="vertical" margin={{ left: 10, right: 15 }}>
                  <CartesianGrid stroke="#1e293b" horizontal={true} vertical={false} />
                  <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="feature" type="category" stroke="#64748b" width={135} tick={{ fontSize: 11 }} />
                  <Tooltip
                    cursor={{ fill: '#1e293b' }}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}
                  />
                  <Bar dataKey="mean_abs_shap" name="Regime Mean |SHAP|" fill="#38bdf8" radius={[0, 4, 4, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* C: Individual Explanation */}
          {!data.explanation_available || !explanation ? (
            <EmptyState
              title="No precomputed explanation for this date"
              description="Select one of the 121 stratified held-out test dates from the dropdown above."
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-96">
                <div className="flex justify-between items-center mb-3">
                  <div>
                    <h3 className="text-sm font-medium text-slate-200">
                      Feature Contribution to {selectedRegime} Probability ({explanation.date})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Red pushes probability higher; cyan pushes probability lower relative to baseline.
                    </p>
                  </div>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={individualBars} layout="vertical" margin={{ left: 10, right: 15 }}>
                    <CartesianGrid stroke="#1e293b" horizontal={true} vertical={false} />
                    <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="feature" type="category" stroke="#64748b" width={135} tick={{ fontSize: 11 }} />
                    <ReferenceLine x={0} stroke="#475569" />
                    <Tooltip
                      cursor={{ fill: '#1e293b' }}
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}
                    />
                    <Bar dataKey="contribution" name="SHAP Contribution" barSize={18}>
                      {individualBars.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={entry.contribution >= 0 ? '#ef4444' : '#38bdf8'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-96">
                <h3 className="text-sm font-medium text-slate-200 mb-3">
                  Actual Feature Values &amp; SHAP Contributions ({explanation.date})
                </h3>
                <div className="overflow-y-auto flex-1">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead>
                      <tr className="border-b border-hbdBorder text-slate-400">
                        <th className="pb-2">Feature</th>
                        <th className="pb-2">Observed Value</th>
                        <th className="pb-2">SHAP ({selectedRegime})</th>
                      </tr>
                    </thead>
                    <tbody>
                      {individualBars.map((item) => (
                        <tr key={item.feature} className="border-b border-hbdBorder/40 last:border-0">
                          <td className="py-2 font-mono text-white">{item.feature}</td>
                          <td className="py-2 font-mono">{formatNum(item.value, 5)}</td>
                          <td
                            className={`py-2 font-mono font-semibold ${
                              item.contribution >= 0 ? 'text-hbdRed' : 'text-hbdCyan'
                            }`}
                          >
                            {item.contribution >= 0 ? '+' : ''}
                            {formatNum(item.contribution, 5)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* D: Interpretation & Limitations */}
          <div className="glass-panel border border-hbdAmber/30 bg-hbdAmber/5 rounded-xl p-5 space-y-2 text-xs text-slate-300">
            <div className="flex items-center gap-2 text-hbdAmber font-semibold text-sm">
              <Info size={16} />
              <span>How to Interpret These SHAP Explanations &amp; Limitations</span>
            </div>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>What SHAP Represents:</strong> Each SHAP value measures how much an observed feature shifted the GMM&apos;s predicted dispersion-regime probability away from the training-set baseline probability (<span className="font-mono">Base + ΣSHAP = Predicted</span>).
              </li>
              <li>
                <strong>Positive vs. Negative Contributions:</strong> A <span className="text-hbdRed font-semibold">positive</span> contribution increases the probability of the selected regime; a <span className="text-hbdCyan font-semibold">negative</span> contribution decreases it.
              </li>
              <li>
                <strong>Correlation ≠ Causation:</strong> High SHAP importance reflects how the unsupervised GMM uses dispersion and volatility features to separate clusters—it does <strong>not</strong> prove that a feature caused a market regime or investor herding.
              </li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
