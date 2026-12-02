"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { Check, ImageOff } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { withId } from "@/components/templates/personal-brand/shared/store";
import type { MediaAsset } from "@/components/templates/personal-brand/shared/types";
import { NumberedPagination } from "@/components/shared/numbered-pagination";
import { useLastResult } from "@/hooks/use-list-params";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";

/** Assets per picker page. */
const PICKER_PAGE_SIZE = 20;

/**
 * Media picker — multi-select toggles over the existing gallery, one page at a
 * time (newest first). Selection is staged locally, kept across pages and
 * committed on "Done"; uploads are handled by the Gallery.
 */
export function MediaPickerDialog({
  open,
  onOpenChange,
  selectedIds,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: string[];
  onConfirm: (ids: string[]) => void;
}) {
  const t = useT();
  const [draft, setDraft] = React.useState<string[]>(selectedIds);
  const [page, setPage] = React.useState(1);
  const result = useQuery(api.media.page, open ? { page, pageSize: PICKER_PAGE_SIZE } : "skip");
  const shown = useLastResult(result);
  const media = React.useMemo(() => withId<MediaAsset>(shown?.items), [shown]);

  // Re-seed the draft whenever the dialog opens (or the selection changes while open).
  const [prevSeed, setPrevSeed] = React.useState({ open: false, selectedIds });
  if (prevSeed.open !== open || prevSeed.selectedIds !== selectedIds) {
    setPrevSeed({ open, selectedIds });
    if (open) {
      setDraft(selectedIds);
      setPage(1);
    }
  }

  const toggle = (id: string) => {
    setDraft((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-5xl">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle>{t.studio.pickerTitle}</DialogTitle>
          <DialogDescription>{fmt(t.studio.pickerDescription, { count: draft.length })}</DialogDescription>
        </DialogHeader>

        {shown === undefined ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square w-full rounded-md" />
            ))}
          </div>
        ) : media.length === 0 ? (
          <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/60 text-center">
            <ImageOff className="size-6 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">{t.studio.galleryEmpty}</p>
            <p className="text-xs text-muted-foreground">{t.studio.galleryEmptyHint}</p>
          </div>
        ) : (
          // A plain scroller: it takes the height left in the dialog and reaches the last row.
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 py-1">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
              {media.map((asset) => {
                const active = draft.includes(asset.id);
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => toggle(asset.id)}
                    className={`group relative aspect-square overflow-hidden rounded-md border transition ${
                      active
                        ? "border-brand ring-2 ring-brand/40"
                        : "border-border/60 hover:border-brand/40"
                    }`}
                    aria-pressed={active}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset.thumbUrl || asset.url}
                      alt={asset.alt}
                      className="h-full w-full object-cover"
                    />
                    {active && (
                      <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-brand text-brand-foreground">
                        <Check className="size-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {shown && shown.totalPages > 1 && (
          <NumberedPagination
            page={shown.page}
            totalPages={shown.totalPages}
            total={shown.total}
            pageSize={shown.pageSize}
            onPageChange={setPage}
          />
        )}

        <DialogFooter className="shrink-0">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button
            className="bg-brand text-brand-foreground hover:bg-brand/90"
            onClick={() => {
              onConfirm(draft);
              onOpenChange(false);
            }}
          >
            {t.common.done}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
