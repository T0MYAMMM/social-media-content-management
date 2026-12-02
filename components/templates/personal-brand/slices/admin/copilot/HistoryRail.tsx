"use client";

import * as React from "react";
import { MessageSquarePlus, Search, Trash2 } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { NumberedPagination } from "@/components/shared/numbered-pagination";
import { useNow } from "@/hooks/use-now";
import { filterSessions, groupSessionsByDay } from "@/lib/copilot-history";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

type SessionId = Id<"copilotSessions">;
type Session = { _id: SessionId; title: string; startedAt: number };
type Paging = { page: number; totalPages: number; total: number; pageSize: number };

/**
 * Chat history: new chat, a title search, chats grouped by day, and the
 * numbered pages. The same rail sits beside the chat on wide screens and
 * in a sheet on phones. The search covers the chats on the open page.
 */
export function HistoryRail({
  sessions,
  paging,
  activeId,
  canEdit,
  onSelect,
  onNewChat,
  onDelete,
  onPageChange,
}: {
  sessions: Session[] | undefined;
  paging: Paging | undefined;
  activeId: SessionId | null;
  canEdit: boolean;
  onSelect: (id: SessionId) => void;
  onNewChat: () => void;
  onDelete: (id: SessionId) => void;
  onPageChange: (page: number) => void;
}) {
  const c = useT().copilot;
  const [query, setQuery] = React.useState("");
  // A minute clock, so Today and Yesterday move on past midnight.
  const now = useNow(60_000);
  const groups = React.useMemo(
    () => (sessions ? groupSessionsByDay(filterSessions(sessions, query), now) : undefined),
    [sessions, query, now],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 p-3">
        {canEdit && (
          <Button variant="outline" className="w-full justify-start" onClick={onNewChat}>
            <MessageSquarePlus />
            {c.newChat}
          </Button>
        )}
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={c.searchChats}
            aria-label={c.searchChats}
            className="pl-9"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {groups === undefined ? (
          <div className="space-y-1.5 px-1">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : sessions?.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{c.noChats}</p>
        ) : groups.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{c.noMatches}</p>
        ) : (
          groups.map((g) => (
            <section key={g.id} aria-label={c[g.id]} className="mt-2 first:mt-0">
              <h3 className="px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground">{c[g.id]}</h3>
              <ul className="space-y-0.5">
                {g.items.map((s) => (
                  <li
                    key={s._id}
                    className={cn(
                      "group/chat flex items-center rounded-lg",
                      activeId === s._id ? "bg-surface-2 text-accent-ink" : "hover:bg-surface-2",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(s._id)}
                      aria-current={activeId === s._id ? "true" : undefined}
                      title={s.title}
                      className={cn(
                        "min-h-10 min-w-0 flex-1 truncate rounded-lg px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        activeId === s._id && "font-semibold",
                      )}
                    >
                      {s.title}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        aria-label={fmt(c.deleteChat, { title: s.title })}
                        onClick={() => onDelete(s._id)}
                        className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-opacity hover:text-danger-text focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/chat:opacity-100"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      {paging && paging.totalPages > 1 && (
        <NumberedPagination
          compact
          className="border-t border-border/60 px-3 py-2"
          page={paging.page}
          totalPages={paging.totalPages}
          total={paging.total}
          pageSize={paging.pageSize}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}
