"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAction, useMutation, useQuery } from "convex/react";
import { Database, History, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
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
import { PageTitle } from "@/components/shared/page-title";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useBrand } from "@/components/templates/personal-brand/shared/store";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { logError } from "@/lib/shared/error";
import { useCanEdit } from "@/hooks/use-me";
import { starterPrompts, titleFromPrompt } from "@/lib/copilot-history";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { useKeepPageInRange, useLastResult, useListParams } from "@/hooks/use-list-params";
import { EmptyChat, MessageRow, ThinkingRow } from "./ChatParts";
import { Composer } from "./Composer";
import { HistoryRail } from "./HistoryRail";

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
  const brand = useBrand();
  const router = useRouter();

  const [activeId, setActiveId] = React.useState<SessionId | null>(null);
  // "New chat" opens a blank chat; it is saved (and named) by its first message.
  const [draft, setDraft] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [reindexing, setReindexing] = React.useState(false);
  const [generating, setGenerating] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  // Size of the knowledge index, known once it has been rebuilt here.
  const [indexedCount, setIndexedCount] = React.useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  // The chat waiting for "Delete" in the confirm dialog (kept while it animates closed).
  const [pendingDelete, setPendingDelete] = React.useState<{ id: SessionId; title: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const { t, f } = useI18n();
  const canEdit = useCanEdit();
  const c = t.copilot;
  const say = (msg: string) => translateServerMessage(msg, t);

  const messages = useQuery(api.copilot.messages, activeId ? { sessionId: activeId } : "skip");
  const starters = starterPrompts(brand?.pillars, Object.values(c.pillarStarters), Object.values(c.starters));

  const scrollRef = React.useRef<HTMLDivElement>(null);
  const composerRef = React.useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, pending]);

  // Open the newest chat on the page unless a blank one was asked for.
  if (!activeId && !draft && sessions && sessions.length > 0) {
    setActiveId(sessions[0]._id);
  }

  function selectSession(id: SessionId) {
    setActiveId(id);
    setDraft(false);
    setNotice(null);
    setHistoryOpen(false);
  }

  function handleNewChat() {
    setActiveId(null);
    setDraft(true);
    set({ page: 1 }); // the chat lands at the top of page 1 once saved
    setInput("");
    setNotice(null);
    setHistoryOpen(false);
    composerRef.current?.focus();
  }

  function askDelete(id: SessionId) {
    const title = sessions?.find((s) => s._id === id)?.title ?? c.newChat;
    setPendingDelete({ id, title });
    setConfirmOpen(true);
  }

  async function handleDelete(id: SessionId) {
    try {
      await removeSession({ id });
      if (activeId === id) setActiveId(null);
      toast.success(c.chatDeleted);
    } catch (e) {
      logError("copilot", e, { action: "copilot.removeSession" });
      toast.error(c.deleteChatFailed, { description: errorMessage(e, t) });
    }
  }

  async function ensureSession(prompt: string): Promise<SessionId> {
    if (activeId) return activeId;
    const id = (await startSession({ title: titleFromPrompt(prompt, c.newChat) })) as SessionId;
    setActiveId(id);
    setDraft(false);
    return id;
  }

  async function send(text: string) {
    const prompt = text.trim();
    if (!prompt || pending) return;

    setPending(true);
    setInput("");
    setNotice(null);

    try {
      const sessionId = await ensureSession(prompt);
      // History from the current thread (before this turn).
      const history = (messages ?? []).map((m) => ({ role: m.role, content: m.content }));
      // Optimistically persist the user turn.
      await addMessage({ sessionId, role: "user", content: prompt });
      const res = await chat({ prompt, history });
      if (res.ok) {
        await addMessage({ sessionId, role: "assistant", content: res.text, sources: res.sources });
      } else {
        setNotice(say(res.notice));
        await addMessage({ sessionId, role: "assistant", content: say(res.notice) });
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
        setIndexedCount(res.count);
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
        toast.success(f.plural(res.created, c.created), {
          action: {
            label: c.viewIdeas,
            onClick: () => router.push("/dashboard/admin/ideas"),
          },
        });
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

  const rail = (
    <HistoryRail
      sessions={sessions}
      paging={sessionsPage}
      activeId={activeId}
      canEdit={canEdit}
      onSelect={selectSession}
      onNewChat={handleNewChat}
      onDelete={askDelete}
      onPageChange={(next) => set({ page: next })}
    />
  );
  const showEmpty = !activeId || (messages !== undefined && messages.length === 0);

  return (
    // Fills the main area below the top bar (h-14) and its padding, so only
    // the thread and the rail scroll, never the page.
    <div className="reveal flex h-[calc(100dvh-5.5rem)] flex-col gap-4 md:h-[calc(100dvh-6.5rem)]">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <PageTitle>{c.title}</PageTitle>
          <p className="hidden text-sm text-muted-foreground sm:block">{c.intro}</p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="md:hidden"
            onClick={() => setHistoryOpen(true)}
            aria-label={c.openHistory}
          >
            <History />
            {c.history}
          </Button>
          {canEdit && (
            <>
              <Button variant="ghost" size="sm" onClick={handleReindex} disabled={reindexing} aria-label={c.reindex}>
                {reindexing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                <span className="hidden sm:inline">{c.reindex}</span>
              </Button>
              <Button variant="ghost" size="sm" onClick={handleGenerate} disabled={generating} aria-label={c.generate}>
                {generating ? <Loader2 className="animate-spin" /> : <Sparkles className="text-accent-ink" />}
                <span className="hidden sm:inline">{c.generate}</span>
              </Button>
            </>
          )}
        </div>
      </header>

      {!canEdit && <ReadOnlyNote message={c.viewerNote} className="self-start" />}

      {notice ? (
        <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-surface-2 px-3 py-2 text-sm text-muted-foreground">
          <Database className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-border/70 bg-card">
        <aside aria-label={c.history} className="hidden w-64 shrink-0 border-r border-border/60 bg-surface-2/40 md:block">
          {rail}
        </aside>

        <section aria-label={c.title} className="flex min-w-0 flex-1 flex-col">
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
              {showEmpty ? (
                <EmptyChat
                  readOnly={!canEdit}
                  starters={pending ? [] : starters}
                  indexedCount={indexedCount}
                  onPick={(prompt) => void send(prompt)}
                />
              ) : (
                messages?.map((m) => (
                  <MessageRow key={m._id} role={m.role} content={m.content} sourceCount={m.sources?.length ?? 0} />
                ))
              )}
              {pending ? <ThinkingRow /> : null}
            </div>
          </div>

          {canEdit && (
            <div className="px-3 pt-1 pb-3 sm:px-6 sm:pb-4">
              <Composer
                value={input}
                onChange={setInput}
                onSend={() => void send(input)}
                pending={pending}
                textareaRef={composerRef}
              />
            </div>
          )}
        </section>
      </div>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="w-[85vw] max-w-xs gap-0 p-0">
          <SheetHeader className="border-b border-border/60">
            <SheetTitle>{c.history}</SheetTitle>
            <SheetDescription className="sr-only">{c.openHistory}</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1">{rail}</div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{c.deleteChatTitle}</AlertDialogTitle>
            <AlertDialogDescription>{fmt(c.deleteChatBody, { title: pendingDelete?.title ?? "" })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingDelete) void handleDelete(pendingDelete.id);
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {t.common.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
