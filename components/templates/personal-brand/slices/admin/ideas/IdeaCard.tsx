"use client";

import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  MoreHorizontal,
  Pencil,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ContentIdea, IdeaStatus } from "@/components/templates/personal-brand/shared/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";

const ORDER: IdeaStatus[] = ["spark", "exploring", "approved", "archived"];

/** Chip tint for the idea score band (status tokens; the number is always shown). */
function scoreChipClass(score: number): string {
  if (score >= 75) return "bg-success-tint text-success-ink";
  if (score >= 50) return "bg-warning-tint text-warning-ink";
  return "bg-muted text-muted-foreground";
}

/** A single idea card with title, hook, score, badges, tags and an actions menu. */
export function IdeaCard({
  idea,
  onMove,
  onEdit,
  onDelete,
  onSendToStudio,
  readOnly = false,
}: {
  idea: ContentIdea;
  onMove: (id: string, status: IdeaStatus) => void;
  onEdit: (idea: ContentIdea) => void;
  onDelete: (id: string) => void;
  onSendToStudio: (idea: ContentIdea) => void;
  /** Viewers: no actions menu. */
  readOnly?: boolean;
}) {
  const idx = ORDER.indexOf(idea.status);
  const prev = idx > 0 ? ORDER[idx - 1] : null;
  const next = idx < ORDER.length - 1 ? ORDER[idx + 1] : null;
  const t = useT();
  const i18n = t.ideas;

  return (
    // The tour's "Move it along" step points at the whole card; viewers have no menu, so it skips them.
    <div
      data-tour={readOnly ? undefined : "ideas.card"}
      className="group rounded-lg border border-border bg-card p-3 transition hover:border-line-strong"
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={`inline-flex items-center rounded-sm px-1.5 py-0.5 text-xs font-semibold tabular-nums ${scoreChipClass(
            idea.score,
          )}`}
          title={fmt(i18n.score, { score: idea.score })}
        >
          {idea.score}
        </span>
        {!readOnly && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                className="text-muted-foreground"
                aria-label={fmt(i18n.actionsFor, { title: idea.title })}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {next && (
                <DropdownMenuItem onClick={() => onMove(idea.id, next)}>
                  <ArrowRight /> {fmt(i18n.moveTo, { status: t.ideaStatus[next] })}
                </DropdownMenuItem>
              )}
              {prev && (
                <DropdownMenuItem onClick={() => onMove(idea.id, prev)}>
                  <ArrowLeft /> {fmt(i18n.moveTo, { status: t.ideaStatus[prev] })}
                </DropdownMenuItem>
              )}
              {idea.status === "approved" && (
                <DropdownMenuItem onClick={() => onSendToStudio(idea)}>
                  <Send /> {i18n.sendToStudio}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onEdit(idea)}>
                <Pencil /> {t.common.edit}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => onDelete(idea.id)}
              >
                <Trash2 /> {t.common.delete}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <h3 className="mt-1.5 text-sm font-semibold leading-snug">{idea.title}</h3>
      {idea.hook && (
        <p className="mt-1 line-clamp-2 text-xs italic text-muted-foreground">{idea.hook}</p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="gap-1 text-xs">
          {idea.source === "ai" ? (
            <>
              <Sparkles className="size-2.5" /> {i18n.ai}
            </>
          ) : (
            i18n.manual
          )}
        </Badge>
        {idea.platform && (
          <Badge variant="secondary" className="text-xs">
            {idea.platform === "instagram" ? "Instagram" : "Threads"}
          </Badge>
        )}
        {idea.tags.slice(0, 3).map((tag) => (
          <span key={tag} className="text-xs text-muted-foreground">
            #{tag}
          </span>
        ))}
      </div>
    </div>
  );
}
