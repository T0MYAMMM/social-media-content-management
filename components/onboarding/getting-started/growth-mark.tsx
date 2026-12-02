import { BloomGlyph, BudGlyph, SeedGlyph, SproutGlyph } from "@/components/shared/stage-glyph";
import type { Growth } from "@/lib/onboarding/get-started";
import { cn } from "@/lib/utils";

const GLYPH = { seed: SeedGlyph, sprout: SproutGlyph, bud: BudGlyph, bloom: BloomGlyph } as const;

/**
 * The Seed to Bloom motif as a progress mark: the plant grows as checklist
 * steps get done. Decorative; the "3 of 7 done" text carries the meaning.
 */
export function GrowthMark({ growth, className }: { growth: Growth; className?: string }) {
  const Glyph = GLYPH[growth];
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-12 shrink-0 place-items-center rounded-md border border-border bg-card",
        growth === "bloom" ? "text-success-mark" : "text-accent-ink",
        className,
      )}
    >
      <Glyph size={28} />
    </span>
  );
}
