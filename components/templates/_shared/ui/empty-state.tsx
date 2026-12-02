import * as React from "react";
import Link from "next/link";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SeedGlyph } from "@/components/shared/stage-glyph";
import { cn } from "@/lib/utils";

/** The action an empty state offers: a link, or a button with a handler. */
export type EmptyStateCta =
  | { label: string; href: string; onClick?: never }
  | { label: string; onClick: () => void; href?: never };

/**
 * The one empty state for lists, boards and panels (DESIGN.md: a single seed
 * inside a leaf-cornered shape).
 *
 * Role aware: pass `canAct={false}` for a member who cannot do the action
 * (a viewer). The CTA is then left out and `hint` takes its place, so the
 * empty screen still says what happens next ("An editor adds ideas here").
 * Without a CTA the hint always shows.
 *
 * `size="compact"` is for a column or a panel; the default is a page section.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  hint,
  cta,
  canAct = true,
  size = "default",
  className,
}: {
  /** Replaces the seed. Use only when the seed would mislead. */
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  /** Shown when there is no action for this person. */
  hint?: string;
  cta?: EmptyStateCta;
  /** False hides the CTA and shows the hint instead (viewers). */
  canAct?: boolean;
  size?: "default" | "compact";
  className?: string;
}) {
  const compact = size === "compact";
  const action = canAct ? cta : undefined;
  const showHint = !!hint && !action;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact
          ? "gap-2 rounded-lg border border-dashed border-line-strong/60 px-3 py-6"
          : "gap-3 rounded-card border border-dashed border-line-strong/60 bg-card/50 px-6 py-10",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid place-items-center bg-surface-2 text-stage-ideation-mark",
          compact ? "size-9 rounded-[14px_4px_14px_4px]" : "size-14 rounded-leaf",
        )}
      >
        {Icon ? <Icon className={compact ? "size-4" : "size-6"} /> : <SeedGlyph size={compact ? 16 : 24} />}
      </span>
      <div className={cn("max-w-sm", compact ? "space-y-0.5" : "space-y-1")}>
        <p className={cn("font-semibold text-foreground", compact ? "text-sm" : "text-base")}>{title}</p>
        {description && (
          <p className={cn("text-muted-foreground", compact ? "text-xs" : "text-sm")}>{description}</p>
        )}
      </div>
      {action &&
        (action.href !== undefined ? (
          <Button asChild size={compact ? "sm" : "default"} variant={compact ? "outline" : "default"}>
            <Link href={action.href}>{action.label}</Link>
          </Button>
        ) : (
          <Button size={compact ? "sm" : "default"} variant={compact ? "outline" : "default"} onClick={action.onClick}>
            {action.label}
          </Button>
        ))}
      {showHint && (
        <p className="inline-flex max-w-sm items-start gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>{hint}</span>
        </p>
      )}
    </div>
  );
}
