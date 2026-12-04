import type { Metadata } from "next";
import { type ReactNode } from "react";
import { DemoRibbon } from "@/components/demo-ribbon";
import { PublicChrome } from "@/components/public-chrome";
import { DEFAULT_SITE_CONFIG } from "@/components/templates/personal-brand/shared/site-config";
import { getSiteUrl } from "@/lib/site-url";
import { INTL_LOCALE } from "@/lib/i18n/config";
import { getDictionary, getLocale } from "@/lib/i18n/server";

const c = DEFAULT_SITE_CONFIG;

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getDictionary(), getLocale()]);
  const baseUrl = getSiteUrl();
  const title = `${c.brandName} · ${t.meta.tagline}`;
  return {
    title: { default: title, template: `%s · ${c.brandName}` },
    description: t.meta.appDescription,
    applicationName: c.brandName,
    authors: [{ name: c.ownerName }],
    metadataBase: new URL(baseUrl),
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: c.brandName,
      title,
      description: t.meta.appDescription,
      url: baseUrl,
      locale: INTL_LOCALE[locale] === "id-ID" ? "id_ID" : "en_US",
    },
    twitter: { card: "summary_large_image", site: c.twitter, creator: c.twitter },
  };
}

export const viewport = { themeColor: c.themeColor };

// No StoreProvider here: its queries are admin-only and fail for signed-out
// visitors. Public pages read only public queries (e.g. settings.get).
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicChrome>{children}</PublicChrome>
      <DemoRibbon />
    </>
  );
}
