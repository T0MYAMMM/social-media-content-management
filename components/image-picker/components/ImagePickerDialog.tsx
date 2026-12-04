"use client";

/** ImagePickerDialog — the 4-tab image chooser (Gallery · Upload · Link ·
 *  Unsplash). Upload tab appears only when `onUpload` is wired; Unsplash
 *  live-search only when `searchUnsplash` is wired (else it browses the curated
 *  set). Usually you don't render this directly — use ImagePickerButton, which
 *  owns the trigger + open state. */

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { GooglePhotosImport, ImageValue, ImageSourceProps } from "../types";
import { GalleryTab } from "./image-picker/GalleryTab";
import { UploadTab } from "./image-picker/UploadTab";
import { LinkTab } from "./image-picker/LinkTab";
import { UnsplashTab } from "./image-picker/UnsplashTab";
import { GooglePhotosTab } from "./image-picker/GooglePhotosTab";
import { GoogleDriveTab } from "./image-picker/GoogleDriveTab";
import { useT } from "@/lib/i18n/provider";

type Tab = "gallery" | "upload" | "link" | "unsplash" | "google-photos" | "gdrive";

interface Props extends ImageSourceProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSelect: (c: ImageValue) => void;
  title?: string;
}

export function ImagePickerDialog({
  open, onOpenChange, onSelect, onUpload, searchUnsplash,
  googlePhotos, searchGoogleDrive, onImported, title,
}: Props) {
  const [tab, setTab] = React.useState<Tab>("gallery");
  const i18n = useT().imagePicker;
  const tabs: { id: Tab; label: string }[] = [
    { id: "gallery", label: i18n.tabs.gallery },
    ...(onUpload ? [{ id: "upload" as const, label: i18n.tabs.upload }] : []),
    { id: "link", label: i18n.tabs.link },
    { id: "unsplash", label: i18n.tabs.unsplash },
    // Google tabs always show; each renders an empty state when its source
    // isn't injected (keeps callers fully backward compatible).
    { id: "google-photos", label: i18n.tabs.googlePhotos },
    { id: "gdrive", label: i18n.tabs.gdrive },
  ];
  const handle = (c: ImageValue) => { onSelect(c); onOpenChange(false); };
  // Imported photos land in the library; the caller reports them, the dialog closes.
  const imported = onImported
    ? (r: GooglePhotosImport) => { onImported(r); onOpenChange(false); }
    : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="flex h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="shrink-0 border-b border-border py-3 pr-12 pl-4">
          <DialogTitle className="text-sm">{title ?? i18n.chooseImage}</DialogTitle>
        </DialogHeader>
        {/* The strip scrolls sideways, which clips anything drawn outside it: the
            padding leaves room for the buttons' 2 px ring and 2 px offset. */}
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto overflow-y-hidden border-b border-border p-2 [scrollbar-width:none]">
          {tabs.map((t) => (
            <Button
              key={t.id} type="button" variant="ghost" onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={cn(
                "h-auto shrink-0 rounded-md px-3 py-1 text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                tab === t.id ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/50",
              )}
            >
              {t.label}
            </Button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {tab === "gallery" && <GalleryTab onSelect={handle} />}
          {tab === "upload" && onUpload && <UploadTab onSelect={handle} onUpload={onUpload} />}
          {tab === "link" && <LinkTab onSelect={handle} />}
          {tab === "unsplash" && <UnsplashTab onSelect={handle} searchUnsplash={searchUnsplash} />}
          {tab === "google-photos" && <GooglePhotosTab source={googlePhotos} onImported={imported} />}
          {tab === "gdrive" && <GoogleDriveTab onSelect={handle} searchGoogleDrive={searchGoogleDrive} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
