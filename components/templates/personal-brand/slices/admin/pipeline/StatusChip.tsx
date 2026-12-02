import type { Stage } from "@/components/templates/personal-brand/shared/types";
import { StageGlyph } from "@/components/shared/stage-glyph";
import { cn } from "@/lib/utils";
import { stageFill } from "./shared";
import { useT } from "@/lib/i18n/provider";

/**
 * Stage chip: glyph plus stage word on the stage pastel. A label, not a control.
 * `onFill` is for a card that already carries the stage fill: the chip turns into
 * an outline in the card's stage ink instead of repeating the fill.
 */
export function StatusChip({
  stage,
  onFill = false,
  size = "md",
  className,
}: {
  stage: Stage;
  onFill?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const t = useT();
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full text-xs font-semibold whitespace-nowrap",
        size === "md" ? "h-7 pr-2.5 pl-2" : "h-6 pr-2 pl-1.5",
        onFill ? "ring-[1.5px] ring-current ring-inset" : stageFill[stage],
        className,
      )}
    >
      <StageGlyph stage={stage} size={size === "md" ? 16 : 14} />
      {t.stages[stage]}
    </span>
  );
}
