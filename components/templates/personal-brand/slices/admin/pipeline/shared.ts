import { Instagram, AtSign, type LucideIcon } from "lucide-react";
import type { Platform, Stage } from "@/components/templates/personal-brand/shared/types";

// Stage order drives every column / sort in the Pipeline + Calendar slices.
export const STAGES: { key: Stage; label: string }[] = [
  { key: "ideation", label: "Ideation" },
  { key: "production", label: "Production" },
  { key: "scheduled", label: "Scheduled" },
  { key: "published", label: "Published" },
];

// publishing / failed are transient release states; they live in the Scheduled column.
const EXTRA_LABELS: Partial<Record<Stage, string>> = { publishing: "Publishing", failed: "Failed" };

export const stageLabel = (s: Stage): string =>
  STAGES.find((x) => x.key === s)?.label ?? EXTRA_LABELS[s] ?? s;

/** The Pipeline column an item sits in. */
export const columnOf = (s: Stage): Stage => (s === "publishing" || s === "failed" ? "scheduled" : s);

export const PLATFORMS: { key: Platform; label: string; icon: LucideIcon }[] = [
  { key: "instagram", label: "Instagram", icon: Instagram },
  { key: "threads", label: "Threads", icon: AtSign },
];

export const platformMeta = (p: Platform) =>
  PLATFORMS.find((x) => x.key === p) ?? PLATFORMS[0];

// Format placeholders stay neutral: the label carries the format, and pastel is kept for stages.
export const formatThumb = "bg-muted text-muted-foreground";

// Stage token classes (globals.css). Literal strings so Tailwind generates them.
/** Pastel fill with the stage ink: chips, Pulse "due" cards, Failed and Publishing cards. */
export const stageFill: Record<Stage, string> = {
  ideation: "bg-stage-ideation-fill text-stage-ideation-ink",
  production: "bg-stage-production-fill text-stage-production-ink",
  scheduled: "bg-stage-scheduled-fill text-stage-scheduled-ink",
  publishing: "bg-stage-publishing-fill text-stage-publishing-ink",
  published: "bg-stage-published-fill text-stage-published-ink",
  failed: "bg-stage-failed-fill text-stage-failed-ink",
};

/** Stage mark colour for a glyph on a plain surface (3:1 against surfaces). */
export const stageMark: Record<Stage, string> = {
  ideation: "text-stage-ideation-mark",
  production: "text-stage-production-mark",
  scheduled: "text-stage-scheduled-mark",
  publishing: "text-stage-publishing-mark",
  published: "text-stage-published-mark",
  failed: "text-stage-failed-mark",
};

/** Stages that keep their pastel fill on the quiet Pipeline board (DESIGN.md). */
export const needsFill = (s: Stage): boolean => s === "failed" || s === "publishing";

/**
 * Focus ring for a control on a stage fill (Failed, Publishing, Pulse cards).
 * The focus colour alone measures 1.15:1 on the dark Failed fill, so the ring has
 * two bands: an inner 2 px band in the stage ink (6.6:1 or more on the fill) and an
 * outer 2 px band in the focus colour (5.9:1 or more on the column and surfaces).
 */
export const focusOnFill =
  "focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-offset-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring";
