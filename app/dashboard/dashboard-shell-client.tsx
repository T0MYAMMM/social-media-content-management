"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { DashboardShell } from "@/components/templates/_shared/ui/dashboard-shell";
import { SettingsSidebar, isSettingsPath } from "@/components/settings/settings-sidebar";
import { useStore } from "@/components/templates/personal-brand/shared/store";
import { DEFAULT_SITE_CONFIG } from "@/components/templates/personal-brand/shared/site-config";
import {
  ADMIN_PANEL_BASE,
  OWNER_USER,
  buildAdminNav,
} from "@/components/templates/personal-brand/shared/nav-config";
import { useT } from "@/lib/i18n/provider";
import { openIdeas } from "@/lib/idea-counts";
import { TourProvider } from "@/components/onboarding/tour/provider";
import { HelpMenu } from "@/components/help/help-menu";

export function DashboardShellClient({ children }: { children: ReactNode }) {
  const { state } = useStore();
  const me = useQuery(api.users.currentUser);
  const settings = useQuery(api.settings.get);
  const t = useT();
  const pathname = usePathname() ?? "";
  // Inbox and Ideation are paged, so their badges come from count queries.
  const unread = useQuery(api.interactions.unreadSummary);
  const ideaCounts = useQuery(api.ideas.counts);
  // Content is not loaded in full either (Pipeline and Calendar read it per view).
  const contentCounts = useQuery(api.contentViews.navCounts);
  const primaryNavGroups = buildAdminNav(state, t, {
    showAdminPanel: !!me?.capabilities.manageWorkspace,
    badges: {
      unread,
      openIdeas: ideaCounts && openIdeas(ideaCounts),
      inProduction: contentCounts?.production,
      scheduled: contentCounts?.scheduled,
    },
  });

  // Real signed-in admin (falls back to the template default before load).
  const user = me
    ? {
        name: me.name || me.email || "Admin",
        email: me.email ?? undefined,
        role: me.role,
        initials: me.initials,
      }
    : OWNER_USER;

  // Owner branding in the sidebar/topbar (brand name from onboarding settings).
  const brand = settings?.siteName
    ? {
        ...DEFAULT_SITE_CONFIG,
        brandName: settings.siteName,
        brandLetter: settings.siteName.charAt(0).toUpperCase() || DEFAULT_SITE_CONFIG.brandLetter,
      }
    : DEFAULT_SITE_CONFIG;

  // Settings routes swap the app navigation for the settings sidebar.
  const sidebar = isSettingsPath(pathname) ? (
    <SettingsSidebar brand={brand} appLabel={t.shell.appLabel} homeHref={ADMIN_PANEL_BASE} user={user} />
  ) : undefined;

  return (
    <TourProvider>
      <DashboardShell
        brand={brand}
        appLabel={t.shell.appLabel}
        homeHref={ADMIN_PANEL_BASE}
        primaryNavGroups={primaryNavGroups}
        user={user}
        searchPlaceholder={t.shell.searchPlaceholder}
        topbarActions={<HelpMenu />}
        sidebar={sidebar}
      >
        {children}
      </DashboardShell>
    </TourProvider>
  );
}
