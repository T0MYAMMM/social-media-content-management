"use client";

import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, RotateCcw } from "lucide-react";

import type { ContentItem } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { platformMeta } from "../pipeline/shared";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";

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
  readOnly = false,
}: {
  item: ContentItem;
  /** The panel's running action, if any (disables the buttons). */
  busy: string | null;
  onMarkPublished: () => void;
  onPublishAgain: () => void;
  /** Viewers: the facts and the link to check, no actions. */
  readOnly?: boolean;
}) {
  const platform = platformMeta(item.platform).label;
  const t = useT();
  const p = t.publish;
  return (
    <div className="space-y-2 rounded-md bg-warning-tint px-3 py-2 text-warning-ink">
      <p className="flex items-center gap-1.5 text-xs font-semibold">
        <AlertTriangle className="size-3.5" aria-hidden />
        {p.mayBeLive}
      </p>
      <p className="text-xs">
        {item.lastError ? translateServerMessage(item.lastError, t) : p.couldNotConfirm}
      </p>
      <p className="text-xs">
        {fmt(p.checkFirst, { platform })}
        {item.externalId && !item.permalink ? fmt(p.postIdOn, { platform, id: item.externalId }) : ""}
      </p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {item.permalink && (
          <Button asChild size="sm" variant="outline">
            <a
              href={item.permalink}
              target="_blank"
              rel="noreferrer"
              aria-label={fmt(p.viewPostOn, { platform })}
            >
              {p.viewPost} <ExternalLink />
            </a>
          </Button>
        )}
        {!readOnly && (
          <>
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={onMarkPublished}>
              {busy === "markPublished" ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
              {p.markConfirm}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={onPublishAgain}>
              {busy === "publish" ? <Loader2 className="animate-spin" /> : <RotateCcw />}
              {p.againConfirm}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
