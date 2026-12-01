// Single source of truth for the semantic Tailwind color palette
// used by every admin-panel block. Each tone returns a triple so
// consumers don't re-roll the recipe in per-block seed.ts files.
//
// SEMANTICS (locked, BY-wave 2026-05-21), on the Seed to Bloom theme tokens
// (app/globals.css) so every tone passes WCAG AA in Light and Dark:
//   success   success tint/ink    active / connected / delivered / ok
//   warn      warning tint/ink    pending / rate-limited / warning / invited
//   danger    danger tint/ink     failing / error / alert / revoked / deleted
//   neutral   surface-2/ink-muted paused / info severity / viewer / default
//   info      scheduled fill/ink  transient state change / fast tier / export
//   accent    surface-2/grape ink publish action / frontier tier / admin role
//   elevated  warning tint/ink    owner role / premium scope (visual alias of
//                                 warn but distinct semantic key so downstream
//                                 can re-theme without affecting warnings)
//
// Usage:
//   import { TONES } from "@/components/templates/_shared/admin-panel/ui/tones";
//   <Badge variant="outline" className={"text-xs uppercase " + TONES.success.badge} />
//   <span className={"size-1.5 rounded-full " + TONES.danger.dot} />
//   <span className={TONES.warn.text}>...</span>

export type ToneKey =
  | "success"
  | "warn"
  | "danger"
  | "neutral"
  | "info"
  | "accent"
  | "elevated";

type ToneTriple = {
  /** Full badge classes (bg + text + border). Pair with shadcn Badge variant="outline". */
  badge: string;
  /** Solid swatch (e.g. for a leading dot in a list item). */
  dot: string;
  /** Plain text color only. */
  text: string;
};

export const TONES: Record<ToneKey, ToneTriple> = {
  success: {
    badge: "bg-success-tint text-success-ink border-transparent",
    dot: "bg-success-mark",
    text: "text-success-text",
  },
  warn: {
    badge: "bg-warning-tint text-warning-ink border-transparent",
    dot: "bg-warning-mark",
    text: "text-warning-text",
  },
  danger: {
    badge: "bg-danger-tint text-danger-ink border-transparent",
    dot: "bg-stage-failed-mark",
    text: "text-danger-text",
  },
  neutral: {
    badge: "bg-surface-2 text-muted-foreground border-line",
    dot: "bg-line-strong",
    text: "text-muted-foreground",
  },
  info: {
    badge: "bg-stage-scheduled-fill text-stage-scheduled-ink border-transparent",
    dot: "bg-stage-scheduled-mark",
    text: "text-info-text",
  },
  accent: {
    badge: "bg-surface-2 text-accent-ink border-primary",
    dot: "bg-primary",
    text: "text-accent-ink",
  },
  elevated: {
    badge: "bg-warning-tint text-warning-ink border-transparent",
    dot: "bg-warning-mark",
    text: "text-warning-text",
  },
};
