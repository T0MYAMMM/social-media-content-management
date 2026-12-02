import { action } from "../../_generated/server";
import { internal } from "../../_generated/api";
import { requireRoleInAction } from "../../lib/auth";
import { rateLimitNotice } from "../../lib/rateLimit";
import { MAX_EMBED_TEXTS, MAX_EMBED_TEXT_CHARS } from "../../lib/aiLimits";

type ReindexResult =
  | { ok: true; count: number }
  | { ok: false; notice: string };

/** Rebuild the RAG corpus: gather sources, embed them, upsert each chunk. */
export const reindex = action({
  args: {},
  handler: async (ctx): Promise<ReindexResult> => {
    const { userId } = await requireRoleInAction(ctx, "editor");
    const limit = await ctx.runMutation(internal.copilot.takeRateLimit, {
      userId,
      bucket: "reindex",
    });
    if (!limit.ok) return { ok: false, notice: rateLimitNotice(limit.retryAfterSec) };

    const sources = (await ctx.runQuery(internal.ragChunks.gatherSources, {}))
      .slice(0, MAX_EMBED_TEXTS)
      .map((s) => ({ ...s, text: s.text.slice(0, MAX_EMBED_TEXT_CHARS) }));
    if (sources.length === 0) {
      return { ok: true, count: 0 };
    }

    const embedded = await ctx.runAction(internal.features.copilot.embeddings.embed, {
      texts: sources.map((s) => s.text),
      inputType: "document",
    });
    if (!embedded.ok) return { ok: false, notice: embedded.notice };

    let count = 0;
    for (let i = 0; i < sources.length; i++) {
      const src = sources[i];
      const embedding = embedded.embeddings[i];
      if (!embedding) continue;
      await ctx.runMutation(internal.ragChunks.upsertChunk, {
        sourceType: src.sourceType as
          | "idea"
          | "caption"
          | "post"
          | "profile"
          | "note",
        sourceId: src.sourceId,
        text: src.text,
        embedding,
      });
      count++;
    }

    return { ok: true, count };
  },
});
