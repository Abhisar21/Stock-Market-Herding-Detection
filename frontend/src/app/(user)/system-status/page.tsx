'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ErrorState, LoadingState } from '@/components/ui/ApiState';
import { api, formatNum, HealthData, ModelsData } from '@/lib/api';

export default function SystemStatus() {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [models, setModels] = useState<ModelsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, mRes] = await Promise.all([api.health(), api.models()]);
      setHealth(hRes.data);
      setModels(mRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load system status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) return <LoadingState message="Checking backend API health & model metadata..." />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;
  if (!health || !models) return null;

  const { evaluation, metadata } = models;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <MetricCard
          title="Backend API Status"
          value={
            <StatusBadge
              text={health.healthy ? 'Healthy' : 'Offline'}
              variant={health.healthy ? 'success' : 'danger'}
            />
          }
          subtitle={health.service}
        />
        <MetricCard
          title="Primary Regime Model"
          value={<span className="text-hbdCyan uppercase">{models.primary_model}</span>}
          subtitle={`Test Silhouette: ${formatNum(evaluation.kmeans.test.internal_metrics.silhouette_score, 4)}`}
        />
        <MetricCard
          title="Comparison Model"
          value={<span className="text-slate-200 uppercase">{models.comparison_model}</span>}
          subtitle={`Test Silhouette: ${formatNum(evaluation.gmm.test.internal_metrics.silhouette_score, 4)}`}
        />
        <MetricCard
          title="Features Used"
          value={metadata.feature_columns.length}
          subtitle={`Train: ${evaluation.split.train_rows} | Test: ${evaluation.split.test_rows}`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-200">Loaded Datasets</h3>
          <div className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between border-b border-hbdBorder/50 pb-2">
              <span>Daily Market Metrics</span>
              <span className="font-mono">{health.datasets.daily_market_metrics_rows.toLocaleString()} rows</span>
            </div>
            <div className="flex justify-between border-b border-hbdBorder/50 pb-2">
              <span>Sector Dispersion</span>
              <span className="font-mono">{health.datasets.sector_dispersion_rows.toLocaleString()} rows</span>
            </div>
            <div className="flex justify-between border-b border-hbdBorder/50 pb-2">
              <span>Engineered Features</span>
              <span className="font-mono">{health.datasets.features_rows.toLocaleString()} rows</span>
            </div>
            <div className="flex justify-between border-b border-hbdBorder/50 pb-2">
              <span>Regime Predictions</span>
              <span className="font-mono">{health.datasets.regime_predictions_rows.toLocaleString()} rows</span>
            </div>
            <div className="flex justify-between">
              <span>Rolling 252d Herding Windows</span>
              <span className="font-mono">{health.datasets.rolling_herding_rows.toLocaleString()} rows</span>
            </div>
          </div>
        </div>

        <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-200">Chronological Split &amp; Model Evaluation</h3>
          <div className="text-xs text-slate-300 space-y-2">
            <p>
              <span className="text-slate-400">Train Period (80%):</span>{' '}
              <span className="font-mono">{evaluation.split.train_date_min} → {evaluation.split.train_date_max}</span>
            </p>
            <p>
              <span className="text-slate-400">Test Period (20%):</span>{' '}
              <span className="font-mono">{evaluation.split.test_date_min} → {evaluation.split.test_date_max}</span>
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="bg-hbdDark/60 border border-hbdBorder rounded-lg p-3">
                <div className="font-semibold text-white mb-1">K-Means (Test)</div>
                <div>Silhouette: <span className="font-mono">{formatNum(evaluation.kmeans.test.internal_metrics.silhouette_score, 4)}</span></div>
                <div>Calinski–Harabasz: <span className="font-mono">{formatNum(evaluation.kmeans.test.internal_metrics.calinski_harabasz_score, 2)}</span></div>
                <div>Davies–Bouldin: <span className="font-mono">{formatNum(evaluation.kmeans.test.internal_metrics.davies_bouldin_score, 4)}</span></div>
              </div>
              <div className="bg-hbdDark/60 border border-hbdBorder rounded-lg p-3">
                <div className="font-semibold text-white mb-1">GMM (Test)</div>
                <div>Silhouette: <span className="font-mono">{formatNum(evaluation.gmm.test.internal_metrics.silhouette_score, 4)}</span></div>
                <div>Calinski–Harabasz: <span className="font-mono">{formatNum(evaluation.gmm.test.internal_metrics.calinski_harabasz_score, 2)}</span></div>
                <div>Davies–Bouldin: <span className="font-mono">{formatNum(evaluation.gmm.test.internal_metrics.davies_bouldin_score, 4)}</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 space-y-3">
        <h3 className="text-sm font-semibold text-slate-200">Engineered Feature Definitions</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {metadata.feature_columns.map((col) => (
            <div key={col} className="bg-hbdDark/50 border border-hbdBorder rounded-lg p-3">
              <div className="font-mono text-hbdCyan font-semibold">{col}</div>
              <div className="text-slate-400 mt-1">{metadata.feature_definitions[col]}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
