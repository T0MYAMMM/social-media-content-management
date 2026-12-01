import * as React from "react";

import { cn } from "@/lib/utils";

// Literal class names so Tailwind generates them (tokens in globals.css).
const PILLAR_DOTS = [
  "bg-pillar-1",
  "bg-pillar-2",
  "bg-pillar-3",
  "bg-pillar-4",
  "bg-pillar-5",
  "bg-pillar-6",
  "bg-pillar-7",
  "bg-pillar-8",
] as const;

/** Dot colour for the pillar at `index` in the brand's pillar list (8 hues, then repeats). */
export const pillarDot = (index: number): string => PILLAR_DOTS[index % PILLAR_DOTS.length];

/**
 * A content pillar: a coloured dot plus its name, never a fill (DESIGN.md).
 * The name always carries the meaning; the dot only helps scanning.
 */
export function PillarLabel({
  name,
  index,
  className,
  children,
}: {
  name: string;
  index: number;
  className?: string;
  /** Optional trailing control, such as a remove button. */
  children?: React.ReactNode;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm text-foreground", className)}>
      <span aria-hidden className={cn("size-3 shrink-0 rounded-full", pillarDot(index))} />
      {name}
      {children}
    </span>
  );
}
