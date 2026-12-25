'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { MetricCard } from '@/components/ui/MetricCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ErrorState, LoadingState } from '@/components/ui/ApiState';
import { api, formatNum, OverviewData } from '@/lib/api';
import { ArrowRight, Play } from 'lucide-react';

export default function Home() {
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.overview();
      setOverview(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load project overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  return (
    <div className="min-h-screen bg-hbdDark text-white p-6 flex flex-col">
      {/* Header */}
      <header className="flex justify-between items-center max-w-7xl mx-auto w-full">
        <div className="text-3xl font-extrabold font-mono tracking-tighter text-white flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-hbdIndigo flex items-center justify-center">
            <span className="text-white text-lg">H</span>
          </div>
          HBD
        </div>
        <nav className="hidden md:flex gap-8 text-sm font-medium text-slate-300">
          <Link href="/" className="hover:text-white transition">Home</Link>
          <Link href="/dashboard" className="hover:text-white transition">Dashboard</Link>
          <Link href="/herding-monitor" className="hover:text-white transition">Herding Monitor</Link>
          <Link href="/dispersion-analysis" className="hover:text-white transition">Dispersion</Link>
          <Link href="/system-status" className="hover:text-white transition">System Status</Link>
        </nav>
        <div className="flex gap-4 items-center">
          <Link href="/login" className="text-sm font-medium text-slate-300 hover:text-white transition">
            Login (Prototype)
          </Link>
          <Link
            href="/dashboard"
            className="bg-hbdIndigo px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-600 transition shadow-[0_0_15px_rgba(99,102,241,0.5)]"
          >
            Open Dashboard
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 grid md:grid-cols-2 gap-10 mt-16 items-center max-w-7xl mx-auto w-full">
        {/* Left Col */}
        <div className="space-y-8 pr-4">
          <h1 className="text-5xl md:text-6xl font-extrabold leading-tight tracking-tight">
            Detect. Understand.<br />
            <span className="text-hbdIndigo drop-shadow-[0_0_15px_rgba(99,102,241,0.5)]">
              Market Dispersion.
            </span>
          </h1>
          <p className="text-lg text-slate-400 leading-relaxed">
            Academic S&amp;P 500 herding detection and dispersion regime analysis using Chang–Cheng–Khorana CSAD regressions and unsupervised K-Means / GMM clustering.
          </p>
          <div className="flex gap-4 pt-2">
            <Link
              href="/dashboard"
              className="bg-hbdIndigo text-white px-6 py-3 rounded-lg text-base font-bold hover:bg-indigo-600 transition shadow-[0_0_15px_rgba(80,51,224,0.5)] flex items-center gap-2"
            >
              Open Dashboard <ArrowRight size={18} />
            </Link>
            <Link
              href="/herding-monitor"
              className="flex items-center gap-2 px-6 py-3 rounded-lg text-base font-medium text-white border border-hbdBorder hover:bg-hbdCard transition"
            >
              Herding Monitor <Play size={16} />
            </Link>
          </div>
        </div>

        {/* Right Col: Live /api/overview summary */}
        <div className="bg-hbdCard border border-hbdBorder p-8 rounded-2xl shadow-2xl relative">
          <div className="flex flex-col space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-200">
                Live Dataset &amp; Methodology Summary
              </h2>
              <span className="text-[11px] font-mono text-slate-400">/api/overview</span>
            </div>

            {loading && <LoadingState message="Fetching overview from backend..." />}
            {error && <ErrorState message={error} onRetry={loadOverview} />}

            {!loading && !error && overview && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <MetricCard
                    title="S&P 500 Stocks"
                    value={<span className="text-hbdCyan">{overview.dataset_summary.unique_stocks}</span>}
                    subtitle={`${overview.dataset_summary.unique_sectors} GICS sectors`}
                  />
                  <MetricCard
                    title="Trading Days"
                    value={overview.dataset_summary.total_trading_days.toLocaleString()}
                    subtitle={`${overview.dataset_summary.date_min} → ${overview.dataset_summary.date_max}`}
                  />
                  <MetricCard
                    title="Full-Sample Herding"
                    value={
                      <StatusBadge
                        text={overview.herding_test_summary.herding_evidence ? 'Evidence' : 'No Evidence'}
                        variant={overview.herding_test_summary.herding_evidence ? 'danger' : 'success'}
                      />
                    }
                    subtitle={`γ2 = ${formatNum(overview.herding_test_summary.gamma2, 4)} (p = ${formatNum(overview.herding_test_summary.gamma2_pvalue, 4)})`}
                  />
                </div>

                <div className="glass-panel p-4 rounded-xl text-xs text-slate-300 space-y-2">
                  <div>
                    <span className="text-slate-400">Primary Regime Model:</span>{' '}
                    <span className="font-mono text-white uppercase">
                      {overview.regime_model_summary.primary_model}
                    </span>{' '}
                    (Test Silhouette: {formatNum(overview.regime_model_summary.kmeans_test_silhouette, 4)})
                  </div>
                  <div>
                    <span className="text-slate-400">Rolling 252d HAC Windows:</span>{' '}
                    <span className="font-mono text-white">
                      {overview.rolling_herding_summary.windows_with_herding_evidence} /{' '}
                      {overview.rolling_herding_summary.total_windows}
                    </span>{' '}
                    significant ({overview.rolling_herding_summary.herding_evidence_pct.toFixed(2)}%)
                  </div>
                  <p className="text-slate-400 pt-1">
                    {overview.herding_test_summary.interpretation}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
