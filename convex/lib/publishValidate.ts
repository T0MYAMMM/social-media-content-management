// Pre-flight checks for publishing. Pure; used when scheduling (so problems
// surface immediately), again right before the API calls, and live in Studio.

import {
  IG_CAPTION_LIMIT,
  IG_CAROUSEL_MAX,
  IG_CAROUSEL_MIN,
  IG_HASHTAG_LIMIT,
  IG_MENTION_LIMIT,
  THREADS_LINK_LIMIT,
  THREADS_TEXT_LIMIT,
  countHashtags,
  countLinks,
  countMentions,
  postTextLength,
} from "./postLimits";

export type PublishCandidate = {
  platform: "instagram" | "threads";
  format: "post" | "reel" | "carousel" | "story" | "thread";
  caption: string;
  /** Number of media assets that resolved to a public image URL. */
  imageCount: number;
  /** Number of media ids attached to the item (resolved or not). */
  attachedCount: number;
  /** Content type of each resolved image, in order. Null or missing when it is not known (linked images). */
  imageTypes?: (string | null)[];
};

const JPEG_TYPES = new Set(["image/jpeg", "image/jpg"]);

/** 1-based positions of images Instagram would refuse: known, and not JPEG. */
const nonJpegPositions = (types: (string | null)[] = []): number[] =>
  types.flatMap((type, i) => (type && !JPEG_TYPES.has(type.toLowerCase()) ? [i + 1] : []));

function instagramProblems(c: PublishCandidate): string[] {
  const problems: string[] = [];
  if (c.format !== "post" && c.format !== "carousel") {
    problems.push(`Publishing ${c.format}s to Instagram is not supported yet. Use a post or carousel.`);
  }
  if (postTextLength("instagram", c.caption) > IG_CAPTION_LIMIT) {
    problems.push(`Caption is over ${IG_CAPTION_LIMIT} characters.`);
  }
  if (countHashtags(c.caption) > IG_HASHTAG_LIMIT) problems.push(`Caption has more than ${IG_HASHTAG_LIMIT} hashtags.`);
  if (countMentions(c.caption) > IG_MENTION_LIMIT) problems.push(`Caption has more than ${IG_MENTION_LIMIT} mentions.`);
  if (c.format === "post" && c.imageCount !== 1) {
    problems.push("An Instagram post needs exactly one image (use carousel for several).");
  }
  if (c.format === "carousel" && (c.imageCount < IG_CAROUSEL_MIN || c.imageCount > IG_CAROUSEL_MAX)) {
    problems.push(`An Instagram carousel needs ${IG_CAROUSEL_MIN}-${IG_CAROUSEL_MAX} images.`);
  }
  const notJpeg = nonJpegPositions(c.imageTypes);
  if (notJpeg.length > 0) problems.push(`Instagram only accepts JPEG images. Replace image ${notJpeg.join(", ")}.`);
  return problems;
}

function threadsProblems(c: PublishCandidate): string[] {
  const problems: string[] = [];
  if (c.format !== "post" && c.format !== "thread") {
    problems.push(`Publishing ${c.format}s to Threads is not supported. Use a post or thread.`);
  }
  if (c.imageCount > 1) problems.push("Threads publishing supports one image per post.");
  if (c.caption.trim().length === 0 && c.imageCount === 0) problems.push("Add text or an image first.");
  if (postTextLength("threads", c.caption) > THREADS_TEXT_LIMIT) {
    problems.push(`Text is over ${THREADS_TEXT_LIMIT} characters.`);
  }
  if (countLinks(c.caption) > THREADS_LINK_LIMIT) problems.push(`Text has more than ${THREADS_LINK_LIMIT} links.`);
  return problems;
}

/** Everything that stops the item from publishing, as human-readable messages. */
export function publishProblems(c: PublishCandidate): string[] {
  const problems = c.platform === "instagram" ? instagramProblems(c) : threadsProblems(c);
  if (c.attachedCount > c.imageCount) {
    problems.unshift("Some attached media could not be found. Re-attach it in Studio.");
  }
  return problems;
}

/** Returns the first problem, or null when the item can be published. */
export function validateForPublish(c: PublishCandidate): string | null {
  return publishProblems(c)[0] ?? null;
}
