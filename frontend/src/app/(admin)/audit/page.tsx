'use client';

import React from 'react';
import { UnavailableNotice } from '@/components/ui/ApiState';

export default function AuditLogs() {
  return (
    <UnavailableNotice
      title="Admin Audit Logs Unavailable"
      description="Audit logging and authentication event tracking are not implemented in Modules 1–4. Placeholder audit entries have been removed."
    />
  );
}
