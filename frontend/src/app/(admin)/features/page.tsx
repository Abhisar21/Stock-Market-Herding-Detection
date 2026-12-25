'use client';

import React from 'react';
import Link from 'next/link';
import { UnavailableNotice } from '@/components/ui/ApiState';

export default function FeatureManagement() {
  return (
    <div className="space-y-4">
      <UnavailableNotice
        title="Admin Feature Management Unavailable"
        description="Dynamic feature toggling is not implemented. You can inspect the 11 active engineered feature definitions on the System Status page."
      />
      <Link
        href="/system-status"
        className="inline-block bg-hbdIndigo hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
      >
        View Feature Definitions
      </Link>
    </div>
  );
}
