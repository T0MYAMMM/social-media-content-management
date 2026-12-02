"use client";

import * as React from "react";
import { PageTitle } from "@/components/shared/page-title";
import { useT } from "@/lib/i18n/provider";

/**
 * The settings area's page frame: title and the open section. The section
 * menu lives in the settings sidebar, which replaces the app navigation on
 * these routes (see `SettingsSidebar`).
 */
export function SettingsLayout({ children }: { children: React.ReactNode }) {
  const s = useT().settingsArea;
  return (
    <div className="space-y-6">
      <PageTitle>{s.title}</PageTitle>
      <div className="min-w-0 max-w-3xl">{children}</div>
    </div>
  );
}
