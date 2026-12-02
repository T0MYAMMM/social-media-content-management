"use client";

import { useT } from "@/lib/i18n/provider";
import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SidebarInset, SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { AdminSidebar } from "./admin-sidebar";
import { AdminTopbar } from "./admin-topbar";
import type { AdminNavGroup, AdminNavItem, Brand, User } from "../types/common";

/**
 * Simple-archetype dashboard shell mounted under
 * `/preview/<template>/dashboard/admin/`. Single sidebar, no workspace
 * switcher, no secondary sidebar. Used by every template whose admin
 * surface is just CMS work (Pages, Posts, …).
 *
 * Templates with multi-workspace context OR many non-CMS surfaces
 * (e.g. notion-page-clone-os) should opt into `DashboardShellAdvanced`
 * once BE-wave ships it (three-column layout + workspace switcher +
 * secondary sidebar). See docs/architecture/dashboard-vision.md.
 */
export function DashboardShell({
  brand,
  appLabel,
  homeHref,
  primaryNav,
  primaryNavGroups,
  settingsNav,
  user,
  searchPlaceholder,
  notifCount,
  topbarActions,
  sidebar,
  children,
}: {
  brand: Brand;
  appLabel: string;
  homeHref: string;
  /** Flat legacy nav (renders as one "Workspace" group). */
  primaryNav?: AdminNavItem[];
  /** Grouped nav (Pages / Features / etc). Takes precedence when set. */
  primaryNavGroups?: AdminNavGroup[];
  settingsNav?: AdminNavItem[];
  user: User;
  searchPlaceholder?: string;
  notifCount?: number;
  topbarActions?: ReactNode;
  /** Replaces the app navigation sidebar (e.g. the settings sidebar). */
  sidebar?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  // Topbar needs a flat list for the mobile sheet — flatten groups when present.
  const topbarNav: AdminNavItem[] =
    primaryNavGroups?.flatMap((g) => g.items) ?? primaryNav ?? [];
  return (
    <SidebarProvider defaultOpen>
      {/* First focus stop: skips the sidebar and top bar (about 20 stops). */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-md focus:bg-card focus:px-4 focus:text-sm focus:font-semibold focus:text-foreground focus:shadow-overlay"
      >
        {t.shell.skipToContent}
      </a>
      <CloseMobileSidebarOnNavigate />
      {sidebar ?? (
        <AdminSidebar
          brand={brand}
          appLabel={appLabel}
          homeHref={homeHref}
          primaryNav={primaryNav}
          primaryNavGroups={primaryNavGroups}
          settingsNav={settingsNav}
          user={user}
        />
      )}
      <SidebarInset className="bg-background text-foreground min-w-0">
        <AdminTopbar
          brand={brand}
          appLabel={appLabel}
          homeHref={homeHref}
          primaryNav={topbarNav}
          settingsNav={settingsNav}
          user={user}
          searchPlaceholder={searchPlaceholder}
          notifCount={notifCount}
          actions={topbarActions}
        />
        <div id="main-content" tabIndex={-1} className="flex-1 overflow-auto p-4 md:p-6 min-w-0 outline-none">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

/**
 * On phones the sidebar is a sheet: close it once a link in it has moved to
 * another page, so the page is not left hidden behind the sheet.
 */
function CloseMobileSidebarOnNavigate() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);
  return null;
}

/** @deprecated use {@link DashboardShell} — kept for AZ-wave migration */
export const AdminShell = DashboardShell;
