'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Activity, LineChart, BarChart3, PieChart, Volume2,
  History, BrainCircuit, Network, ServerCog, Sparkles
} from 'lucide-react';

export default function UserLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const navItems = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Herding Monitor', href: '/herding-monitor', icon: Activity },
    { name: 'Market Analysis', href: '/market-analysis', icon: LineChart },
    { name: 'Dispersion Analysis', href: '/dispersion-analysis', icon: BarChart3 },
    { name: 'Sector Analysis', href: '/sector-analysis', icon: PieChart },
    { name: 'Volume & Liquidity', href: '/volume-liquidity', icon: Volume2 },
    { name: 'Historical Events', href: '/historical-events', icon: History },
    { name: 'SHAP Explainability', href: '/shap-explainability', icon: BrainCircuit },
    { name: 'Graph Analytics', href: '/graph-analytics', icon: Network },
    { name: 'AI Analyst', href: '/ai-analyst', icon: Sparkles },
    { name: 'System Status', href: '/system-status', icon: ServerCog },
  ];

  return (
    <div className="min-h-screen flex bg-hbdDark text-white">
      {/* Sidebar */}
      <aside className="w-64 border-r border-hbdBorder flex flex-col justify-between p-4 flex-shrink-0 glass-panel">
        <div>
          <Link href="/" className="text-2xl font-extrabold font-mono tracking-tighter mb-8 px-2 flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-hbdIndigo flex items-center justify-center">
              <span className="text-white text-sm">H</span>
            </div>
            HBD
          </Link>
          <nav className="space-y-1">
            {navItems.map((item, idx) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={idx}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-hbdIndigo text-white shadow-glowIndigo'
                      : 'text-slate-400 hover:text-white hover:bg-hbdCard'
                  }`}
                >
                  <item.icon size={18} />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Research Workspace Badge */}
        <div className="bg-hbdCard p-3 rounded-xl border border-hbdBorder flex items-center gap-3 mt-4">
          <div className="w-8 h-8 rounded-full bg-hbdIndigo flex items-center justify-center font-bold text-xs shadow-inner">
            S&amp;P
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-200">Research Portal</div>
            <div className="text-xs text-slate-400 font-medium">S&amp;P 500 Dataset</div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Topbar */}
        <header className="px-6 py-4 border-b border-hbdBorder flex justify-between items-center glass-topbar">
          <div>
            <div className="text-lg font-semibold text-slate-200">
              Stock Market Herding Behavior Detector
            </div>
            <p className="text-sm text-slate-400 mt-0.5">
              Equal-weighted S&amp;P 500 dispersion regimes and Chang–Cheng–Khorana CSAD analysis.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/system-status"
              className="bg-hbdCard border border-hbdBorder text-xs text-slate-300 px-3 py-1.5 rounded-lg hover:bg-hbdBorder transition-colors"
            >
              System Status
            </Link>
          </div>
        </header>

        {/* Children wrapper */}
        <main className="flex-1 overflow-y-auto flex flex-col">
          <div className="p-6 space-y-6 flex-1">{children}</div>
          <p className="text-center text-xs text-slate-500 py-4 px-4">
            Disclaimer: This academic system detects dispersion regimes and evaluates statistical herding evidence using historical S&amp;P 500 data. It does not provide investment advice.
          </p>
        </main>
      </div>
    </div>
  );
}
