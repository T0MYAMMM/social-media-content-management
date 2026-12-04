"use client";

import { type ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { SiteShell } from "@/components/templates/_shared/ui/site-shell";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LanguageToggle } from "@/components/language-toggle";
import { DEFAULT_SITE_CONFIG } from "@/components/templates/personal-brand/shared/site-config";
import { PUBLIC_BASE } from "@/components/templates/personal-brand/shared/nav-config";
import type { FooterColumn, NavItem } from "@/components/templates/_shared/types/common";
import { useT } from "@/lib/i18n/provider";

/**
 * Public chrome (nav + footer) with owner branding applied at runtime: the
 * brand name and tagline come from Convex `siteSettings` (set in onboarding or
 * admin Settings), falling back to the template defaults before load.
 */
export function PublicChrome({ children }: { children: ReactNode }) {
  const s = useQuery(api.settings.get);
  const t = useT();
  const l = t.landing;
  const brandName = s?.siteName || DEFAULT_SITE_CONFIG.brandName;
  const brand = {
    ...DEFAULT_SITE_CONFIG,
    brandName,
    description: t.meta.appDescription,
    tagline: t.meta.tagline,
    brandLetter: brandName.charAt(0).toUpperCase() || DEFAULT_SITE_CONFIG.brandLetter,
  };
  const tagline = s?.tagline || l.footer.tagline;

  const navItems: NavItem[] = [
    { label: l.nav.pipeline, href: `${PUBLIC_BASE}/#pipeline` },
    { label: l.nav.copilot, href: `${PUBLIC_BASE}/#copilot` },
    { label: l.nav.analytics, href: `${PUBLIC_BASE}/#analytics` },
    { label: l.nav.pricing, href: `${PUBLIC_BASE}/#pricing` },
  ];
  const footerColumns: FooterColumn[] = [
    { heading: l.footer.product, items: navItems },
    {
      heading: l.footer.legal,
      items: [
        { label: l.footer.privacy, href: "/privacy" },
        { label: l.footer.terms, href: "/terms" },
      ],
    },
  ];

  return (
    <SiteShell
      brand={brand}
      homeHref="/"
      navItems={navItems}
      cta={{ label: l.cta, href: `${PUBLIC_BASE}/dashboard` }}
      navExtras={
        <>
          <LanguageToggle className="hidden md:inline-flex" />
          <ThemeToggle />
        </>
      }
      navMenuExtras={<LanguageToggle showName />}
      footerColumns={footerColumns}
      footerTagline={tagline}
      copyrightHolder={brand.brandName}
    >
      {children}
    </SiteShell>
  );
}
