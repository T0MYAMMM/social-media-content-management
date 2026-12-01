import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Seed to Bloom stage glyphs (DESIGN.md motif, Figma "Stage glyph" set).
 * The shape is the stage, so colour is never the only signal: seed = ideation,
 * sprout = production, bud = scheduled, opening bud = publishing,
 * bloom = published, alert circle = failed. Glyphs paint in currentColor;
 * set the colour with a stage token (text-stage-*-mark on a surface,
 * text-stage-*-ink on a stage fill). Always render the stage word next to it.
 */
export type GlyphStage = "ideation" | "production" | "scheduled" | "publishing" | "published" | "failed";

type GlyphProps = { size?: number; className?: string };

function Svg({ size = 16, className, children }: GlyphProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className)}
    >
      {children}
    </svg>
  );
}

export function SeedGlyph(props: GlyphProps) {
  return (
    <Svg {...props}>
      <ellipse cx="12" cy="13" rx="4.6" ry="6.2" transform="rotate(-24 12 13)" fill="currentColor" />
    </Svg>
  );
}

export function SproutGlyph(props: GlyphProps) {
  return (
    <Svg {...props}>
      <path d="M12 22V11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 14c-4 0-6.4-2.6-6.4-6.2C9.4 7.8 12 10 12 14Z" fill="currentColor" />
      <path d="M12 11.5c3.8 0 6.4-2.6 6.4-6.4C14.6 5.1 12 7.6 12 11.5Z" fill="currentColor" />
    </Svg>
  );
}

export function BudGlyph(props: GlyphProps) {
  return (
    <Svg {...props}>
      <path d="M12 22v-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 3c3.6 3 5 6 5 8.6a5 5 0 0 1-10 0C7 9 8.4 6 12 3Z" fill="currentColor" />
    </Svg>
  );
}

/** Publishing: the bud with its sepals open. Breathes twice, then stops (globals.css). */
export function BudOpenGlyph(props: GlyphProps) {
  return (
    <Svg {...props}>
      <path d="M12 22v-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <g className="stage-in-flight">
        <path d="M12 3c3.6 3 5 6 5 8.6a5 5 0 0 1-10 0C7 9 8.4 6 12 3Z" fill="currentColor" />
        <path d="M7.4 11.2C4.6 10.4 3.4 8 3.6 5.6 6.2 6 7.8 8 7.4 11.2Z" fill="currentColor" />
        <path d="M16.6 11.2c2.8-.8 4-3.2 3.8-5.6-2.6.4-4.2 2.4-3.8 5.6Z" fill="currentColor" />
      </g>
    </Svg>
  );
}

const PETAL_ANGLES = [0, 72, 144, 216, 288];

export function BloomGlyph(props: GlyphProps) {
  return (
    <Svg {...props}>
      {PETAL_ANGLES.map((a) => (
        <ellipse
          key={a}
          cx="12"
          cy="6.4"
          rx="3.3"
          ry="4.4"
          transform={`rotate(${a} 12 12)`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
        />
      ))}
      <circle cx="12" cy="12" r="2.8" fill="currentColor" />
    </Svg>
  );
}

export function AlertGlyph(props: GlyphProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 7v6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="12" cy="16.6" r="1.4" fill="currentColor" />
    </Svg>
  );
}

const GLYPHS: Record<GlyphStage, (p: GlyphProps) => React.ReactElement> = {
  ideation: SeedGlyph,
  production: SproutGlyph,
  scheduled: BudGlyph,
  publishing: BudOpenGlyph,
  published: BloomGlyph,
  failed: AlertGlyph,
};

/** The glyph for a stage. Decorative: pair it with the visible stage word. */
export function StageGlyph({ stage, ...props }: GlyphProps & { stage: GlyphStage }) {
  const Glyph = GLYPHS[stage];
  return <Glyph {...props} />;
}
