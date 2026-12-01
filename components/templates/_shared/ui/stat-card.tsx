"use client";

import * as React from "react";
import Link from "next/link";

/**
 * Dashboard stat card — used by every admin overview.
 * If `href` is provided, the card links; otherwise it's a passive tile.
 */
export function StatCard({
  icon: Icon,
  label,
  value,
  href,
  hint,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  href?: string;
  hint?: string;
}) {
  const inner = (
    <>
      <div className="flex items-center gap-2 text-sm font-semibold">
        {Icon && <Icon className="size-4 text-muted-foreground" />}
        {label}
      </div>
      {/* Big numbers use the display face (DESIGN.md typography). */}
      <p className="mt-1.5 font-display text-3xl font-bold tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </>
  );
  if (href) {
    return (
      <Link href={href} className="group rounded-lg border border-border bg-card p-4 transition hover:border-line-strong hover:bg-accent">
        {inner}
      </Link>
    );
  }
  return <div className="rounded-lg border border-border bg-card p-4">{inner}</div>;
}
