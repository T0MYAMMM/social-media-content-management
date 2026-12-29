"use client";

import * as React from "react";
import {
  FileText,
  ImagePlus,
  PenLine,
  Plus,
  Save,
  Send,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { logError } from "@/lib/shared/error";
import {
  useStore,
  withId,
} from "@/components/templates/personal-brand/shared/store";
import type {
  ContentItem,
  Format,
  Platform,
} from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PageTitle } from "@/components/shared/page-title";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  type EditorMode,
  type Slide,
  parseBodyBlocks,
} from "./bodyBlocks";
import { MediaPickerDialog } from "./MediaPickerDialog";
import { useMediaByIds } from "@/components/templates/personal-brand/shared/use-media-by-ids";
import { PostPreview } from "./PostPreview";
import { PostProblems } from "./PostProblems";
import { checkPost } from "./postCheck";
import { PublishPanel } from "./PublishPanel";
import { SlidesEditor } from "./SlidesEditor";
import { StatusChip } from "../pipeline/StatusChip";
import { fmt } from "@/lib/i18n/format";
import { useI18n, useT } from "@/lib/i18n/provider";
import { platformMeta } from "../pipeline/shared";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useCanEdit } from "@/hooks/use-me";
import { useCursorPages } from "@/hooks/use-cursor-pages";

const FORMATS: Format[] = ["post", "reel", "carousel", "story", "thread"];
const STORY_FORMATS = new Set<Format>(["carousel", "story", "thread"]);
/** Drafts the rail loads at first and per "Load more". */
const DRAFTS_STEP = 30;

type Draft = {
  title: string;
  platform: Platform;
  format: Format;
  caption: string;
  mode: EditorMode;
  outline: string;
  slides: Slide[];
  mediaAssetIds: string[];
};

function draftFromItem(item: ContentItem): Draft {
  const blocks = parseBodyBlocks(item.bodyBlocks);
  const forceStory = STORY_FORMATS.has(item.format);
  const mode: EditorMode = blocks?.mode ?? (forceStory ? "story" : "sketch");
  return {
    title: item.title,
    platform: item.platform,
    format: item.format,
    caption: item.caption,
    mode,
    outline: blocks?.mode === "sketch" ? blocks.outline : "",
    slides: blocks?.mode === "story" ? blocks.slides : [],
    mediaAssetIds: item.mediaAssetIds,
  };
}

