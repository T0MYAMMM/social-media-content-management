import Link from "next/link";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { PageTitle } from "@/components/shared/page-title";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";
import { HELP_BASE } from "@/lib/onboarding/help";

/** An unknown help article: stays inside the dashboard shell with a way back to Help. */
export default async function HelpNotFound() {
  const t = await getDictionary();
  const n = t.help.notFound;
  return (
    <div className="reveal mx-auto flex max-w-xl flex-col items-center gap-4 py-12 text-center">
      <span
        aria-hidden
        className="grid size-14 place-items-center rounded-leaf bg-surface-2 text-stage-ideation-mark"
      >
        <FileQuestion className="size-6" />
      </span>
      <PageTitle className="text-balance">{n.title}</PageTitle>
      <p className="max-w-md text-sm text-muted-foreground">{n.body}</p>
      <Button asChild className="mt-2">
        <Link href={HELP_BASE}>
          <ArrowLeft aria-hidden />
          {n.back}
        </Link>
      </Button>
    </div>
  );
}
