"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { ImageIcon, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/convex/_generated/api";
import { PAGE_SCAN_CAP } from "@/convex/lib/paging";
import { useStore, nid, withId } from "@/components/templates/personal-brand/shared/store";
import type { MediaAsset, MediaSource } from "@/components/templates/personal-brand/shared/types";
import { ImageField } from "@/components/image-field";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useCan, useCanEdit } from "@/hooks/use-me";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/shared/page-title";
import { NumberedPagination } from "@/components/shared/numbered-pagination";
import { useKeepPageInRange, useLastResult, useListParams } from "@/hooks/use-list-params";
import { PAGE_SIZES } from "@/lib/list-params";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent } from "@/components/ui/dialog";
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
import { Skeleton } from "@/components/ui/skeleton";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { fmt } from "@/lib/i18n/format";
import { useI18n, useT } from "@/lib/i18n/provider";

/** Dictionary key (gallery.sources) for each media source. */
const SOURCE_KEYS: Record<MediaSource, keyof Dictionary["gallery"]["sources"]> = {
  upload: "upload",
  "google-photos": "googlePhotos",
  gdrive: "gdrive",
  url: "url",
  unsplash: "unsplash",
};

const SOURCES: MediaSource[] = ["upload", "google-photos", "gdrive", "url", "unsplash"];

/** Wait this long after the last keystroke before searching. */
const SEARCH_DELAY_MS = 300;

