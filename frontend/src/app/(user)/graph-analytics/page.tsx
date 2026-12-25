'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { DateFilterBar, EmptyState, ErrorState, LoadingState } from '@/components/ui/ApiState';
import { api, formatNum, GraphData, GraphEdge, GraphNode } from '@/lib/api';
import { Info } from 'lucide-react';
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

const SECTOR_COLORS: Record<string, string> = {
  'Information Technology': '#38bdf8',
  Financials: '#f59e0b',
  Industrials: '#a78bfa',
  'Health Care': '#22c55e',
  'Consumer Discretionary': '#f472b6',
  'Consumer Staples': '#34d399',
  Energy: '#fb923c',
  Utilities: '#60a5fa',
  Materials: '#facc15',
  'Real Estate': '#2dd4bf',
  'Communication Services': '#c084fc',
};

export default function GraphAnalytics() {
  const [startDate, setStartDate] = useState('2020-01-01');
  const [endDate, setEndDate] = useState('2026-08-21');
  const [snapshotDate, setSnapshotDate] = useState('');
  const [applied, setApplied] = useState({
    start: '2020-01-01',
    end: '2026-08-21',
    date: '',
  });

  const [data, setData] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<GraphEdge | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.graph(
        applied.start,
        applied.end,
        applied.date || undefined
      );
      setData(res.data);
      setSelectedNode(null);
      setSelectedEdge(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load graph analytics data.'
      );
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const history = data?.history || [];
  const snapshot = data?.selected_snapshot || null;
  const availableDates = data?.available_snapshot_dates || [];
  const full = snapshot?.full_network_metrics;

  // Deterministic circular layout sorted by sector for clean readability
  const layout = useMemo(() => {
    if (!snapshot) return { positions: new Map<string, { x: number; y: number }>(), sortedNodes: [] as GraphNode[] };
    const sortedNodes = [...snapshot.nodes].sort((a, b) =>
      a.sector === b.sector ? a.symbol.localeCompare(b.symbol) : a.sector.localeCompare(b.sector)
    );
    const cx = 260;
    const cy = 220;
    const radius = 165;
    const positions = new Map<string, { x: number; y: number }>();
    sortedNodes.forEach((node, idx) => {
      const angle = (2 * Math.PI * idx) / Math.max(sortedNodes.length, 1) - Math.PI / 2;
      positions.set(node.symbol, {
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
      });
    });
    return { positions, sortedNodes };
  }, [snapshot]);

  return (
    <div className="space-y-6">
      <DateFilterBar
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onApply={() =>
          setApplied({ start: startDate, end: endDate, date: snapshotDate })
        }
        onReset={() => {
          setStartDate('2000-03-29');
          setEndDate('2026-08-21');
          setSnapshotDate('');
          setApplied({ start: '2000-03-29', end: '2026-08-21', date: '' });
        }}
        extraControls={
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Snapshot Date (60d Window End)
            </label>
            <select
              value={snapshotDate || snapshot?.date || ''}
              onChange={(e) => {
                const val = e.target.value;
                setSnapshotDate(val);
                setApplied({ start: startDate, end: endDate, date: val });
              }}
              className="bg-hbdDark border border-hbdBorder rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-hbdIndigo font-mono"
            >
              {[...availableDates].reverse().map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {loading && <LoadingState message="Loading return correlation network snapshots..." />}
      {error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && history.length === 0 && (
        <EmptyState
          title="No correlation network snapshots found"
          description="No 60-day snapshots matched the selected date range. Snapshots begin on 2000-03-29."
        />
      )}

      {!loading && !error && history.length > 0 && snapshot && full && (
        <>
          {/* KPI Row (Full Eligible Stock Network) */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <MetricCard
              title="Eligible Stocks (Nodes)"
              value={<span className="text-hbdCyan">{full.n_nodes}</span>}
              subtitle={`${full.n_edges.toLocaleString()} edges`}
            />
            <MetricCard
              title="Network Density"
              value={<span className="text-hbdCyan">{formatNum(full.density, 4)}</span>}
              subtitle={`Snapshot: ${snapshot.date}`}
            />
            <MetricCard
              title="Average Degree"
              value={<span className="text-hbdCyan">{formatNum(full.avg_degree, 1)}</span>}
              subtitle="Full network"
            />
            <MetricCard
              title="Avg |Correlation|"
              value={<span className="text-hbdAmber">{formatNum(full.avg_abs_corr, 4)}</span>}
              subtitle={`Signed: ${formatNum(full.avg_signed_corr, 4)}`}
            />
            <MetricCard
              title="Largest Component"
              value={<span className="text-hbdGreen">{full.largest_component_pct.toFixed(1)}%</span>}
              subtitle="Of eligible nodes"
            />
            <MetricCard
              title="Avg Clustering"
              value={<span className="text-hbdIndigo">{formatNum(full.avg_clustering, 4)}</span>}
              subtitle={`+${full.positive_edges} / -${full.negative_edges} edges`}
            />
          </div>

          {/* Interactive 25-Stock Subset Network + Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-medium text-slate-200">
                    Return Correlation Network — Top {snapshot.subset_size} Connected Stocks
                  </h3>
                  <p className="text-xs text-slate-400">
                    Window: {snapshot.window_start_date} → {snapshot.date} ({snapshot.window_days} trading days, |r| ≥ 0.50). Metrics above use all {full.n_nodes} eligible stocks.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="flex items-center gap-1 text-hbdCyan">
                    <span className="w-3 h-0.5 bg-hbdCyan inline-block" /> Positive
                  </span>
                  <span className="flex items-center gap-1 text-hbdRed">
                    <span className="w-3 h-0.5 bg-hbdRed inline-block" /> Negative
                  </span>
                </div>
              </div>

              <div className="flex-1 flex items-center justify-center bg-hbdDark/50 border border-hbdBorder/60 rounded-lg overflow-hidden">
                <svg
                  viewBox="0 0 520 440"
                  className="w-full max-w-[540px] h-[380px]"
                  role="img"
                  aria-label="Top 25 connected stocks return correlation network"
                >
                  {/* Edges */}
                  {snapshot.edges.map((edge, idx) => {
                    const p1 = layout.positions.get(edge.source);
                    const p2 = layout.positions.get(edge.target);
                    if (!p1 || !p2) return null;
                    const isNodeHighlighted =
                      selectedNode &&
                      (edge.source === selectedNode.symbol ||
                        edge.target === selectedNode.symbol);
                    const isEdgeSelected =
                      selectedEdge &&
                      selectedEdge.source === edge.source &&
                      selectedEdge.target === edge.target;
                    const dimmed = selectedNode && !isNodeHighlighted;
                    return (
                      <line
                        key={`${edge.source}-${edge.target}-${idx}`}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={edge.sign === 'positive' ? '#38bdf8' : '#ef4444'}
                        strokeWidth={isEdgeSelected ? 3 : isNodeHighlighted ? 2 : 1.1}
                        strokeOpacity={dimmed ? 0.12 : isEdgeSelected || isNodeHighlighted ? 0.95 : 0.45}
                        className="cursor-pointer transition-opacity"
                        onClick={() => {
                          setSelectedEdge(edge);
                          setSelectedNode(null);
                        }}
                      />
                    );
                  })}

                  {/* Nodes */}
                  {layout.sortedNodes.map((node) => {
                    const pos = layout.positions.get(node.symbol);
                    if (!pos) return null;
                    const isSelected = selectedNode?.symbol === node.symbol;
                    const color = SECTOR_COLORS[node.sector] || '#94a3b8';
                    const r = Math.min(11, Math.max(5.5, 4 + node.degree / 40));
                    return (
                      <g
                        key={node.symbol}
                        className="cursor-pointer"
                        onClick={() => {
                          setSelectedNode(node);
                          setSelectedEdge(null);
                        }}
                      >
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r={isSelected ? r + 3 : r}
                          fill={color}
                          stroke={isSelected ? '#ffffff' : '#04101c'}
                          strokeWidth={isSelected ? 2.5 : 1.5}
                        />
                        <text
                          x={pos.x}
                          y={pos.y - r - 4}
                          textAnchor="middle"
                          fill="#e2e8f0"
                          fontSize="9"
                          fontFamily="monospace"
                        >
                          {node.symbol}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Inspector Panel */}
            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-200">
                  Node &amp; Edge Inspector
                </h3>
                {!selectedNode && !selectedEdge && (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Click any stock node or correlation line in the network to inspect its symbol, GICS sector, full-network degree, or exact Pearson correlation.
                  </p>
                )}

                {selectedNode && (
                  <div className="bg-hbdDark/70 border border-hbdBorder rounded-lg p-4 space-y-2 text-xs">
                    <div className="text-base font-mono font-bold text-hbdCyan">
                      {selectedNode.symbol}
                    </div>
                    <div className="text-slate-200 font-medium">{selectedNode.company}</div>
                    <div className="text-slate-400">
                      Sector: <span className="text-slate-200">{selectedNode.sector}</span>
                    </div>
                    <div className="text-slate-400">
                      Full-Network Degree:{' '}
                      <span className="font-mono text-white">{selectedNode.degree}</span>
                    </div>
                    <div className="text-slate-400">
                      Sum of |Correlations|:{' '}
                      <span className="font-mono text-white">{selectedNode.abs_corr_sum}</span>
                    </div>
                  </div>
                )}

                {selectedEdge && (
                  <div className="bg-hbdDark/70 border border-hbdBorder rounded-lg p-4 space-y-2 text-xs">
                    <div className="text-base font-mono font-bold text-white">
                      {selectedEdge.source} ↔ {selectedEdge.target}
                    </div>
                    <div className="text-slate-400">
                      Pearson Correlation:{' '}
                      <span
                        className={`font-mono font-bold ${
                          selectedEdge.sign === 'positive' ? 'text-hbdCyan' : 'text-hbdRed'
                        }`}
                      >
                        {selectedEdge.correlation.toFixed(4)}
                      </span>
                    </div>
                    <div className="text-slate-400">
                      Relationship:{' '}
                      <span className="uppercase font-semibold text-slate-200">
                        {selectedEdge.sign}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-hbdBorder pt-3 text-xs text-slate-400 space-y-1">
                <div>
                  Subset Nodes Displayed:{' '}
                  <span className="font-mono text-slate-200">{snapshot.nodes.length}</span>
                </div>
                <div>
                  Subset Edges Displayed:{' '}
                  <span className="font-mono text-slate-200">{snapshot.edges.length}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Historical Trend Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-72">
              <h3 className="text-sm font-medium mb-3 text-slate-300">
                Network Density Over Time
              </h3>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ left: -10, right: 10 }}>
                  <CartesianGrid stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }} />
                  <Line type="monotone" dataKey="density" name="Density" stroke="#38bdf8" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-72">
              <h3 className="text-sm font-medium mb-3 text-slate-300">
                Average Pairwise Correlation
              </h3>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ left: -10, right: 10 }}>
                  <CartesianGrid stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }} />
                  <Legend />
                  <Line type="monotone" dataKey="avg_abs_corr" name="Avg |r|" stroke="#f59e0b" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="avg_signed_corr" name="Avg Signed r" stroke="#5033e0" strokeWidth={1.8} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-72">
              <h3 className="text-sm font-medium mb-3 text-slate-300">
                Largest Connected Component (%)
              </h3>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ left: -10, right: 10 }}>
                  <CartesianGrid stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }} />
                  <Line type="monotone" dataKey="largest_component_pct" name="Largest Comp (%)" stroke="#22c55e" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Methodology & Limitations */}
          <div className="glass-panel border border-hbdAmber/30 bg-hbdAmber/5 rounded-xl p-5 space-y-2 text-xs text-slate-300">
            <div className="flex items-center gap-2 text-hbdAmber font-semibold text-sm">
              <Info size={16} />
              <span>Return Correlation Network Methodology &amp; Limitations</span>
            </div>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Construction:</strong> 60-trading-day rolling Pearson correlation on daily simple returns, sampled every 5 trading days. Edges connect distinct stocks with <span className="font-mono">|r| ≥ 0.50</span>.
              </li>
              <li>
                <strong>Eligibility:</strong> Only stocks with complete (60/60) observations and non-zero variance in the window are included; missing values are never forward-filled.
              </li>
              <li>
                <strong>Full Network vs. Visual Subset:</strong> All KPIs and historical trends use the full eligible network ({full.n_nodes} stocks on {snapshot.date}); the SVG displays the 25 highest-degree stocks for readability.
              </li>
              <li>
                <strong>Interpretation Boundary:</strong> High stock connectivity reflects return co-movement during market stress, and does <strong>not</strong> directly prove investor herding, causality, or ownership relationships.
              </li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
