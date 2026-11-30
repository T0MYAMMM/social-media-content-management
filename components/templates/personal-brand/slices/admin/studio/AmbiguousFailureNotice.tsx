"use client";

import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, RotateCcw } from "lucide-react";

import type { ContentItem } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { platformMeta } from "../pipeline/shared";

/**
 * Shown instead of a plain "Retry" when a publish failed in a way that may
 * already be live. The user checks the account, then either marks it
 * published or publishes again (both confirmed by the parent).
 */
export function AmbiguousFailureNotice({
  item,
  busy,
  onMarkPublished,
  onPublishAgain,
}: {
  item: ContentItem;
  /** The panel's running action, if any (disables the buttons). */
  busy: string | null;
  onMarkPublished: () => void;
  onPublishAgain: () => void;
}) {
  const platform = platformMeta(item.platform).label;
  return (
    <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
        <AlertTriangle className="size-3.5" aria-hidden />
        This post may already be live
      </p>
      <p className="text-xs text-foreground/80">
        {item.lastError ?? "Cadence could not confirm whether this was posted."}
      </p>
      <p className="text-xs text-muted-foreground">
        Check {platform} first. If the post is there, mark it published. If it is not, publish it again or
        pick a new time below.
        {item.externalId && !item.permalink ? ` Post id on ${platform}: ${item.externalId}.` : ""}
      </p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {item.permalink && (
          <Button asChild size="sm" variant="outline">
            <a
              href={item.permalink}
              target="_blank"
              rel="noreferrer"
              aria-label={`View post on ${platform} (opens in a new tab)`}
            >
              View post <ExternalLink />
            </a>
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy !== null} onClick={onMarkPublished}>
          {busy === "markPublished" ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
          Mark published
        </Button>
        <Button size="sm" variant="ghost" disabled={busy !== null} onClick={onPublishAgain}>
          {busy === "publish" ? <Loader2 className="animate-spin" /> : <RotateCcw />}
          Publish again
        </Button>
      </div>
    </div>
  );
}
