import type { MetadataRoute } from "next";
import { TEMPLATE_SLUG } from "@/components/templates/personal-brand/shared/site-config";
import { buildTemplatePaths } from "@/components/templates/_shared/config/template-paths";
import { getSiteUrl } from "@/lib/site-url";

const PUBLIC_BASE = buildTemplatePaths(TEMPLATE_SLUG).publicBase;

/** Public pages only; /dashboard is disallowed in robots.ts. */
const PAGES = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const root = getSiteUrl();
  const lastModified = new Date();
  return PAGES.map((p) => ({
    url: `${root}${PUBLIC_BASE}${p.path}`,
    lastModified,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
