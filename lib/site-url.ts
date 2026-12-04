import { DEFAULT_SITE_CONFIG } from "@/components/templates/personal-brand/shared/site-config";

type Env = Record<string, string | undefined>;

function clean(value: string | undefined): string | null {
  const v = value?.trim().replace(/\/+$/, "");
  return v ? v : null;
}

/**
 * The site's public origin: the Vercel production domain, then
 * NEXT_PUBLIC_SITE_URL, then the template default. No trailing slash.
 */
export function getSiteUrl(env: Env = process.env): string {
  const vercel = clean(env.VERCEL_PROJECT_PRODUCTION_URL);
  if (vercel) return /^https?:\/\//.test(vercel) ? vercel : `https://${vercel}`;
  return clean(env.NEXT_PUBLIC_SITE_URL) ?? DEFAULT_SITE_CONFIG.baseUrl;
}
