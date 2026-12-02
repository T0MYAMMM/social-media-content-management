import {
  Activity,
  Bot,
  History,
  Plug,
  Webhook,
} from "lucide-react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { AdminNavItem, IconComponent } from "../types/common";

/**
 * BG-wave — operational features that live in the Admin Panel group
 * of the sidebar. Distinct from CMS (Pages group) and Domain Features
 * (template-specific business entities). These blocks are CROSS-TEMPLATE
 * — every website-template ships the same Admin Panel feature set so
 * operators have a consistent admin surface regardless of the
 * underlying template.
 *
 * Each block is a route stub today; BH-wave wires real implementations
 * (sync from notion-page-clone / superspace slices).
 */
export type FeatureBlockKey = keyof Dictionary["adminPanel"]["blocks"];

export type FeatureBlock = {
  id: string;
  /** Dictionary key for the label and description (adminPanel.blocks). */
  key: FeatureBlockKey;
  /** URL segment under /dashboard/admin/admin-panel/ */
  segment: string;
  icon: IconComponent;
  /** Future: which rr slice powers this block (for /rr lift) */
  poweredBy?: string;
};

export const ADMIN_PANEL_BLOCKS: FeatureBlock[] = [
  {
    id: "ai-config",
    key: "aiConfig",
    segment: "ai-config",
    icon: Bot,
  },
  {
    id: "analytics",
    key: "analytics",
    segment: "analytics",
    icon: Activity,
  },
  {
    id: "integrations",
    key: "integrations",
    segment: "integrations",
    icon: Plug,
  },
  {
    id: "audit-log",
    key: "auditLog",
    segment: "audit-log",
    icon: History,
    poweredBy: "audit-log",
  },
  {
    id: "webhooks",
    key: "webhooks",
    segment: "webhooks",
    icon: Webhook,
  },
];

/** Root of the Admin Panel routes (mirrors SETTINGS_BASE in settings-nav.ts). */
export const ADMIN_PANEL_PATH = "/dashboard/admin/admin-panel";

/** Copilot model settings, provider keys and AI usage. */
export const AI_CONFIG_HREF = `${ADMIN_PANEL_PATH}/ai-config`;

/** Instagram, Threads and Google app keys (admin+). */
export const INTEGRATIONS_HREF = `${ADMIN_PANEL_PATH}/integrations`;

/**
 * Build the Admin Panel sidebar items from the registry, prefixed with
 * the template's admin base. Called inside each template's
 * `buildAdminNav` so all 8 templates share the exact same Admin Panel
 * group composition.
 */
export function buildAdminPanelNav(adminBase: string, t: Dictionary): AdminNavItem[] {
  const base = `${adminBase}/admin-panel`;
  return ADMIN_PANEL_BLOCKS.map((b) => ({
    id: `admin-panel-${b.id}`,
    label: t.adminPanel.blocks[b.key].label,
    href: `${base}/${b.segment}`,
    icon: b.icon,
    count: null,
  }));
}
