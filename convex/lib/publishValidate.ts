// Pre-flight checks for publishing. Pure; used when scheduling (so problems
// surface immediately) and again right before the API calls.

import { IG_CAPTION_LIMIT, IG_CAROUSEL_MAX, IG_CAROUSEL_MIN } from "./instagramApi";
import { THREADS_TEXT_LIMIT } from "./threadsApi";

export type PublishCandidate = {
  platform: "instagram" | "threads";
  format: "post" | "reel" | "carousel" | "story" | "thread";
  caption: string;
  /** Number of media assets that resolved to a public image URL. */
  imageCount: number;
  /** Number of media ids attached to the item (resolved or not). */
  attachedCount: number;
};

/** Returns a human-readable problem, or null when the item can be published. */
export function validateForPublish(c: PublishCandidate): string | null {
  if (c.attachedCount > c.imageCount) {
    return "Some attached media could not be found. Re-attach it in Studio.";
  }
  if (c.platform === "instagram") {
    if (c.format !== "post" && c.format !== "carousel") {
      return `Publishing ${c.format}s to Instagram is not supported yet — use a post or carousel.`;
    }
    if (c.caption.length > IG_CAPTION_LIMIT) return `Caption is over ${IG_CAPTION_LIMIT} characters.`;
    if (c.format === "post") {
      if (c.imageCount !== 1) return "An Instagram post needs exactly one image (use carousel for several).";
    } else if (c.imageCount < IG_CAROUSEL_MIN || c.imageCount > IG_CAROUSEL_MAX) {
      return `An Instagram carousel needs ${IG_CAROUSEL_MIN}-${IG_CAROUSEL_MAX} images.`;
    }
    return null;
  }
  if (c.format !== "post" && c.format !== "thread") {
    return `Publishing ${c.format}s to Threads is not supported — use a post or thread.`;
  }
  if (c.imageCount > 1) return "Threads publishing supports one image per post.";
  if (c.caption.trim().length === 0 && c.imageCount === 0) return "Add text or an image first.";
  if (c.caption.length > THREADS_TEXT_LIMIT) return `Text is over ${THREADS_TEXT_LIMIT} characters.`;
  return null;
}
