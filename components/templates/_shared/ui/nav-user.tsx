"use client";

import * as React from "react";
import Link from "next/link";
import { useAuthActions } from "@convex-dev/auth/react";
import { ChevronsUpDown, CircleHelp, ExternalLink, Languages, LogOut, Settings } from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { LOCALES, LOCALE_NAMES, isLocale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";
import type { User } from "../types/common";
import { SETTINGS_BASE } from "@/components/settings/settings-nav";
import { HELP_BASE } from "@/lib/onboarding/help";

/**
 * Sidebar-footer account dropdown (shadcn "nav-user" pattern). Shows the
 * signed-in admin and exposes account actions: the public site, language
 * and, most importantly, sign out. The theme lives in the top bar. Sign-out is reactive: once the
 * session clears, the surrounding <AdminGate> falls back to the login form.
 */
export function NavUser({ user, homeHref }: { user: User; homeHref: string }) {
  const { isMobile } = useSidebar();
  const { signOut } = useAuthActions();
  const { t, locale, setLocale } = useI18n();

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              aria-label={t.userMenu.openMenu}
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-8 rounded-lg">
                {user.email ? <AvatarImage src={undefined} alt={user.name} /> : null}
                <AvatarFallback className="rounded-lg text-xs font-medium">
                  {user.initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {user.email ?? user.role}
                </span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="size-8 rounded-lg">
                  <AvatarFallback className="rounded-lg text-xs font-medium">
                    {user.initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {user.email ?? user.role}
                  </span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href={SETTINGS_BASE}>
                  <Settings className="size-4" />
                  {t.userMenu.settings}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={HELP_BASE}>
                  <CircleHelp className="size-4" />
                  {t.help.userMenuItem}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={homeHref} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" />
                  {t.userMenu.viewSite}
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center gap-2 text-xs text-muted-foreground">
              <Languages className="size-3.5" aria-hidden="true" />
              {t.language.label}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={locale}
              onValueChange={(value) => {
                if (isLocale(value)) setLocale(value);
              }}
            >
              {LOCALES.map((l) => (
                <DropdownMenuRadioItem key={l} value={l} lang={l}>
                  {LOCALE_NAMES[l]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void signOut()} variant="destructive">
              <LogOut className="size-4" />
              {t.userMenu.signOut}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
