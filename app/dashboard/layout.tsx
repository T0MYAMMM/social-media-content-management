import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { StoreProvider } from "@/components/templates/personal-brand/shared/store";
import { DEFAULT_SITE_CONFIG } from "@/components/templates/personal-brand/shared/site-config";
import { AdminGate } from "@/components/admin-gate";
import { DashboardShellClient } from "./dashboard-shell-client";

export const metadata: Metadata = {
  title: { default: `${DEFAULT_SITE_CONFIG.brandName} dashboard`, template: `%s · dashboard` },
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      {/* Store queries are admin-only, so mount it only after the gate authenticates. */}
      <AdminGate>
        <StoreProvider>
          <DashboardShellClient>{children}</DashboardShellClient>
        </StoreProvider>
      </AdminGate>
    </Suspense>
  );
}
