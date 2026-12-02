"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { toast } from "sonner";
import {
  Inbox,
  MessageCircle,
  AtSign,
  CornerUpLeft,
  Mail,
  Archive,
  Trash2,
  Send,
  Instagram,
} from "lucide-react";

import { api } from "@/convex/_generated/api";
import { PAGE_SCAN_CAP } from "@/convex/lib/paging";
import { useStore, withId } from "@/components/templates/personal-brand/shared/store";
import type {
  Interaction,
  InteractionType,
  Platform,
  Sentiment,
} from "@/components/templates/personal-brand/shared/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { NumberedPagination } from "@/components/shared/numbered-pagination";
import { PageTitle } from "@/components/shared/page-title";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useCanEdit } from "@/hooks/use-me";
import { useKeepPageInRange, useLastResult, useListParams } from "@/hooks/use-list-params";
import { PAGE_SIZES } from "@/lib/list-params";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";

/* -------------------------------------------------------------------------- */
/* Meta                                                                       */
/* -------------------------------------------------------------------------- */

type Segment = "all" | "unread" | InteractionType;
type PlatformFilter = "all" | Platform;

const SEGMENTS: { key: Segment; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "all", icon: Inbox },
  { key: "unread", icon: Mail },
  { key: "comment", icon: MessageCircle },
  { key: "mention", icon: AtSign },
  { key: "reply", icon: CornerUpLeft },
  { key: "dm", icon: Mail },
];

const QUICK_REPLIES = ["thanks", "appreciate", "dmSent", "onIt"] as const;

const platformMeta: Record<Platform, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  instagram: { label: "Instagram", icon: Instagram },
  threads: { label: "Threads", icon: AtSign },
};

const sentimentMeta: Record<Sentiment, { dot: string; text: string }> = {
  pos: { dot: "bg-success-mark", text: "text-success-text" },
  neu: { dot: "bg-warning-mark", text: "text-warning-text" },
  neg: { dot: "bg-stage-failed-mark", text: "text-danger-text" },
};

function initials(name: string): string {
  const clean = name.replace(/^@/, "").replace(/[._-]+/g, " ").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}

/* -------------------------------------------------------------------------- */
/* Row                                                                        */
/* -------------------------------------------------------------------------- */

function PlatformBadge({ platform }: { platform: Platform }) {
  const { label, icon: Icon } = platformMeta[platform];
  return (
    <Badge variant="outline" className="gap-1 font-normal">
      <Icon className="size-3" />
      {label}
    </Badge>
  );
}

