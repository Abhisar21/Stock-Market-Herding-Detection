'use client';

import React from 'react';
import { UnavailableNotice } from '@/components/ui/ApiState';

export default function PipelineManagement() {
  return (
    <UnavailableNotice
      title="Admin Pipeline Control Unavailable"
      description="Triggering Module 1 and Module 2 batch pipelines from the web UI is not implemented in this module. Pipelines are executed via the backend CLI."
    />
  );
}
