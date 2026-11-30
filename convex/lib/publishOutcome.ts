// Decides how a failed publish run is recorded. Pure (no Convex imports) so the
// double-post rules can be unit tested; ../content.ts runPublish applies it.
//
// The run has two phases before success is recorded:
//   prepare  — load the item, validate, open the account token. Nothing has been
//              sent to the platform, so any failure is an ordinary one.
//   publish  — the platform helpers are running. The helpers already report a
//              failed point-of-no-return call as MetaApiError kind "ambiguous";
//              anything that is not a MetaApiError is an unknown outcome too.
// Recording a returned post id is handled separately (onPostedNotRecorded).

import { MetaApiError, redactSecrets } from "./metaGraph";
import { platformLabel } from "./publishState";

export type PublishPhase = "prepare" | "publish";

export type PublishFailure = { message: string; retryable: boolean; ambiguous: boolean };

/** Classify an error thrown during a publish run. Messages are always redacted. */
export function classifyPublishFailure(
  phase: PublishPhase,
  err: unknown,
  platform: "instagram" | "threads" | undefined,
): PublishFailure {
  if (err instanceof MetaApiError) {
    const ambiguous = err.kind === "ambiguous";
    return { message: redactSecrets(err.message), retryable: ambiguous ? false : err.retryable, ambiguous };
  }
  const detail = redactSecrets(err instanceof Error ? err.message : "Unexpected publishing error.");
  if (phase === "publish") {
    const where = platform ? platformLabel(platform) : "the platform";
    return {
      message: `Publishing may have gone through on ${where}, but Cadence hit an unexpected error (${detail}). Check the account before retrying.`,
      retryable: false,
      ambiguous: true,
    };
  }
  // Nothing was sent yet: record it, but do not auto-retry an unknown error.
  return { message: detail, retryable: false, ambiguous: false };
}
