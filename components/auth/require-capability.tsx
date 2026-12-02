"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMe, type Capability } from "@/hooks/use-me";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";

/**
 * Renders `children` only for members whose role grants `cap`. Others see why
 * the page is closed and a way back, instead of a page of failing controls.
 * The server enforces the same rule on every call.
 */
export function RequireCapability({
  cap,
  children,
  backHref = "/dashboard/admin",
  headingLevel = 1,
}: {
  cap: Capability;
  children: React.ReactNode;
  backHref?: string;
  /** 2 inside an area that already has its own h1 (Settings). */
  headingLevel?: 1 | 2;
}) {
  const me = useMe();
  const t = useT();
  if (me === undefined) {
    return (
      <div role="status" className="grid min-h-48 place-items-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-hidden />
        <span className="sr-only">{t.common.loading}</span>
      </div>
    );
  }
  if (me?.capabilities[cap]) return <>{children}</>;
  const r = t.readOnly;
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <ShieldOff className="size-6 text-muted-foreground" aria-hidden />
      <Heading className="text-xl font-semibold">{r.noAccessTitle}</Heading>
      <p className="text-sm text-muted-foreground">
        {fmt(r.noAccessBody, { role: me ? t.roles[me.role] : "" })}
      </p>
      <Button asChild variant="outline">
        <Link href={backHref}>{r.backToPulse}</Link>
      </Button>
    </div>
  );
}
