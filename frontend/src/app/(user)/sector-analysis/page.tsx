'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DateFilterBar, EmptyState, ErrorState, LoadingState } from '@/components/ui/ApiState';
import { api, formatNum, formatPct, SectorRow } from '@/lib/api';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export default function SectorAnalysis() {
  const [startDate, setStartDate] = useState('2025-01-01');
  const [endDate, setEndDate] = useState('2026-08-21');
  const [selectedSector, setSelectedSector] = useState('');
  const [applied, setApplied] = useState({ start: '2025-01-01', end: '2026-08-21', sector: '' });

  const [rows, setRows] = useState<SectorRow[]>([]);
  const [availableSectors, setAvailableSectors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.sectors(applied.start, applied.end, applied.sector || undefined);
      setRows(res.data);
      if (res.meta?.available_sectors) {
        setAvailableSectors(res.meta.available_sectors);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sector dispersion data.');
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const sectorSummaries = useMemo(() => {
    const map = new Map<string, { csadSum: number; cssdSum: number; retSum: number; count: number; stocks: number }>();
    rows.forEach((r) => {
      const cur = map.get(r.sector) || { csadSum: 0, cssdSum: 0, retSum: 0, count: 0, stocks: r.n_stocks };
      cur.csadSum += r.sector_csad;
      cur.cssdSum += r.sector_cssd;
      cur.retSum += r.sector_return;
      cur.count += 1;
      cur.stocks = r.n_stocks;
      map.set(r.sector, cur);
    });
    return Array.from(map.entries())
      .map(([sector, s]) => ({
        sector,
        mean_csad: s.csadSum / s.count,
        mean_cssd: s.cssdSum / s.count,
        mean_return: s.retSum / s.count,
        days: s.count,
        n_stocks: s.stocks,
      }))
      .sort((a, b) => b.mean_csad - a.mean_csad);
  }, [rows]);

  return (
    <div className="space-y-6">
      <DateFilterBar
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onApply={() => setApplied({ start: startDate, end: endDate, sector: selectedSector })}
        onReset={() => {
          setStartDate('2025-01-01');
          setEndDate('2026-08-21');
          setSelectedSector('');
          setApplied({ start: '2025-01-01', end: '2026-08-21', sector: '' });
        }}
        extraControls={
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              GICS Sector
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

      {loading && <LoadingState message="Loading sector-level dispersion metrics..." />}
      {error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && rows.length === 0 && (
        <EmptyState
          title="No sector records found"
          description="No sector observations matched the selected date range and sector."
        />
      )}

      {!loading && !error && rows.length > 0 && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-96">
              <h3 className="text-sm font-medium text-slate-300 mb-4">
                Average Sector CSAD (Selected Period)
              </h3>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sectorSummaries} layout="vertical" margin={{ left: 10, right: 15 }}>
                  <CartesianGrid stroke="#1e293b" horizontal={true} vertical={false} />
                  <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="sector" type="category" stroke="#64748b" width={155} tick={{ fontSize: 11 }} />
                  <Tooltip
                    cursor={{ fill: '#1e293b' }}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }}
                  />
                  <Bar dataKey="mean_csad" name="Mean CSAD" fill="#38bdf8" radius={[0, 4, 4, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-hbdCard border border-hbdBorder rounded-xl p-6 flex flex-col h-96">
              <h3 className="text-sm font-medium text-slate-300 mb-4">
                {applied.sector
                  ? `${applied.sector} — Daily CSAD Over Time`
                  : 'Sector Summary Table'}
              </h3>
              {applied.sector ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rows} margin={{ left: 0, right: 10 }}>
                    <CartesianGrid stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b' }} />
                    <Line type="monotone" dataKey="sector_csad" name="Sector CSAD" stroke="#5033e0" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="overflow-y-auto flex-1">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead>
                      <tr className="border-b border-hbdBorder text-slate-400">
                        <th className="pb-2">Sector</th>
                        <th className="pb-2">Stocks</th>
                        <th className="pb-2">Mean CSAD</th>
                        <th className="pb-2">Mean CSSD</th>
                        <th className="pb-2">Mean Return</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectorSummaries.map((s) => (
                        <tr key={s.sector} className="border-b border-hbdBorder/40 last:border-0">
                          <td className="py-2 font-medium text-white">{s.sector}</td>
                          <td className="py-2 font-mono">{s.n_stocks}</td>
                          <td className="py-2 font-mono">{formatNum(s.mean_csad, 5)}</td>
                          <td className="py-2 font-mono">{formatNum(s.mean_cssd, 5)}</td>
                          <td className="py-2 font-mono">{formatPct(s.mean_return, 3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
