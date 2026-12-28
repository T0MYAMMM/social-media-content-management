import { IG_MAX_ASPECT, IG_MIN_ASPECT } from "@/convex/lib/postLimits";

// Pure helpers for the Studio preview. Tested in tests/preview-text.test.ts.

/** About where the Instagram feed cuts a caption (not documented; an approximation). */
const FOLD_CHARS = 125;
const FOLD_LINES = 2;

/** The part of a caption the feed shows before "more"; null when all of it fits. */
export function foldCaption(caption: string): string | null {
  const text = caption.trim();
  const byLines = text.split("\n").slice(0, FOLD_LINES).join("\n");
  const chars = Array.from(byLines); // whole code points, never half an emoji
  let cut = byLines;
  if (chars.length > FOLD_CHARS) {
    const head = chars.slice(0, FOLD_CHARS).join("");
    const space = head.search(/\s\S*$/);
    cut = space > FOLD_CHARS / 2 ? head.slice(0, space) : head;
  }
  return cut.trimEnd().length < text.length ? cut.trimEnd() : null;
}

/** The frame Instagram shows an image in: its own shape, within 4:5 to 1.91:1. Square until it is known. */
export function instagramAspect(natural: number | undefined): number {
  return natural ? Math.min(IG_MAX_ASPECT, Math.max(IG_MIN_ASPECT, natural)) : 1;
}

/** Whether an image's shape is outside what Instagram accepts (1% slack for rounded pixels). */
export function outsideInstagramShapes(natural: number | undefined): boolean {
  return !!natural && (natural < IG_MIN_ASPECT * 0.99 || natural > IG_MAX_ASPECT * 1.01);
}
