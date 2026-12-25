'use client';

import React from 'react';
import Link from 'next/link';
import { UnavailableNotice } from '@/components/ui/ApiState';

export default function ModelsManagement() {
  return (
    <div className="space-y-4">
      <UnavailableNotice
        title="Admin Model Management Unavailable"
        description="Interactive model registration and lifecycle management are not implemented. To inspect the actual K-Means and GMM evaluation metrics from Module 2, visit the System Status page."
      />
      <Link
        href="/system-status"
        className="inline-block bg-hbdIndigo hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
      >
        View Actual Model Metrics
      </Link>
    </div>
  );
}
