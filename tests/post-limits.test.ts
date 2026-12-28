import { describe, expect, it } from "vitest";
import { countHashtags, countLinks, countMentions, postTextLength, threadsTextLength } from "../convex/lib/postLimits";
import { publishProblems, validateForPublish, type PublishCandidate } from "../convex/lib/publishValidate";
import { matchServerMessage } from "../lib/i18n/server-messages";

const bytes = (s: string) => new TextEncoder().encode(s).length;

describe("threadsTextLength", () => {
  it("counts plain and accented text by character", () => {
    expect(threadsTextLength("hello")).toBe(5);
    expect(threadsTextLength("café")).toBe(4);
    expect(threadsTextLength("日本語")).toBe(3);
  });
  it("counts an emoji by its UTF-8 bytes", () => {
    expect(threadsTextLength("🎉")).toBe(4);
    expect(threadsTextLength("hi 🎉")).toBe(7);
  });
  it.each(["👨‍👩‍👧‍👦", "👍🏽", "❤️", "🇮🇩", "1️⃣", "🏴󠁧󠁢󠁥󠁮󠁧󠁿"])("counts the whole sequence of %s", (emoji) => {
    expect(threadsTextLength(emoji)).toBe(bytes(emoji));
  });
  it("leaves digits, # and copyright signs as text", () => {
    expect(threadsTextLength("#1 © 2026")).toBe(9);
  });
  it("ignores the surrounding space that publishing trims", () => {
    expect(threadsTextLength("  hi \n")).toBe(2);
  });
  it("only applies to Threads", () => {
    expect(postTextLength("threads", "🎉")).toBe(4);
    expect(postTextLength("instagram", "🎉")).toBe(2);
  });
});

describe("counting links, hashtags and mentions", () => {
  it("counts each link once, without trailing punctuation", () => {
    expect(countLinks("https://a.id, https://a.id and www.b.id.")).toBe(2);
    expect(countLinks("no links here")).toBe(0);
  });
  it("counts hashtags, not numbers or link fragments", () => {
    expect(countHashtags("#kopi #belajar_masak #日本 #1 https://a.id/#top")).toBe(3);
  });
  it("counts mentions, not email addresses", () => {
    expect(countMentions("@ana, (@budi) halo@toko.id")).toBe(2);
  });
});

describe("publishProblems", () => {
  const ig: PublishCandidate = { platform: "instagram", format: "post", caption: "hi", imageCount: 1, attachedCount: 1 };
  const th: PublishCandidate = { platform: "threads", format: "post", caption: "hi", imageCount: 0, attachedCount: 0 };
  const times = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join(" ");

  it("is empty when the post is ready", () => {
    expect(publishProblems(ig)).toEqual([]);
    expect(publishProblems(th)).toEqual([]);
  });
  it("allows exactly the limit and refuses one more", () => {
    expect(publishProblems({ ...ig, caption: times(30, (i) => `#t${i}`) })).toEqual([]);
    expect(publishProblems({ ...ig, caption: times(31, (i) => `#t${i}`) })).toEqual(["Caption has more than 30 hashtags."]);
    expect(publishProblems({ ...ig, caption: times(20, (i) => `@u${i}`) })).toEqual([]);
    expect(publishProblems({ ...ig, caption: times(21, (i) => `@u${i}`) })).toEqual(["Caption has more than 20 mentions."]);
    expect(publishProblems({ ...th, caption: times(5, (i) => `https://a.id/${i}`) })).toEqual([]);
    expect(publishProblems({ ...th, caption: times(6, (i) => `https://a.id/${i}`) })).toEqual(["Text has more than 5 links."]);
    expect(publishProblems({ ...th, caption: "🎉".repeat(125) })).toEqual([]);
    expect(publishProblems({ ...th, caption: "🎉".repeat(126) })).toEqual(["Text is over 500 characters."]);
  });
  it("refuses images known not to be JPEG on Instagram only", () => {
    const carousel = { ...ig, format: "carousel" as const, imageCount: 4, attachedCount: 4 };
    const imageTypes = ["image/jpeg", "image/png", null, "image/webp"];
    expect(publishProblems({ ...carousel, imageTypes })).toEqual([
      "Instagram only accepts JPEG images. Replace image 2, 4.",
    ]);
    expect(publishProblems({ ...ig, imageTypes: [null] })).toEqual([]);
    expect(publishProblems({ ...th, imageCount: 1, attachedCount: 1, imageTypes: ["image/png"] })).toEqual([]);
  });
  it("lists every problem, and validateForPublish returns the first", () => {
    const bad = { ...ig, caption: "a".repeat(2201), imageCount: 0, attachedCount: 1 };
    const problems = publishProblems(bad);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toMatch(/could not be found/);
    expect(validateForPublish(bad)).toBe(problems[0]);
  });
  it("every message has a client translation", () => {
    const formats = ["post", "reel", "carousel", "story", "thread"] as const;
    const caption = `${times(31, (i) => `#t${i}`)} ${times(21, (i) => `@u${i}`)} ${times(6, (i) => `https://a.id/${i}`)} ${"a".repeat(2200)}`;
    const all = (["instagram", "threads"] as const).flatMap((platform) =>
      formats.flatMap((format) =>
        [0, 2].flatMap((imageCount) => [
          ...publishProblems({ platform, format, caption, imageCount, attachedCount: 3, imageTypes: ["image/png", "image/webp"] }),
          ...publishProblems({ platform, format, caption: "", imageCount, attachedCount: imageCount }),
        ]),
      ),
    );
    expect(all.filter((m) => !matchServerMessage(m))).toEqual([]);
  });
});
