"use client";

import { useT } from "@/lib/i18n/provider";
import * as React from "react";
import { Bell, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminSidebarMobileTrigger } from "./admin-sidebar";
import { ThemeMenu } from "./theme-menu";
import type { AdminNavItem, Brand, User } from "../types/common";

/**
 * Shared admin topbar: search, actions slot, theme menu and notifications.
 *
 * Per-template: pass `actions` slot for things like "New post", "Reset demo",
 * profile menu. The bell only shows when there is something to see
 * (`notifCount` > 0); nothing feeds it yet, so it stays hidden.
 */
export function AdminTopbar({
  searchPlaceholder,
  notifCount = 0,
  actions,
  // Sidebar trigger props (passes through to mobile sheet)
  brand,
  appLabel,
  homeHref,
  primaryNav,
  settingsNav,
  user,
}: {
  searchPlaceholder?: string;
  notifCount?: number;
  actions?: React.ReactNode;
  brand: Pick<Brand, "brandLetter" | "brandName">;
  appLabel: string;
  homeHref: string;
  primaryNav: AdminNavItem[];
  settingsNav?: AdminNavItem[];
  user: User;
}) {
  const t = useT();
  return (
    <header className="flex h-14 items-center gap-2 border-b border-border/60 bg-background px-4">
      <AdminSidebarMobileTrigger
        brand={brand}
        appLabel={appLabel}
        homeHref={homeHref}
        primaryNav={primaryNav}
        settingsNav={settingsNav}
        user={user}
      />
      <div className="relative max-w-md flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input placeholder={searchPlaceholder ?? t.common.search} aria-label={searchPlaceholder ?? t.common.search} className="pl-8" />
      </div>
      <div className="ml-auto flex items-center gap-1.5">
        {actions}
        <ThemeMenu />
        {notifCount > 0 ? (
          <Button size="icon" variant="ghost" className="relative size-11" aria-label={t.shell.notifications}>
            <Bell className="size-4" />
            <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-warning-tint px-1 text-xs font-semibold text-warning-ink">
              {notifCount}
            </span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
