// What Instagram and Threads accept in one post. Pure (no Convex or network
// imports): the publisher, the scheduling checks and the Studio editor all use
// it, so the counter on screen and the server agree.
//
// Sources (read 2026-12-28):
//   https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
//   https://developers.facebook.com/docs/threads/posts

export type PostPlatform = "instagram" | "threads";

export const IG_CAPTION_LIMIT = 2200;
export const IG_HASHTAG_LIMIT = 30;
export const IG_MENTION_LIMIT = 20;
export const IG_CAROUSEL_MIN = 2;
/** Cadence's own cap; Meta documents up to 20. */
export const IG_CAROUSEL_MAX = 10;
/** Instagram image shapes, width / height: 4:5 portrait to 1.91:1 landscape. */
export const IG_MIN_ASPECT = 4 / 5;
export const IG_MAX_ASPECT = 1.91;

export const THREADS_TEXT_LIMIT = 500;
export const THREADS_LINK_LIMIT = 5;

export const TEXT_LIMIT: Record<PostPlatform, number> = {
  instagram: IG_CAPTION_LIMIT,
  threads: THREADS_TEXT_LIMIT,
};

// One emoji as a reader sees it: a flag, a keycap, or a pictograph with its
// variation selector, skin tone, tag characters and joined parts. (c), (r) and
// (tm) are plain text unless a variation selector makes them emoji.
const PICTOGRAPH = "(?![©®™](?!\\uFE0F))\\p{Extended_Pictographic}(?:\\uFE0F|\\p{Emoji_Modifier})?[\\u{E0020}-\\u{E007F}]*";
const EMOJI = new RegExp(
  `\\p{Regional_Indicator}{2}|[0-9#*]\\uFE0F?\\u20E3|${PICTOGRAPH}(?:\\u200D${PICTOGRAPH})*`,
  "gu",
);

const codePoints = (text: string): number => Array.from(text).length;
const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length;

/** Length as Threads counts it: emoji by their UTF-8 bytes, everything else by character. */
export function threadsTextLength(text: string): number {
  const trimmed = text.trim(); // publishing trims it too
  let emojiBytes = 0;
  const rest = trimmed.replace(EMOJI, (emoji) => {
    emojiBytes += utf8Bytes(emoji);
    return "";
  });
  return codePoints(rest) + emojiBytes;
}

/** How much of TEXT_LIMIT a caption uses on a platform. */
export function postTextLength(platform: PostPlatform, text: string): number {
  return platform === "threads" ? threadsTextLength(text) : text.length;
}

const LINK = /(?:https?:\/\/|www\.)[^\s<>"]+/giu;

/** Unique links in the text (Threads counts a repeated link once). */
export function countLinks(text: string): number {
  const links = Array.from(text.matchAll(LINK), (m) => m[0].replace(/[.,;:!?)\]}'"]+$/u, ""));
  return new Set(links).size;
}

/** Hashtags in the text. "#1" alone is a number, and "#" inside a link is not a tag. */
export function countHashtags(text: string): number {
  const tags = text.replace(LINK, " ").match(/#[\p{L}\p{M}\p{N}_]+/gu) ?? [];
  return tags.filter((tag) => /[^#\p{N}]/u.test(tag)).length;
}

/** @mentions in the text. An email address is not one. */
export function countMentions(text: string): number {
  return Array.from(text.replace(LINK, " ").matchAll(/(?:^|[^\p{L}\p{N}_.])@[\p{L}\p{N}_.]+/gu)).length;
}
