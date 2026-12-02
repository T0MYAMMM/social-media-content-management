"use client";

import * as React from "react";
import { Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { nid, useIdeas, useStore } from "@/components/templates/personal-brand/shared/store";
import type {
  ContentIdea,
  ContentItem,
  IdeaStatus,
} from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { SeedGlyph } from "@/components/shared/stage-glyph";
import { cn } from "@/lib/utils";
import { IdeaCard } from "./IdeaCard";
import { IdeaFormDialog } from "./IdeaFormDialog";
import { PageTitle } from "@/components/shared/page-title";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useCanEdit } from "@/hooks/use-me";

const COLUMNS: IdeaStatus[] = ["spark", "exploring", "approved", "archived"];

/** Ideation board — a Kanban of content ideas across four maturity columns. */
export function IdeasView() {
  const { dispatch } = useStore();
  const canEdit = useCanEdit();
  const ideas = useIdeas();
  const { t, f } = useI18n();
  const i18n = t.ideas;

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ContentIdea | null>(null);

  const byStatus = React.useMemo(() => {
    const map: Record<IdeaStatus, ContentIdea[]> = {
      spark: [],
      exploring: [],
      approved: [],
      archived: [],
    };
    for (const idea of ideas) map[idea.status].push(idea);
    for (const key of Object.keys(map) as IdeaStatus[]) {
      map[key].sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);
    }
    return map;
  }, [ideas]);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (idea: ContentIdea) => {
    setEditing(idea);
    setDialogOpen(true);
  };

  const handleSubmit = (idea: ContentIdea) => {
    const isNew = !ideas.some((i) => i.id === idea.id);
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

  return (
    <div className="reveal space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <PageTitle>{i18n.title}</PageTitle>
          <p className="text-sm text-muted-foreground">
            {i18n.intro}
            <span className="ml-2 tabular-nums text-muted-foreground">{f.plural(ideas.length, i18n.count)}</span>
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
            <Button onClick={openNew}>
              <Plus />
              {i18n.newIdea}
            </Button>
          </div>
        ) : (
          <ReadOnlyNote />
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((status) => {
          const list = byStatus[status];
          return (
            <section
              key={status}
              className="flex min-h-[12rem] flex-col rounded-xl bg-muted p-3"
            >
              <header className="mb-3 flex items-center justify-between px-0.5">
                <div className="flex items-start gap-2">
                  {/* Every idea status sits in the ideation stage: the seed, muted once archived. */}
                  <SeedGlyph
                    size={18}
                    className={cn("mt-0.5", status === "archived" ? "text-muted-foreground" : "text-stage-ideation-mark")}
                  />
                  <div>
                    <h2 className="text-base font-semibold">{t.ideaStatus[status]}</h2>
                    <p className="text-xs text-muted-foreground">{i18n.hints[status]}</p>
                  </div>
                </div>
                <span className="rounded-full border-[1.5px] border-current px-2 py-0.5 text-xs font-bold tabular-nums">
                  {list.length}
                </span>
              </header>

              <div className="flex flex-1 flex-col gap-2.5">
                {list.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong py-8 text-center">
                    <SeedGlyph size={20} className="text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">{i18n.emptyColumn}</p>
                  </div>
                ) : (
                  list.map((idea) => (
                    <IdeaCard
                      key={idea.id}
                      idea={idea}
                      onMove={handleMove}
                      onEdit={openEdit}
                      onDelete={handleDelete}
                      onSendToStudio={handleSendToStudio}
                      readOnly={!canEdit}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      <IdeaFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