export function GalleryView() {
  const { dispatch } = useStore();
  const canEdit = useCanEdit();
  // The hint points at Integrations, which is in the Admin Panel.
  const canManage = useCan("manageWorkspace");
  const { t, f } = useI18n();
  const g = t.gallery;
  const sourceLabel = (s: MediaSource) => g.sources[SOURCE_KEYS[s]];

  // Page, size, source and search live in the URL (?q=&source=&page=&size=).
  const { page, pageSize, get, set } = useListParams();
  const urlQuery = get("q") ?? "";
  const source = SOURCES.find((s) => s === get("source")) ?? "all";
  const [query, setQuery] = React.useState(urlQuery);
  const [seenUrlQuery, setSeenUrlQuery] = React.useState(urlQuery);
  if (seenUrlQuery !== urlQuery) {
    // Back/forward changed the search: show it in the box (typing already matches it).
    setSeenUrlQuery(urlQuery);
    if (query.trim() !== urlQuery) setQuery(urlQuery);
  }
  React.useEffect(() => {
    if (query.trim() === urlQuery.trim()) return;
    const timer = setTimeout(() => set({ q: query.trim() }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query, urlQuery, set]);

  const [active, setActive] = React.useState<MediaAsset | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<MediaAsset | null>(null);
  const gridRef = React.useRef<HTMLDivElement>(null);

  // The Gallery only grows, so Convex returns one page at a time (newest first).
  const result = useQuery(api.media.page, {
    page,
    pageSize,
    source: source === "all" ? undefined : source,
    search: urlQuery || undefined,
  });
  const shown = useLastResult(result);
  const totalAssets = useQuery(api.media.total);
  useKeepPageInRange(page, result, set);
  const filtered = React.useMemo(() => withId<MediaAsset>(shown?.items), [shown]);
  const hasMedia = (totalAssets?.count ?? 0) > 0;

  const goToPage = (next: number) => {
    set({ page: next });
    gridRef.current?.scrollIntoView({ block: "start" });
  };

  const handleAdd = React.useCallback(
    (url: string) => {
      const asset: MediaAsset = {
        id: nid("media"),
        source: "upload",
        url,
        thumbUrl: url,
        width: 1080,
        height: 1080,
        alt: "",
        tags: [],
        createdAt: Date.now(),
      };
      void dispatch({ type: "media.create", asset }).then((ok) => {
        if (ok) toast.success(g.added);
      });
    },
    [dispatch, g],
  );

  const confirmDelete = React.useCallback(() => {
    if (!pendingDelete) return;
    void dispatch({ type: "media.delete", id: pendingDelete.id }).then((ok) => {
      if (ok) toast.success(g.deleted);
    });
    if (active?.id === pendingDelete.id) setActive(null);
    setPendingDelete(null);
  }, [pendingDelete, dispatch, active, g]);

  return (
    <div className="reveal space-y-6">
      {/* Toolbar */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <PageTitle>{g.title}</PageTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {totalAssets
                ? totalAssets.capped
                  ? fmt(t.pagination.countCapped, { count: f.number(totalAssets.count) })
                  : f.plural(totalAssets.count, g.assetCount)
                : g.loading}
            </p>
          </div>
          {canEdit ? (
            <div className="w-full max-w-[180px] sm:w-auto">
              <ImageField label={g.addMedia} size="default" onUploaded={handleAdd} />
            </div>
          ) : (
            <ReadOnlyNote />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={g.searchPlaceholder}
              aria-label={g.searchPlaceholder}
              className="pl-9"
            />
          </div>
          <Select value={source} onValueChange={(v) => set({ source: v })}>
            <SelectTrigger className="w-[170px]" aria-label={g.allSources}>
              <SelectValue placeholder={g.allSources} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{g.allSources}</SelectItem>
              {SOURCES.map((s) => (
                <SelectItem key={s} value={s}>
                  {sourceLabel(s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {canManage && (
          <p className="text-xs text-muted-foreground">
            {g.sourcesHint}
          </p>
        )}
      </div>

      {/* Grid */}
      <div ref={gridRef} className="scroll-mt-20" />
      {shown === undefined ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square w-full rounded-lg" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState hasMedia={hasMedia} onAdd={canEdit ? handleAdd : undefined} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((m) => (
            // The tile opens the lightbox; delete is a sibling button, not nested in it.
            // Source and tags show on hover, on keyboard focus and on touch.
            <div key={m.id} className="group relative aspect-square overflow-hidden rounded-lg border border-border/60 bg-card transition hover:border-brand/40">
              <button
                type="button"
                onClick={() => setActive(m)}
                aria-label={fmt(g.open, { name: m.alt || g.mediaAsset })}
                className="absolute inset-0 rounded-lg focus-visible:outline-offset-[-4px]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={m.thumbUrl || m.url}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition duration-300 group-hover:scale-105 motion-reduce:group-hover:scale-100"
                />
              </button>
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/70 via-black/10 to-transparent p-2 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 touch:opacity-100">
                <div className="flex items-start justify-between gap-1">
                  <Badge variant="secondary" className="text-xs">
                    {sourceLabel(m.source)}
                  </Badge>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(m)}
                      aria-label={fmt(g.deleteNamed, { name: m.alt || g.mediaAsset })}
                      className="pointer-events-auto inline-flex size-7 items-center justify-center rounded-md bg-background text-danger-text transition hover:bg-muted touch:size-11"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
                {m.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {m.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-background px-1.5 py-0.5 text-xs text-foreground"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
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
            pageSizeLabel={t.pagination.itemsPerPage}
          />
        </div>
      )}

      {/* Lightbox */}
      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="max-w-2xl gap-0 overflow-hidden p-0">
          {active && (
            <div className="grid sm:grid-cols-[1.4fr_1fr]">
              <div className="bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={active.url}
                  alt={active.alt || g.mediaAssetAlt}
                  className="max-h-[70vh] w-full object-contain"
                />
              </div>
              <div className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <Badge variant="secondary">{sourceLabel(active.source)}</Badge>
                  <button
                    type="button"
                    onClick={() => setActive(null)}
                    aria-label={t.common.close}
                    className="grid size-9 place-items-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground touch:size-11"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
                <Meta label={g.altText} value={active.alt || g.noAlt} />
                <Meta label={g.dimensions} value={`${active.width} × ${active.height}`} />
                <Meta label={g.addedLabel} value={`${f.relative(active.createdAt)} · ${f.date(active.createdAt)}`} />
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">{g.tags}</p>
                  {active.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {active.tags.map((tag) => (
                        <Badge key={tag} variant="outline" className="text-xs">
                          #{tag}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">{g.noTags}</p>
                  )}
                </div>
                {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full gap-1.5 text-danger-text hover:text-danger-text"
                    onClick={() => setPendingDelete(active)}
                  >
                    <Trash2 className="size-3.5" /> {t.common.delete}
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{g.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>{g.deleteBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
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

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm">{value}</p>
    </div>
  );
}

function EmptyState({
  hasMedia,
  onAdd,
}: {
  hasMedia: boolean;
  /** Left out for viewers: no upload, and the hint says who adds images. */
  onAdd?: (url: string) => void;
}) {
  const g = useT().gallery;
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed border-border/60 bg-card/50 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-brand/10 text-brand">
        <ImageIcon className="size-6" />
      </div>
      <div className="space-y-1">
        <p className="font-medium">{hasMedia ? g.noMatch : g.empty}</p>
        <p className="text-sm text-muted-foreground">{hasMedia ? g.noMatchHint : onAdd ? g.emptyHint : g.emptyHintViewer}</p>
      </div>
      {!hasMedia && onAdd && (
        <div className="w-[180px]">
          <ImageField label={g.addMedia} onUploaded={onAdd} />
        </div>
      )}
    </div>
  );
}
