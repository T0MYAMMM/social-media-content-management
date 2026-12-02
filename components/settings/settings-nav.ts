import { AtSign, Bell, Building2, MonitorSmartphone, TriangleAlert, UserRound, UsersRound } from "lucide-react";
import type { Capability } from "@/hooks/use-me";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { IconComponent } from "@/components/templates/_shared/types/common";

/** Root of the settings area (opened from the account menu). */
export const SETTINGS_BASE = "/dashboard/admin/account";

/** Instagram and Threads connections (formerly /dashboard/admin/accounts). */
export const SETTINGS_SOCIAL = `${SETTINGS_BASE}/social`;

/** Members, invites and roles (admin+). */
export const SETTINGS_USERS = `${SETTINGS_BASE}/users`;

/** Workspace identity and Copilot settings (admin+). */
export const SETTINGS_WORKSPACE = `${SETTINGS_BASE}/workspace`;

export type SettingsSectionId = keyof Dictionary["settingsArea"]["nav"];

export type SettingsNavItem = {
  id: SettingsSectionId;
  href: string;
  icon: IconComponent;
  /** Shown only to members whose role grants this capability. */
  cap?: Capability;
};

/** Sections in menu order. Log out is rendered separately at the end. */
export const SETTINGS_NAV: SettingsNavItem[] = [
  { id: "account", href: SETTINGS_BASE, icon: UserRound },
  { id: "social", href: SETTINGS_SOCIAL, icon: AtSign },
  { id: "users", href: SETTINGS_USERS, icon: UsersRound, cap: "manageMembers" },
  { id: "workspace", href: SETTINGS_WORKSPACE, icon: Building2, cap: "manageWorkspace" },
  { id: "sessions", href: `${SETTINGS_BASE}/sessions`, icon: MonitorSmartphone },
  { id: "notifications", href: `${SETTINGS_BASE}/notifications`, icon: Bell },
  { id: "danger", href: `${SETTINGS_BASE}/danger`, icon: TriangleAlert, cap: "manageWorkspace" },
];
