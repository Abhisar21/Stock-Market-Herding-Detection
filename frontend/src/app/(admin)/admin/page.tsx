'use client';

import React from 'react';
import Link from 'next/link';
import { UnavailableNotice } from '@/components/ui/ApiState';

export default function AdminOverview() {
  return (
    <div className="space-y-6">
      <UnavailableNotice
        title="Admin Overview — Prototype / Demo Shell"
        description="Operational admin APIs (user counts, live alerts, audit logs, and pipeline job triggers) are not implemented in Modules 1–4. Fabricated operational metrics have been removed. For real backend health and model evaluation metrics, visit System Status."
      />
      <Link
        href="/system-status"
        className="inline-block bg-hbdIndigo hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
      >
        View Real Backend System Status
      </Link>
    </div>
  );
}
