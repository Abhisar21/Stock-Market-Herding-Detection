'use client';

import React from 'react';
import { UnavailableNotice } from '@/components/ui/ApiState';

export default function UsersManagement() {
  return (
    <UnavailableNotice
      title="User Management Unavailable"
      description="Authentication and user-account management are out of scope for Modules 1–4. Placeholder user records have been removed."
    />
  );
}
