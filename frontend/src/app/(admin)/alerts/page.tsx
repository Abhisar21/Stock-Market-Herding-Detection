'use client';

import React from 'react';
import { UnavailableNotice } from '@/components/ui/ApiState';

export default function AlertsManagement() {
  return (
    <UnavailableNotice
      title="Admin Alerts Unavailable"
      description="Alerting rules and notification feeds are not implemented in Modules 1–4. Placeholder alert records have been removed."
    />
  );
}
