import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/** The content type Convex recorded for an uploaded file; null when there is no stored file or type. */
export async function storedContentType(
  ctx: Pick<QueryCtx, "db">,
  storageId: Id<"_storage"> | undefined,
): Promise<string | null> {
  if (!storageId) return null;
  return (await ctx.db.system.get(storageId))?.contentType ?? null;
}
