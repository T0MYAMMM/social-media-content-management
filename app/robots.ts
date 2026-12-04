import type { MetadataRoute } from "next";
import { TEMPLATE_SLUG } from "@/components/templates/personal-brand/shared/site-config";
import { getSiteUrl } from "@/lib/site-url";
import { buildTemplatePaths } from "@/components/templates/_shared/config/template-paths";

export default function robots(): MetadataRoute.Robots {
  const paths = buildTemplatePaths(TEMPLATE_SLUG);
  return {
    rules: [{ userAgent: "*", allow: paths.publicBase, disallow: paths.dashboardBase }],
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
