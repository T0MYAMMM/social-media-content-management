"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { useCan } from "@/hooks/use-me";
import { useT } from "@/lib/i18n/provider";

/**
 * First-run helper shown on the dashboard when the site is still empty. Lets a
 * non-technical owner load sample content with one click — no CLI / `convex run`.
 * Disappears once content exists.
 */
export function SetupBanner() {
  const setup = useQuery(api.setup.status);
  const seedSample = useMutation(api.seed.seedSample);
  // Loading sample content is an admin task (seed:seedSample needs admin).
  const canSeed = useCan("manageWorkspace");
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const t = useT();

  if (!setup || setup.seeded || done || !canSeed) return null;

  async function fill() {
    setBusy(true);
    try {
      await seedSample();
      setDone(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-lg border border-brand/30 bg-brand/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Sparkles className="mt-0.5 size-5 shrink-0 text-brand" />
        <div>
          <p className="text-sm font-medium">{t.setupBanner.title}</p>
          <p className="text-xs text-muted-foreground">
            {t.setupBanner.body}{" "}
            <Link href="/setup" className="text-brand underline underline-offset-2">
              {t.setupBanner.statusLink}
            </Link>
          </p>
        </div>
      </div>
      <Button onClick={fill} disabled={busy} className="shrink-0">
        {busy ? <Loader2 className="size-4 animate-spin" /> : t.setupBanner.fill}
      </Button>
    </div>
  );
}
