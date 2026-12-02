import type { Metadata } from "next";
import { SetupHealth } from "@/components/setup/setup-health";
import { getDictionary } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return {
    title: t.meta.setupTitle,
    description: t.meta.setupDescription,
    robots: { index: false, follow: false },
  };
}

export default function Page() {
  return <SetupHealth />;
}
