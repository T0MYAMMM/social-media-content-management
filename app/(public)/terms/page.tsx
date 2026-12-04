import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { getDictionary } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { legal } = await getDictionary();
  return {
    title: legal.terms.meta.title,
    description: legal.terms.meta.description,
    alternates: { canonical: "/terms" },
    openGraph: { url: "/terms", title: legal.terms.meta.title, description: legal.terms.meta.description },
  };
}

export default async function TermsPage() {
  const { legal } = await getDictionary();
  const page = legal.terms;
  return (
    <LegalPage
      title={page.title}
      intro={page.intro}
      updatedLabel={legal.common.lastUpdatedLabel}
      updated={legal.common.lastUpdated}
      sections={page.sections}
    />
  );
}
