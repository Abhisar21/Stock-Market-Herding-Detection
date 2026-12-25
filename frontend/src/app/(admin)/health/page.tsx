'use client';

import React from 'react';
import Link from 'next/link';
import { UnavailableNotice } from '@/components/ui/ApiState';

export default function SystemHealth() {
  return (
    <div className="space-y-4">
      <UnavailableNotice
        title="Admin Telemetry Unavailable"
        description="Host CPU/RAM/GPU telemetry endpoints are not implemented. Real Flask API and dataset availability can be viewed on System Status."
      />
      <Link
        href="/system-status"
        className="inline-block bg-hbdIndigo hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
      >
        View Backend Health
      </Link>
    </div>
  );
}
