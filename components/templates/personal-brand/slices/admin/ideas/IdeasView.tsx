"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { ArrowLeft, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { PAGE_SCAN_CAP } from "@/convex/lib/paging";
import { nid, useStore, withId } from "@/components/templates/personal-brand/shared/store";
import type {
  ContentIdea,
  ContentItem,
  IdeaStatus,
} from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SeedGlyph } from "@/components/shared/stage-glyph";
import { EmptyState } from "@/components/templates/_shared/ui/empty-state";
import { NumberedPagination } from "@/components/shared/numbered-pagination";
import { cn } from "@/lib/utils";
import { IdeaCard } from "./IdeaCard";
import { IdeaFormDialog } from "./IdeaFormDialog";
import { PageTitle } from "@/components/shared/page-title";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useCanEdit } from "@/hooks/use-me";
import { useKeepPageInRange, useLastResult, useListParams } from "@/hooks/use-list-params";
import { PAGE_SIZES } from "@/lib/list-params";

const COLUMNS: IdeaStatus[] = ["spark", "exploring", "approved", "archived"];
/** Cards per board column; the rest open as a paged list ("Show all"). */
const BOARD_LIMIT = 20;

type CardHandlers = {
  onMove: (id: string, status: IdeaStatus) => void;
  onEdit: (idea: ContentIdea) => void;
  onDelete: (id: string) => void;
  onSendToStudio: (idea: ContentIdea) => void;
  readOnly: boolean;
};

/**
 * Ideation — a Kanban of content ideas across four maturity columns. Each
 * column shows its best-scored ideas; "Show all" opens that column as a list
 * with numbered pages (`?status=`), read a page at a time from Convex.
 */
export function IdeasView() {
  const { dispatch } = useStore();
  const canEdit = useCanEdit();
  const { t, f } = useI18n();
  const i18n = t.ideas;
  const { page, pageSize, get, set } = useListParams();
  const focus = COLUMNS.find((s) => s === get("status"));

  const board = useQuery(api.ideas.board, focus ? "skip" : { limit: BOARD_LIMIT });
  const counts = useQuery(api.ideas.counts);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ContentIdea | null>(null);

  const total = counts && COLUMNS.reduce((sum, s) => sum + counts[s].count, 0);
  const totalCapped = !!counts && COLUMNS.some((s) => counts[s].capped);
  const countLabel = (count: number, capped: boolean) =>
    capped ? fmt(t.pagination.countCapped, { count: f.number(count) }) : f.number(count);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (idea: ContentIdea) => {
    setEditing(idea);
    setDialogOpen(true);
  };

  const handleSubmit = (idea: ContentIdea) => {
    const isNew = !editing;
    void dispatch({ type: "idea.upsert", idea }).then((ok) => {
      if (ok) toast.success(isNew ? i18n.captured : i18n.updated);
    });
  };

  const handleMove = (id: string, status: IdeaStatus) => {
    void dispatch({ type: "idea.setStatus", id, status }).then((ok) => {
      if (ok) toast.success(fmt(i18n.movedTo, { status: t.ideaStatus[status] }));
    });
  };

  const handleDelete = (id: string) => {
    void dispatch({ type: "idea.delete", id }).then((ok) => {
      if (ok) toast.success(i18n.deleted);
    });
  };

  const handleSendToStudio = (idea: ContentIdea) => {
    const item: ContentItem = {
      id: nid("item"),
      title: idea.title,
      platform: idea.platform ?? "instagram",
      format: "post",
      caption: idea.hook,
      mediaAssetIds: [],
      ideaId: idea.id,
      stage: "production",
      createdAt: Date.now(),
    };
    void dispatch({ type: "item.upsert", item }).then((ok) => {
      if (ok) toast.success(i18n.sentToStudio);
    });
  };

  const handlers: CardHandlers = {
    onMove: handleMove,
    onEdit: openEdit,
    onDelete: handleDelete,
    onSendToStudio: handleSendToStudio,
    readOnly: !canEdit,
  };

  return (
    <div className="reveal space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <PageTitle>{i18n.title}</PageTitle>
          <p className="text-sm text-muted-foreground">
            {i18n.intro}
            {total !== undefined && (
              <span className="ml-2 tabular-nums text-muted-foreground">
                {f.plural(total, i18n.count, { count: countLabel(total, totalCapped) })}
              </span>
            )}
          </p>
        </div>
        {canEdit ? (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => toast(i18n.generateToast)}
            >
              <Sparkles className="text-brand" />
              {i18n.generate}
            </Button>
            <Button onClick={openNew} data-tour="ideas.new">
              <Plus />
              {i18n.newIdea}
            </Button>
          </div>
        ) : (
          <ReadOnlyNote />
        )}
      </div>

      {focus ? (
        <IdeaColumnList
          status={focus}
          page={page}
          pageSize={pageSize}
          set={set}
          handlers={handlers}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((status) => {
            const col = board?.[status];
            const list = withId<ContentIdea>(col?.items);
            return (
              <section key={status} data-tour="ideas.column" className="flex min-h-[12rem] flex-col rounded-xl bg-muted p-3">
                <ColumnHeader status={status} count={col && countLabel(col.count, col.capped)} />

                <div className="flex flex-1 flex-col gap-2.5">
                  {!col ? (
                    Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28 w-full rounded-lg" />)
                  ) : list.length === 0 ? (
                    <EmptyState
                      size="compact"
                      className="flex-1"
                      title={i18n.emptyColumn}
                      // New ideas start as sparks, so that column offers the action.
                      cta={status === "spark" ? { label: t.emptyStates.ideas.sparkCta, onClick: openNew } : undefined}
                      canAct={canEdit}
                      hint={status === "spark" ? t.emptyStates.ideas.sparkHint : undefined}
                    />
                  ) : (
                    list.map((idea) => <IdeaCard key={idea.id} idea={idea} {...handlers} />)
                  )}
                </div>

                {col && col.count > list.length && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2.5 w-full"
                    onClick={() => set({ status })}
                  >
                    {fmt(i18n.showAll, { count: countLabel(col.count, col.capped) })}
                  </Button>
                )}
              </section>
            );
          })}
        </div>
      )}

      <IdeaFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

