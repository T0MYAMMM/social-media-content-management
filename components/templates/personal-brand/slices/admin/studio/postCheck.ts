import { TEXT_LIMIT, postTextLength } from "@/convex/lib/postLimits";
import { publishProblems } from "@/convex/lib/publishValidate";
import type { Format, MediaAsset, Platform } from "@/components/templates/personal-brand/shared/types";

// Live checks for the draft on screen, with the same rules the server applies
// when scheduling and publishing. Tested in tests/post-check.test.ts.

export type PostCheck = {
  /** Length as the platform counts it, and the platform's limit. */
  used: number;
  limit: number;
  /** Server messages (English, translate before showing) that would stop publishing. */
  problems: string[];
  /** 1-based positions of images whose type is not known (linked, not uploaded). */
  unknownTypes: number[];
};

type CheckInput = {
  platform: Platform;
  format: Format;
  caption: string;
  mediaAssetIds: readonly string[];
};

/** `mediaById` is undefined while the attached media loads: nothing is reported missing yet. */
export function checkPost(draft: CheckInput, mediaById: Map<string, MediaAsset> | undefined): PostCheck {
  const ids = draft.mediaAssetIds;
  const found = mediaById ? ids.flatMap((id) => mediaById.get(id) ?? []) : [];
  const imageTypes = found.map((asset) => asset.contentType ?? null);
  return {
    used: postTextLength(draft.platform, draft.caption),
    limit: TEXT_LIMIT[draft.platform],
    problems: publishProblems({
      platform: draft.platform,
      format: draft.format,
      caption: draft.caption,
      imageCount: mediaById ? found.length : ids.length,
      attachedCount: ids.length,
      imageTypes,
    }),
    unknownTypes: draft.platform === "instagram" ? imageTypes.flatMap((type, i) => (type ? [] : [i + 1])) : [],
  };
}
