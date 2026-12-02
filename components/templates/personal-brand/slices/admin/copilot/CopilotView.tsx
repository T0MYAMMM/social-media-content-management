"use client";

import * as React from "react";
import Link from "next/link";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  ArrowUp,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Sparkles,
  Trash2,
  Database,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PageTitle } from "@/components/shared/page-title";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useCanEdit } from "@/hooks/use-me";
import { fmt } from "@/lib/i18n/format";
import { useI18n, useT } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { NumberedPagination } from "@/components/shared/numbered-pagination";
import { useKeepPageInRange, useLastResult, useListParams } from "@/hooks/use-list-params";

type SessionId = Id<"copilotSessions">;

/** Chats per page in the history rail (narrow, so no page-size menu). */
const SESSIONS_PAGE_SIZE = 20;

export function CopilotView() {
  // Chat history grows without bound, so the rail reads one page at a time.
  const { page, set } = useListParams();
  const sessionsResult = useQuery(api.copilot.sessionsPage, { page, pageSize: SESSIONS_PAGE_SIZE });
  const sessionsPage = useLastResult(sessionsResult);
  const sessions = sessionsPage?.items;
  useKeepPageInRange(page, sessionsResult, set);
  const startSession = useMutation(api.copilot.startSession);
  const addMessage = useMutation(api.copilot.addMessage);
  const removeSession = useMutation(api.copilot.removeSession);
  const chat = useAction(api.features.copilot.chat.chat);
  const reindex = useAction(api.features.copilot.indexer.reindex);
  const generateIdeas = useAction(api.features.copilot.generate.generateIdeas);

  const [activeId, setActiveId] = React.useState<SessionId | null>(null);
  const [input, setInput] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [reindexing, setReindexing] = React.useState(false);
  const [generating, setGenerating] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const { t, f } = useI18n();
  const canEdit = useCanEdit();
  const c = t.copilot;
  const say = (msg: string) => translateServerMessage(msg, t);

  const messages = useQuery(
    api.copilot.messages,
    activeId ? { sessionId: activeId } : "skip",
  );

  const scrollRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, pending]);

  // Auto-select the newest session on the page when none is active.
  if (!activeId && sessions && sessions.length > 0) {
    setActiveId(sessions[0]._id);
  }

  async function ensureSession(): Promise<SessionId> {
    if (activeId) return activeId;
    const id = (await startSession({ title: c.newChat })) as SessionId;
    setActiveId(id);
    return id;
  }

  async function handleNewChat() {
    const id = (await startSession({ title: c.newChat })) as SessionId;
    setActiveId(id);
    set({ page: 1 }); // the new chat is the newest, at the top of page 1
    setInput("");
    setNotice(null);
  }

  async function handleDelete(id: SessionId) {
    await removeSession({ id });
    if (activeId === id) setActiveId(null);
    toast.success(c.chatDeleted);
  }

  async function handleSend() {
    const prompt = input.trim();
    if (!prompt || pending) return;

    setPending(true);
    setInput("");
    setNotice(null);

    try {
      const sessionId = await ensureSession();

      // History from the current thread (before this turn).
      const history = (messages ?? []).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      // Optimistically persist the user turn.
      await addMessage({ sessionId, role: "user", content: prompt });

      const res = await chat({ prompt, history });

      if (res.ok) {
        await addMessage({
          sessionId,
          role: "assistant",
          content: res.text,
          sources: res.sources,
        });
      } else {
        setNotice(say(res.notice));
        await addMessage({
          sessionId,
          role: "assistant",
          content: say(res.notice),
        });
        toast.error(say(res.notice));
      }
    } catch (err) {
      toast.error(fmt(c.failed, { error: String(err) }));
    } finally {
      setPending(false);
    }
  }

  async function handleReindex() {
    setReindexing(true);
    try {
      const res = await reindex({});
      if (res.ok) {
        toast.success(f.plural(res.count, c.indexed));
        setNotice(null);
      } else {
        setNotice(say(res.notice));
        toast.error(say(res.notice));
      }
    } catch (err) {
      toast.error(fmt(c.reindexFailed, { error: String(err) }));
    } finally {
      setReindexing(false);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    try {
      const res = await generateIdeas({});
      if (res.ok) {
        toast.success(
          f.plural(res.created, c.created),
          {
            action: {
              label: c.viewIdeas,
              onClick: () => {
                window.location.href = "/dashboard/admin/ideas";
              },
            },
          },
        );
        setNotice(null);
      } else {
        setNotice(say(res.notice));
        toast.error(say(res.notice));
      }
    } catch (err) {
      toast.error(fmt(c.generateFailed, { error: String(err) }));
    } finally {
      setGenerating(false);
    }
  }

  function onComposerKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  }

  return (
    <div className="reveal flex h-[calc(100vh-9rem)] flex-col gap-4">
      {/* Header + toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <PageTitle>{c.title}</PageTitle>
          <p className="text-sm text-muted-foreground">{c.intro}</p>
        </div>
        {canEdit ? (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={handleReindex}
              disabled={reindexing}
            >
              {reindexing ? (
                <Loader2 className="animate-spin" />
              ) : (
                <RefreshCw className="text-brand" />
              )}
              {c.reindex}
            </Button>
            <Button
              className="bg-brand text-brand-foreground hover:bg-brand/90"
              onClick={handleGenerate}
              disabled={generating}
            >
              {generating ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Sparkles />
              )}
              {c.generate}
            </Button>
          </div>
        ) : (
          <ReadOnlyNote message={c.viewerNote} />
        )}
      </div>

      {notice ? (
        <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          <Database className="mt-0.5 size-4 shrink-0 text-brand" />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-[16rem_1fr]">
        {/* Sessions sidebar */}
        <Card className="hidden min-h-0 flex-col p-2 md:flex">
          {canEdit && (
            <Button
              variant="outline"
              className="mb-2 justify-start"
              onClick={handleNewChat}
            >
              <MessageSquarePlus />
              {c.newChat}
            </Button>
          )}
          <ScrollArea className="min-h-0 flex-1">
            <div className="flex flex-col gap-1 pr-1">
              {sessions === undefined ? (
                <>
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </>
              ) : sessions.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                  {c.noChats}
                </p>
              ) : (
                sessions.map((s) => (
                  <div
                    key={s._id}
                    className={cn(
                      "group flex items-center gap-1 rounded-md px-1",
                      activeId === s._id
                        ? "bg-accent font-semibold text-accent-ink"
                        : "hover:bg-accent",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveId(s._id)}
                      className="flex-1 truncate px-2 py-2 text-left text-sm"
                    >
                      {s.title}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        aria-label={fmt(c.deleteChat, { title: s.title })}
                        onClick={() => handleDelete(s._id)}
                        className="grid size-8 shrink-0 place-items-center rounded-sm text-muted-foreground transition hover:text-danger-text"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
          {sessionsPage && sessionsPage.totalPages > 1 && (
            <NumberedPagination
              compact
              className="mt-2 border-t border-border/60 pt-2"
              page={sessionsPage.page}
              totalPages={sessionsPage.totalPages}
              total={sessionsPage.total}
              pageSize={sessionsPage.pageSize}
              onPageChange={(next) => set({ page: next })}
            />
          )}
        </Card>

        {/* Chat thread */}
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
              {!activeId || (messages?.length ?? 0) === 0 ? (
                <EmptyState readOnly={!canEdit} />
              ) : (
                messages?.map((m) => (
                  <MessageBubble
                    key={m._id}
                    role={m.role}
                    content={m.content}
                    sourceCount={m.sources?.length ?? 0}
                  />
                ))
              )}
              {pending ? (
                <div className="flex items-center gap-2 self-start rounded-2xl border border-border/60 bg-card px-3 py-2 text-sm text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" />
                  {c.thinking}
                </div>
              ) : null}
            </div>
          </div>

          {/* Composer (editors and up) */}
          {canEdit && (
            <div className="border-t border-border/60 p-3">
              <div className="mx-auto flex max-w-2xl items-end gap-2">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onComposerKeyDown}
                  placeholder={c.composerPlaceholder}
                  aria-label={c.composerPlaceholder}
                  rows={1}
                  className="max-h-40 min-h-[2.75rem] flex-1 resize-none rounded-md border-[1.5px] border-input bg-card px-3 py-2.5 text-sm transition placeholder:text-muted-foreground focus:border-ring"
                />
                <Button
                  size="icon"
                  className="size-11 shrink-0 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
                  onClick={handleSend}
                  disabled={pending || !input.trim()}
                  aria-label={c.send}
                >
                  {pending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <ArrowUp />
                  )}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function EmptyState({ readOnly }: { readOnly: boolean }) {
  const c = useT().copilot;
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-brand/10 text-brand">
        <Sparkles className="size-5" />
      </div>
      <h2 className="text-lg font-semibold tracking-tight">
        {readOnly ? c.viewerEmptyTitle : c.emptyTitle}
      </h2>
      <p className="max-w-sm text-sm text-muted-foreground">{readOnly ? c.viewerEmptyBody : c.emptyBody}</p>
    </div>
  );
}

function MessageBubble({
  role,
  content,
  sourceCount,
}: {
  role: "user" | "assistant";
  content: string;
  sourceCount: number;
}) {
  const isUser = role === "user";
  const { t, f } = useI18n();
  return (
    <div className={cn("flex flex-col", isUser ? "items-end" : "items-start")}>
      <div
        className={cn(
          "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
          isUser
            ? "bg-surface-2 text-foreground"
            : "border border-border bg-card text-foreground",
        )}
      >
        {content}
      </div>
      {!isUser && sourceCount > 0 ? (
        <Badge
          variant="outline"
          className="mt-1.5 gap-1 border-border text-xs font-normal text-muted-foreground"
        >
          <Database className="size-3 text-muted-foreground" />
          {f.plural(sourceCount, t.copilot.grounded)}
        </Badge>
      ) : null}
    </div>
  );
}
