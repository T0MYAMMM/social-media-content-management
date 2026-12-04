import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { getDictionary } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { legal } = await getDictionary();
  return {
    title: legal.privacy.meta.title,
    description: legal.privacy.meta.description,
    alternates: { canonical: "/privacy" },
    openGraph: { url: "/privacy", title: legal.privacy.meta.title, description: legal.privacy.meta.description },
  };
}

export default async function PrivacyPage() {
  const { legal } = await getDictionary();
  const page = legal.privacy;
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
