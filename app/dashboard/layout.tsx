import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { StoreProvider } from "@/components/templates/personal-brand/shared/store";
import { DEFAULT_SITE_CONFIG } from "@/components/templates/personal-brand/shared/site-config";
import { AdminGate } from "@/components/admin-gate";
import { fmt } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n/server";
import { DashboardShellClient } from "./dashboard-shell-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return {
    title: {
      default: fmt(t.meta.dashboardTitle, { brand: DEFAULT_SITE_CONFIG.brandName }),
      template: t.meta.dashboardTemplate,
    },
    robots: { index: false, follow: false },
  };
}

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
