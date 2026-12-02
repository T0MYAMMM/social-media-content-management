"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthActions } from "@convex-dev/auth/react";
import { ArrowLeft, LogOut } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { BrandHeader } from "@/components/templates/_shared/ui/admin-sidebar";
import type { Brand, User } from "@/components/templates/_shared/types/common";
import { useMe } from "@/hooks/use-me";
import { useT } from "@/lib/i18n/provider";
import { SETTINGS_BASE, SETTINGS_NAV } from "./settings-nav";

type SettingsSidebarProps = {
  brand: Pick<Brand, "brandLetter" | "brandName">;
  appLabel: string;
  /** Where the brand block and "Back to app" go. */
  homeHref: string;
  user: User;
};

/** True for every route that belongs to the settings area. */
export function isSettingsPath(pathname: string): boolean {
  return pathname === SETTINGS_BASE || pathname.startsWith(`${SETTINGS_BASE}/`);
}

/**
 * The sidebar on settings routes. It replaces the app navigation (it never
 * sits next to it): workspace header, a way back to the app, the settings
 * sections the member's role can use, then Log out and who is signed in.
 * Same shadcn `Sidebar` as the app nav, so the top-bar toggle, the icon rail
 * and the mobile sheet behave the same.
 */
export function SettingsSidebar({ brand, appLabel, homeHref, user }: SettingsSidebarProps) {
  const pathname = usePathname() ?? "";
  const { signOut } = useAuthActions();
  const me = useMe();
  const t = useT();
  const s = t.settingsArea;
  const items = SETTINGS_NAV.filter((item) => !item.cap || !!me?.capabilities[item.cap]);
  const isActive = (href: string) =>
    href === SETTINGS_BASE ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Sidebar collapsible="icon" className="border-r border-border/60">
      <SidebarHeader>
        <BrandHeader brand={brand} appLabel={appLabel} homeHref={homeHref} />
      </SidebarHeader>
      <SidebarSeparator />
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip={s.backToApp} className="text-muted-foreground">
                  <Link href={homeHref}>
                    <ArrowLeft className="size-4" />
                    <span>{s.backToApp}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <nav aria-label={s.menuLabel}>
          <SidebarGroup>
            <SidebarGroupLabel>{s.title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {items.map((item) => {
                  const active = isActive(item.href);
                  const Icon = item.icon;
                  const label = s.nav[item.id];
                  return (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton asChild isActive={active} tooltip={label}>
                        <Link href={item.href} aria-current={active ? "page" : undefined}>
                          <Icon className="size-4" />
                          <span>{label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarSeparator />
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip={s.nav.logOut} onClick={() => void signOut()}>
              <LogOut className="size-4" />
              <span>{s.nav.logOut}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {/* Who is signed in. Plain text here: its menu (settings, sign out)
            would repeat the links above. */}
        <div className="flex min-h-12 items-center gap-2 rounded-md px-2 py-1.5 text-sm group-data-[collapsible=icon]:p-0">
          <Avatar className="size-8 rounded-lg">
            <AvatarFallback className="rounded-lg text-xs font-medium">{user.initials}</AvatarFallback>
          </Avatar>
          <div className="grid min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-medium">{user.name}</span>
            <span className="truncate text-xs text-muted-foreground">{user.email ?? user.role}</span>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
