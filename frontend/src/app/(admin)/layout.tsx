'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Users, Boxes, GitBranch,
  SlidersHorizontal, HeartPulse, Bell, ScrollText
} from 'lucide-react';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const navItems = [
    { name: 'Overview', href: '/admin', icon: LayoutDashboard },
    { name: 'Users', href: '/users', icon: Users },
    { name: 'Models', href: '/models', icon: Boxes },
    { name: 'Data Pipeline', href: '/pipeline', icon: GitBranch },
    { name: 'Feature Management', href: '/features', icon: SlidersHorizontal },
    { name: 'System Health', href: '/health', icon: HeartPulse },
    { name: 'Alerts', href: '/alerts', icon: Bell },
    { name: 'Audit Logs', href: '/audit', icon: ScrollText },
  ];

  return (
    <div className="min-h-screen flex bg-hbdDark text-white">
      {/* Sidebar */}
      <aside className="w-64 border-r border-hbdBorder flex flex-col justify-between p-4 flex-shrink-0 glass-panel">
        <div>
          <div className="text-2xl font-extrabold font-mono tracking-tighter mb-8 px-2 flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-hbdIndigo flex items-center justify-center">
              <span className="text-white text-sm">H</span>
            </div>
            HBD Admin
          </div>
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

        {/* User Profile */}
        <div className="bg-hbdCard p-3 rounded-xl border border-hbdBorder flex items-center gap-3 mt-4">
          <div className="w-8 h-8 rounded-full bg-hbdIndigo flex items-center justify-center font-bold text-sm shadow-inner">
            A
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-200">Admin User</div>
            <div className="text-xs text-slate-400 font-medium">Super Administrator</div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Topbar */}
        <header className="px-6 py-4 border-b border-hbdBorder flex justify-between items-center glass-topbar">
          <div className="text-lg font-semibold text-slate-200">Welcome back, Admin! 👑</div>

          <div className="flex items-center gap-4">
            <div className="bg-hbdCard px-3 py-1.5 rounded-lg border border-hbdBorder text-sm text-slate-300 font-medium">
              May 17 - May 23, 2025
            </div>

            <div className="relative cursor-pointer text-slate-300 hover:text-white transition-colors">
              <Bell size={20} />
              <div className="absolute -top-1 -right-1 bg-hbdRed text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center">
                1
              </div>
            </div>
          </div>
        </header>

        {/* Children wrapper */}
        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
