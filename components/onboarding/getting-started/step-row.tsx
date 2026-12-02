"use client";

import Link from "next/link";
import { AtSign, Building2, CalendarDays, Check, Compass, Lightbulb, Palette, PenLine, Sparkles, UserPlus } from "lucide-react";
import type { StepId } from "@/convex/lib/onboarding";
import { BudGlyph, SeedGlyph, SproutGlyph } from "@/components/shared/stage-glyph";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

type IconType = React.ComponentType<{ className?: string }>;

// Content steps reuse the stage glyphs (idea = seed, draft = sprout,
// scheduled = bud), so the checklist speaks the same visual language as Pipeline.
const ICONS: Record<StepId, IconType> = {
  workspace: Building2,
  brand: Palette,
  account: AtSign,
  ai: Sparkles,
  team: UserPlus,
  idea: ({ className }) => <SeedGlyph className={className} />,
  draft: ({ className }) => <SproutGlyph className={className} />,
  scheduled: ({ className }) => <BudGlyph className={className} />,
  tour: Compass,
  tourIdeas: Lightbulb,
  tourStudio: PenLine,
  tourCalendar: CalendarDays,
};

/**
 * One checklist step: icon, title, one-line description and either a done
 * check or the call to action. The first open step gets the solid button.
 */
export function StepRow({
  id,
  done,
  href,
  primary,
  onAction,
}: {
  id: StepId;
  done: boolean;
  href: string;
  primary: boolean;
  /** Runs instead of following `href` (the tour steps). */
  onAction?: () => void;
}) {
  const t = useT();
  const copy = t.getStarted.steps[id];
  const Icon = done ? Check : ICONS[id];
  const variant = primary ? "default" : "outline";
  return (
    <li
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 px-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-5",
        // Done steps shrink to a single line so the open ones stand out.
        done ? "py-2.5" : "py-3.5",
        primary && "bg-surface-2/60",
      )}
    >
      <span
        className={cn(
          "grid place-items-center rounded-md",
          done ? "mx-1 size-7 bg-success-tint text-success-ink" : "size-9 border border-border bg-card text-accent-ink",
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className={cn("text-sm font-semibold", done && "font-medium text-muted-foreground")}>
          {copy.title}
          {done && <span className="sr-only">: {t.getStarted.done}</span>}
        </p>
        {!done && <p className="text-sm text-muted-foreground">{copy.body}</p>}
      </div>
      {done ? (
        <span className="hidden text-xs font-semibold text-success-text sm:block" aria-hidden>
          {t.getStarted.done}
        </span>
      ) : onAction ? (
        <Button size="sm" variant={variant} onClick={onAction} className="col-start-2 justify-self-start sm:col-start-3">
          {copy.cta}
        </Button>
      ) : (
        <Button size="sm" variant={variant} asChild className="col-start-2 justify-self-start sm:col-start-3">
          <Link href={href}>{copy.cta}</Link>
        </Button>
      )}
    </li>
  );
}