/** Studio — a two-pane composer for turning drafts into platform-ready content. */
export function StudioView() {
  const { dispatch, perform } = useStore();
  const canEdit = useCanEdit();
  const t = useT();
  const s = t.studio;

  // Drafts (every stage but published), newest first, paged on the server.
  const draftPages = useCursorPages(api.contentViews.drafts, {}, DRAFTS_STEP);
  const draftRows = draftPages.results;
  const drafts = React.useMemo(() => withId<ContentItem>(draftRows), [draftRows]);
  const loadingDrafts = draftPages.status === "LoadingFirstPage";

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  // The open item is also read on its own, so it stays open (without a reload)
  // after it publishes and leaves the drafts.
  const inDrafts = drafts.find((i) => i.id === selectedId) ?? null;
  const fetched = useQuery(
    api.contentViews.item,
    selectedId ? { id: selectedId as Id<"contentItems"> } : "skip",
  );
  const selected = inDrafts ?? (fetched ? withId<ContentItem>([fetched])[0] : null);

  // Auto-select the first draft when nothing is selected (or the selection vanished).
  if (!selectedId && drafts.length > 0) {
    setSelectedId(drafts[0].id);
  } else if (selectedId && !inDrafts && !loadingDrafts && fetched === null) {
    setSelectedId(drafts[0]?.id ?? null);
  }

  // Create on the server first and open the id it returns: an id made up here
  // would match no draft, and the auto-select above would open another one.
  const createItem = useMutation(api.content.upsert);
  const [creating, setCreating] = React.useState(false);
  const createDraft = async () => {
    setCreating(true);
    try {
      const id = await createItem({
        title: s.untitledDraft,
        platform: "instagram",
        format: "post",
        caption: "",
        bodyBlocks: { mode: "sketch", outline: "" },
        mediaAssetIds: [],
        stage: "production",
      });
      setSelectedId(id);
      toast.success(s.draftCreated);
    } catch (e) {
      logError("studio", e, { action: "createDraft" });
      toast.error(t.storeErrors.itemUpsert, { description: errorMessage(e, t) });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="reveal space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <PageTitle>{s.title}</PageTitle>
          <p className="text-sm text-muted-foreground">{s.intro}</p>
        </div>
        {!canEdit && <ReadOnlyNote />}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <DraftRail
          drafts={loadingDrafts ? undefined : drafts}
          canLoadMore={draftPages.status === "CanLoadMore" || draftPages.status === "LoadingMore"}
          loadingMore={draftPages.status === "LoadingMore"}
          onLoadMore={draftPages.loadMore}
          selectedId={selectedId}
          onSelect={setSelectedId}
          readOnly={!canEdit}
          onNew={() => void createDraft()}
          creating={creating}
        />

        {selected ? (
          <Editor
            key={selected.id}
            item={selected}
            readOnly={!canEdit}
            onSave={(item, msg) => {
              void dispatch({ type: "item.upsert", item }).then((ok) => {
                if (ok) toast.success(msg);
              });
            }}
            saveNow={(item) => perform({ type: "item.upsert", item })}
          />
        ) : loadingDrafts || (selectedId && fetched === undefined) ? (
          <Skeleton className="min-h-[24rem] w-full rounded-lg" aria-label={t.common.loading} />
        ) : (
          <div
            data-tour="studio.editor"
            className="flex min-h-[24rem] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border/60 bg-card/40 text-center"
          >
            <PenLine className="size-7 text-muted-foreground/40" />
            <div className="space-y-1">
              <p className="text-sm font-medium">{s.nothingSelected}</p>
              <p className="text-xs text-muted-foreground">{s.nothingSelectedBody}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DraftRail({
  drafts,
  canLoadMore,
  loadingMore,
  onLoadMore,
  selectedId,
  onSelect,
  onNew,
  creating,
  readOnly,
}: {
  /** Undefined while the first page loads. */
  drafts: ContentItem[] | undefined;
  canLoadMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  /** A new draft is being created. */
  creating: boolean;
  readOnly: boolean;
}) {
  const t = useT();
  return (
    <aside data-tour="studio.drafts" className="flex min-w-0 flex-col rounded-lg border border-border/60 bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3">
        <h2 className="text-sm font-semibold tracking-tight">{t.studio.drafts}</h2>
        {!readOnly && (
          <Button onClick={onNew} disabled={creating} data-tour="studio.new">
            <Plus />
            {t.studio.new}
          </Button>
        )}
      </div>
      {/* The viewport's table wrapper would grow with long titles; block keeps it to the rail's width. */}
      <ScrollArea className="max-h-[28rem] min-w-0 [&_[data-slot=scroll-area-viewport]>div]:!block">
        <div className="min-w-0 space-y-1.5 p-2">
          {drafts === undefined ? (
            <div className="space-y-1.5" aria-label={t.common.loading}>
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : drafts.length === 0 ? (
            <p className="px-2 py-8 text-center text-xs text-muted-foreground">
              {t.studio.noDrafts}
            </p>
          ) : (
            drafts.map((d) => {
              const active = d.id === selectedId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelect(d.id)}
                  className={cn(
                    "block w-full min-w-0 rounded-md border px-3 py-2 text-left transition",
                    active ? "border-brand/40 bg-brand/5" : "border-transparent hover:border-border/60 hover:bg-accent/40",
                  )}
                >
                  <p className="truncate text-sm font-medium" title={d.title || undefined}>
                    {d.title || t.studio.untitledDraft}
                  </p>
                  <div className="mt-1 flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-xs text-muted-foreground">
                      {platformMeta(d.platform).label}, {t.formats[d.format]}
                    </span>
                    <StatusChip stage={d.stage} size="sm" className="ml-auto" />
                  </div>
                </button>
              );
            })
          )}
          {drafts && canLoadMore && (
            <Button variant="ghost" size="sm" className="w-full" disabled={loadingMore} onClick={onLoadMore}>
              {loadingMore ? t.common.loading : t.studio.loadMoreDrafts}
            </Button>
          )}
        </div>
      </ScrollArea>
    </aside>
  );
}

function Editor({
  item,
  onSave,
  saveNow,
  readOnly,
}: {
  item: ContentItem;
  /** Viewers: fields are disabled and every action is hidden. */
  readOnly: boolean;
  onSave: (item: ContentItem, msg: string) => void;
  /** Save without toasts; rejects with the server error (used before a release action). */
  saveNow: (item: ContentItem) => Promise<void>;
}) {
  const [draft, setDraft] = React.useState<Draft>(() => draftFromItem(item));
  // Thumbnails for the attached media (undefined while they load).
  const mediaById = useMediaByIds(draft.mediaAssetIds);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const { t, f } = useI18n();
  const s = t.studio;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  // When format flips to a story-only format, force Story mode.
  const onFormatChange = (format: Format) => {
    setDraft((d) => ({
      ...d,
      format,
      mode: STORY_FORMATS.has(format) ? "story" : d.mode,
    }));
  };

  const storyLocked = STORY_FORMATS.has(draft.format);
  const showSlides = draft.mode === "story" || storyLocked;

  const buildItem = (overrides?: Partial<ContentItem>): ContentItem => ({
    ...item,
    title: draft.title,
    platform: draft.platform,
    format: draft.format,
    caption: draft.caption,
    bodyBlocks: showSlides
      ? { mode: "story", slides: draft.slides }
      : { mode: "sketch", outline: draft.outline },
    mediaAssetIds: draft.mediaAssetIds,
    ...overrides,
  });

  const check = checkPost(draft, mediaById);
  const overBy = check.used - check.limit;
  const previewImages = draft.mediaAssetIds.flatMap((id) => mediaById?.get(id) ?? []);
  // Content is frozen while the publisher is working on it, and after it is live.
  const locked = item.stage === "publishing";
  const released = locked || item.stage === "published";

  return (
    <div className="@container min-w-0 rounded-lg border border-border/60 bg-card">
      {/* The preview sits beside the fields when the editor is wide enough, below them otherwise. */}
      <div className="grid grid-cols-1 @3xl:grid-cols-[minmax(0,1fr)_20rem]">
        <fieldset disabled={readOnly} data-tour="studio.editor" className="min-w-0 space-y-5 p-4 sm:p-5">
          {/* Title */}
          <div className="space-y-1.5">
            <Label htmlFor="studio-title">{s.titleLabel}</Label>
            <Input
              id="studio-title"
              value={draft.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder={s.titlePlaceholder}
              className="text-base font-medium"
            />
          </div>

          {/* Platform + Format */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="studio-platform">{s.platform}</Label>
              <Select value={draft.platform} onValueChange={(v) => set("platform", v as Platform)}>
                <SelectTrigger id="studio-platform" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="instagram">Instagram</SelectItem>
                  <SelectItem value="threads">Threads</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="studio-format">{s.format}</Label>
              <Select value={draft.format} onValueChange={(v) => onFormatChange(v as Format)}>
                <SelectTrigger id="studio-format" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FORMATS.map((f) => (
                    <SelectItem key={f} value={f}>
                      {t.formats[f]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Mode segmented control */}
          <div className="space-y-2">
            <Label id="studio-mode-label">{s.mode}</Label>
            <div role="group" aria-labelledby="studio-mode-label" className="inline-flex gap-0.5 rounded-md border border-border/60 bg-muted p-0.5">
              {(["sketch", "story"] as const).map((m) => {
                const active = (draft.mode === m && !storyLocked) || (storyLocked && m === "story");
                const disabled = storyLocked && m === "sketch";
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={disabled}
                    onClick={() => set("mode", m)}
                    // Disabled uses the disabled tokens (6.25:1 or more), never opacity.
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1.5 rounded-sm px-3 text-xs font-semibold transition touch:min-h-11",
                      active
                        ? "bg-brand text-brand-foreground"
                        : "text-muted-foreground hover:bg-card hover:text-foreground",
                      "disabled:bg-disabled-fill disabled:text-disabled-ink disabled:shadow-[inset_0_0_0_1px_var(--disabled-line)] disabled:hover:bg-disabled-fill disabled:hover:text-disabled-ink",
                    )}
                  >
                    {m === "sketch" ? <PenLine className="size-3" /> : <FileText className="size-3" />}
                    {s.modes[m]}
                  </button>
                );
              })}
            </div>
            {storyLocked && (
              <p className="text-xs text-muted-foreground">
                {fmt(s.storyLocked, { format: t.formats[draft.format] })}
              </p>
            )}
          </div>

          {/* Mode body */}
          {showSlides ? (
            <div className="space-y-2">
              <Label>{s.slides}</Label>
              <SlidesEditor slides={draft.slides} onChange={(s) => set("slides", s)} />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="studio-outline">{s.outline}</Label>
              <Textarea
                id="studio-outline"
                value={draft.outline}
                onChange={(e) => set("outline", e.target.value)}
                placeholder={s.outlinePlaceholder}
                rows={3}
              />
            </div>
          )}

          {/* Caption */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="studio-caption">{s.caption}</Label>
              <span
                id="studio-caption-count"
                className={cn("text-xs tabular-nums", overBy > 0 ? "font-semibold text-danger-text" : "text-muted-foreground")}
              >
                {f.number(check.used)}/{f.number(check.limit)}
                {overBy > 0 && `, ${fmt(s.overBy, { count: f.number(overBy) })}`}
              </span>
            </div>
            <Textarea
              id="studio-caption"
              value={draft.caption}
              onChange={(e) => set("caption", e.target.value)}
              placeholder={s.captionPlaceholder}
              rows={5}
              aria-invalid={overBy > 0}
              aria-describedby="studio-caption-count"
            />
            {draft.platform === "threads" && <p className="text-xs text-muted-foreground">{s.threadsCountHint}</p>}
          </div>

          {/* Media */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>{s.media}</Label>
              {!readOnly && (
                <Button variant="outline" onClick={() => setPickerOpen(true)}>
                  <ImagePlus />
                  {s.attachMedia}
                </Button>
              )}
            </div>
            {draft.mediaAssetIds.length === 0 ? (
              <p className="rounded-md border border-dashed border-border/60 px-3 py-4 text-center text-xs text-muted-foreground">
                {s.noMedia}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {draft.mediaAssetIds.map((id) => {
                  const asset = mediaById?.get(id);
                  return (
                    <div
                      key={id}
                      className="group relative size-16 overflow-hidden rounded-md border border-border/60"
                    >
                      {asset ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={asset.thumbUrl || asset.url}
                          alt={asset.alt}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center bg-muted text-xs text-muted-foreground">
                          {mediaById ? s.missing : null}
                        </div>
                      )}
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            set(
                              "mediaAssetIds",
                              draft.mediaAssetIds.filter((x) => x !== id),
                            )
                          }
                          className="absolute right-0.5 top-0.5 grid size-4 place-items-center rounded-full bg-background/80 text-muted-foreground opacity-0 transition hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100 touch:opacity-100"
                          aria-label={s.removeMedia}
                        >
                          <X className="size-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {!released && <PostProblems check={check} />}
        </fieldset>
        <PostPreview
          platform={draft.platform}
          format={draft.format}
          caption={draft.caption}
          images={previewImages}
          slideCount={showSlides ? draft.slides.length : 0}
          className="border-t border-border/60 p-4 sm:p-5 @3xl:border-t-0 @3xl:border-l"
        />
      </div>

      <Separator />

      {/* Release: schedule / publish now / status */}
      <PublishPanel
        item={item}
        platform={draft.platform}
        saveFirst={() => saveNow(buildItem())}
        readOnly={readOnly}
      />

      <Separator />

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-xs text-muted-foreground">{fmt(s.stage, { stage: t.stages[item.stage] })}</p>
        {!readOnly && (
          <div data-tour="studio.save" className="flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={locked} onClick={() => onSave(buildItem(), s.draftSaved)}>
              <Save />
              {s.saveDraft}
            </Button>
            {(item.stage === "ideation" || item.stage === "production") && (
              <Button
                variant="secondary"
                onClick={() => {
                  onSave(buildItem({ stage: "production" }), s.movedToProduction);
                }}
              >
                <Send />
                {s.moveToProduction}
              </Button>
            )}
          </div>
        )}
      </div>

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        selectedIds={draft.mediaAssetIds}
        onConfirm={(ids) => set("mediaAssetIds", ids)}
      />
    </div>
  );
}
