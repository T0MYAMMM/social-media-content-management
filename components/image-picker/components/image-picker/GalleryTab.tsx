"use client";

import { Button } from "@/components/ui/button";
import { GALLERY_SECTIONS } from "../../lib/galleryPresets";
import { imageStyle } from "../../lib/imageStyle";
import type { ImageValue } from "../../types";
import { useT } from "@/lib/i18n/provider";

export function GalleryTab({ onSelect }: { onSelect: (c: ImageValue) => void }) {
  const t = useT();
  return (
    <div className="space-y-4 p-4">
      {GALLERY_SECTIONS.map((sec) => (
        <div key={sec.key}>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t.imagePicker.sections[sec.key]}
          </p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {sec.items.map((item, i) => (
              <Button
                key={i}
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onSelect(item)}
                style={imageStyle(item)}
                aria-label={`${t.imagePicker.sections[sec.key]} ${i + 1}`}
                className="h-12 w-full rounded-md ring-1 ring-border transition hover:ring-2 hover:ring-primary"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