function Row({
  it,
  onOpen,
  onReply,
  onArchive,
  onDelete,
  readOnly,
}: {
  it: Interaction;
  onOpen: () => void;
  onReply: () => void;
  onArchive: () => void;
  onDelete: () => void;
  /** Viewers: the message opens, but there is no reply, archive or delete. */
  readOnly: boolean;
}) {
  const [replying, setReplying] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const unread = it.status === "unread";
  const sentiment = it.sentiment ? sentimentMeta[it.sentiment] : null;
  const { t, f } = useI18n();
  const ib = t.inbox;

  return (
    <div
      className={cn(
        "group rounded-lg border border-border/60 bg-card p-3 transition hover:border-border",
        unread && "bg-accent/30",
      )}
    >
      <div className="flex items-start gap-3">
        <Avatar className="size-9 shrink-0">
          {it.authorAvatar ? <AvatarImage src={it.authorAvatar} alt={it.author} /> : null}
          <AvatarFallback className="text-xs">{initials(it.author)}</AvatarFallback>
        </Avatar>

        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("truncate text-sm", unread ? "font-semibold" : "font-medium")}>
              {it.author}
            </span>
            {sentiment && it.sentiment ? (
              <span className="flex items-center" title={ib.sentiment[it.sentiment]}>
                <span className={cn("size-1.5 rounded-full", sentiment.dot)} />
                <span className="sr-only">{ib.sentiment[it.sentiment]}</span>
              </span>
            ) : null}
            <PlatformBadge platform={it.platform} />
            <Badge variant="secondary" className="font-normal">
              {ib.types[it.type]}
            </Badge>
            {it.status === "replied" ? (
              <Badge variant="outline" className="font-normal text-brand">
                {ib.replied}
              </Badge>
            ) : null}
            <span className="ml-auto text-xs text-muted-foreground">{f.relative(it.ts)}</span>
          </div>
          <p className={cn("mt-1 line-clamp-2 text-sm text-muted-foreground", unread && "text-foreground")}>
            {it.text}
          </p>
        </button>
      </div>

      {!readOnly && (
        <>
          <div className="mt-2 flex items-center gap-1 pl-12">
            {!replying ? (
              <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={() => setReplying(true)}>
                <CornerUpLeft className="size-3.5" />
                {ib.reply}
              </Button>
            ) : null}
            {it.status !== "archived" ? (
              <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={onArchive}>
                <Archive className="size-3.5" />
                {ib.archive}
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="size-3.5" />
              {t.common.delete}
            </Button>
          </div>

          {replying ? (
            <div className="mt-2 space-y-2 pl-12">
              <Textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={fmt(ib.replyTo, { name: it.author })}
                aria-label={fmt(ib.replyTo, { name: it.author })}
                rows={2}
                className="resize-none text-sm"
              />
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  className="h-7 gap-1.5 bg-brand text-brand-foreground text-xs hover:bg-brand/90"
                  disabled={!draft.trim()}
                  onClick={() => {
                    onReply();
                    setDraft("");
                    setReplying(false);
                  }}
                >
                  <Send className="size-3.5" />
                  {ib.send}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => {
                    setReplying(false);
                    setDraft("");
                  }}
                >
                  {t.common.cancel}
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* View                                                                       */
/* -------------------------------------------------------------------------- */

const SEGMENT_KEYS = SEGMENTS.map((s) => s.key);
const PLATFORMS: Platform[] = ["instagram", "threads"];

/** The Inbox's filters from the URL (?seg=unread&platform=threads&page=2&size=50). */
function readFilters(get: (key: string) => string | undefined) {
  const seg = get("seg");
  const platform = get("platform");
  return {
    segment: SEGMENT_KEYS.find((k) => k === seg) ?? "all",
    platform: PLATFORMS.find((p) => p === platform),
  };
}

export function InboxView() {
  const { dispatch } = useStore();
  const canEdit = useCanEdit();
  const { page, pageSize, get, set } = useListParams();
  const { segment, platform } = readFilters(get);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [openSnapshot, setOpenSnapshot] = React.useState<Interaction | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<string | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const { t, f } = useI18n();
  const ib = t.inbox;

  // The Inbox grows every day, so Convex returns one page at a time (newest first).
  const result = useQuery(api.interactions.page, { page, pageSize, segment, platform });
  const shown = useLastResult(result);
  const counts = useQuery(api.interactions.counts, { platform });
  useKeepPageInRange(page, result, set);

  const filtered = React.useMemo(() => withId<Interaction>(shown?.items), [shown]);

  // The sheet keeps showing an item that left the page (e.g. no longer unread).
  const open = openId ? filtered.find((i) => i.id === openId) ?? openSnapshot : null;

  const goToPage = (next: number) => {
    set({ page: next });
    listRef.current?.scrollIntoView({ block: "start" });
  };

  const markReplied = (it: Interaction) => {
    void dispatch({ type: "interaction.setStatus", id: it.id, status: "replied" }).then((ok) => {
      if (ok) toast.success(fmt(ib.repliedTo, { name: it.author }));
    });
  };
  const archive = (it: Interaction) => {
    void dispatch({ type: "interaction.setStatus", id: it.id, status: "archived" }).then((ok) => {
      if (ok) toast(ib.archived);
    });
    if (openId === it.id) setOpenId(null);
  };
  const remove = (id: string) => {
    setPendingDelete(null);
    if (openId === id) setOpenId(null);
    void dispatch({ type: "interaction.delete", id }).then((ok) => {
      if (ok) toast(ib.deleted);
    });
  };

  return (
    <div className="reveal space-y-6">
      <div className="space-y-1">
        <PageTitle>{ib.title}</PageTitle>
        <p className="text-sm text-muted-foreground">{ib.intro}</p>
        {!canEdit && <ReadOnlyNote className="mt-2" />}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label={ib.segmentsLabel} className="flex flex-wrap items-center gap-1.5">
          {SEGMENTS.map((s) => {
            const active = segment === s.key;
            const Icon = s.icon;
            return (
              <button
                key={s.key}
                type="button"
                aria-pressed={active}
                onClick={() => set({ seg: s.key })}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border/60 px-3 text-xs font-medium transition touch:min-h-11",
                  active
                    ? "border-transparent bg-brand text-brand-foreground"
                    : "bg-card text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                {ib.segments[s.key]}
                {counts && (
                  <span className={cn("text-xs tabular-nums", active ? "text-brand-foreground" : "text-muted-foreground")}>
                    {counts[s.key].capped
                      ? fmt(t.pagination.countCapped, { count: f.number(counts[s.key].count) })
                      : f.number(counts[s.key].count)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div role="group" aria-label={ib.platformsLabel} className="flex items-center gap-1.5">
          {(["all", "instagram", "threads"] as PlatformFilter[]).map((p) => {
            const active = (platform ?? "all") === p;
            return (
              <button
                key={p}
                type="button"
                aria-pressed={active}
                onClick={() => set({ platform: p })}
                className={cn(
                  "min-h-9 rounded-full border border-border/60 px-3 text-xs font-medium transition touch:min-h-11",
                  active
                    ? "border-transparent bg-foreground text-background"
                    : "bg-card text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                )}
              >
                {p === "all" ? ib.allPlatforms : platformMeta[p as Platform].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* List */}
      <div ref={listRef} className="scroll-mt-20" />
      {shown === undefined ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-lg" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border/60 bg-card/50 py-12 text-center">
          <Inbox className="size-8 text-muted-foreground/60" />
          <div className="space-y-1">
            <p className="text-sm font-medium">{ib.emptyTitle}</p>
            <p className="text-xs text-muted-foreground">{segment === "unread" ? ib.caughtUp : ib.noMatch}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((it) => (
            <Row
              key={it.id}
              it={it}
              onOpen={() => {
                setOpenId(it.id);
                setOpenSnapshot(it);
                if (canEdit && it.status === "unread") {
                  dispatch({ type: "interaction.setStatus", id: it.id, status: "replied" });
                }
              }}
              onReply={() => markReplied(it)}
              onArchive={() => archive(it)}
              onDelete={() => setPendingDelete(it.id)}
              readOnly={!canEdit}
            />
          ))}
        </div>
      )}

      {shown && shown.total > 0 && (
        <div className="space-y-3">
          {shown.capped && (
            <p className="text-xs text-muted-foreground">
              {fmt(t.pagination.capped, { count: f.number(PAGE_SCAN_CAP) })}
            </p>
          )}
          <NumberedPagination
            page={shown.page}
            totalPages={shown.totalPages}
            total={shown.total}
            pageSize={shown.pageSize}
            onPageChange={goToPage}
            onPageSizeChange={(size) => set({ size })}
            pageSizeOptions={PAGE_SIZES}
          />
        </div>
      )}

      {/* Detail sheet */}
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full sm:max-w-md">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <Avatar className="size-7">
                    {open.authorAvatar ? <AvatarImage src={open.authorAvatar} alt={open.author} /> : null}
                    <AvatarFallback className="text-xs">{initials(open.author)}</AvatarFallback>
                  </Avatar>
                  {open.author}
                </SheetTitle>
                <SheetDescription>
                  {ib.types[open.type]} · {platformMeta[open.platform].label} · {f.date(open.ts)}
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-4 px-4">
                {open.sentiment ? (
                  <Badge variant="outline" className={cn("gap-1.5", sentimentMeta[open.sentiment].text)}>
                    <span className={cn("size-1.5 rounded-full", sentimentMeta[open.sentiment].dot)} />
                    {ib.sentiment[open.sentiment]}
                  </Badge>
                ) : null}
                <p className="text-sm leading-relaxed">{open.text}</p>
                {canEdit && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">{ib.quickReplies}</p>
                      <div className="flex flex-wrap gap-2">
                        {QUICK_REPLIES.map((q) => (
                          <Button
                            key={q}
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => markReplied(open)}
                          >
                            {ib.quick[q]}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {canEdit ? (
                <SheetFooter className="flex-row gap-2">
                  <Button
                    className="flex-1 gap-1.5 bg-brand text-brand-foreground hover:bg-brand/90"
                    onClick={() => markReplied(open)}
                  >
                    <Send className="size-4" />
                    {ib.markReplied}
                  </Button>
                  <Button variant="outline" className="gap-1.5" onClick={() => archive(open)}>
                    <Archive className="size-4" />
                    {ib.archive}
                  </Button>
                </SheetFooter>
              ) : (
                <SheetFooter>
                  <ReadOnlyNote />
                </SheetFooter>
              )}
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Delete confirm */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ib.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>{ib.deleteBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => pendingDelete && remove(pendingDelete)}
            >
              {t.common.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