/** A column's glyph, name, hint and size. */
function ColumnHeader({ status, count }: { status: IdeaStatus; count?: string }) {
  const { t } = useI18n();
  return (
    <header className="mb-3 flex items-center justify-between gap-3 px-0.5">
      <div className="flex items-start gap-2">
        {/* Every idea status sits in the ideation stage: the seed, muted once archived. */}
        <SeedGlyph
          size={18}
          className={cn("mt-0.5", status === "archived" ? "text-muted-foreground" : "text-stage-ideation-mark")}
        />
        <div>
          <h2 className="text-base font-semibold">{t.ideaStatus[status]}</h2>
          <p className="text-xs text-muted-foreground">{t.ideas.hints[status]}</p>
        </div>
      </div>
      {count !== undefined && (
        <span className="rounded-full border-[1.5px] border-current px-2 py-0.5 text-xs font-bold tabular-nums">
          {count}
        </span>
      )}
    </header>
  );
}

/** One column opened in full: its ideas a page at a time, best score first. */
function IdeaColumnList({
  status,
  page,
  pageSize,
  set,
  handlers,
}: {
  status: IdeaStatus;
  page: number;
  pageSize: number;
  set: ReturnType<typeof useListParams>["set"];
  handlers: CardHandlers;
}) {
  const { t, f } = useI18n();
  const i18n = t.ideas;
  const listRef = React.useRef<HTMLDivElement>(null);
  const result = useQuery(api.ideas.page, { status, page, pageSize });
  const shown = useLastResult(result);
  useKeepPageInRange(page, result, set);
  const list = React.useMemo(() => withId<ContentIdea>(shown?.items), [shown]);

  const goToPage = (next: number) => {
    set({ page: next });
    listRef.current?.scrollIntoView({ block: "start" });
  };

  return (
    <section ref={listRef} className="scroll-mt-20 space-y-4 rounded-xl bg-muted p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Button variant="ghost" size="sm" className="-ml-1" onClick={() => set({ status: undefined })}>
          <ArrowLeft />
          {i18n.backToBoard}
        </Button>
      </div>
      <ColumnHeader
        status={status}
        count={
          shown &&
          (shown.capped ? fmt(t.pagination.countCapped, { count: f.number(shown.total) }) : f.number(shown.total))
        }
      />

      {!shown ? (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-lg" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState size="compact" className="py-12" title={i18n.emptyColumn} />
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-4">
          {list.map((idea) => (
            <IdeaCard key={idea.id} idea={idea} {...handlers} />
          ))}
        </div>
      )}

      {shown && shown.total > 0 && (
        <div className="space-y-3">
          {shown.capped && (
            <p className="text-xs text-muted-foreground">{fmt(i18n.capped, { count: f.number(PAGE_SCAN_CAP) })}</p>
          )}
          <NumberedPagination
            page={shown.page}
            totalPages={shown.totalPages}
            total={shown.total}
            pageSize={shown.pageSize}
            onPageChange={goToPage}
            onPageSizeChange={(size) => set({ size })}
            pageSizeOptions={PAGE_SIZES}
            pageSizeLabel={t.pagination.itemsPerPage}
          />
        </div>
      )}
    </section>
  );
}
