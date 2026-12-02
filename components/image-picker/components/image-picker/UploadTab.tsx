"use client";

import * as React from "react";
import { UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ImageValue, UploadFn } from "../../types";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";

const MAX = 8 * 1024 * 1024;

export function UploadTab({ onSelect, onUpload }: { onSelect: (c: ImageValue) => void; onUpload: UploadFn }) {
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const t = useT();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) { setErr(t.imagePicker.imagesOnly); return; }
    if (f.size > MAX) { setErr(t.imagePicker.maxSize); return; }
    setErr(null);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const apply = async () => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const ref = await onUpload(file);
      onSelect({ type: "upload", value: ref, positionY: 50, metadata: { filename: file.name } });
    } catch (e) {
      setErr(fmt(t.imagePicker.uploadFailed, { error: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 p-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        aria-label={t.imagePicker.chooseFile}
        onChange={(e) => pick(e.target.files?.[0] ?? undefined)}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex h-32 w-full cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-md border-2 border-dashed border-border text-sm text-muted-foreground transition hover:border-primary"
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <>
            <UploadCloud className="h-6 w-6" />
            <span>{t.imagePicker.dropHint}</span>
          </>
        )}
      </button>
      {err && <p className="text-xs text-destructive">{err}</p>}
      <Button onClick={apply} disabled={!file || busy} className="w-full">
        {busy ? t.imagePicker.uploading : t.imagePicker.uploadApply}
      </Button>
    </div>
  );
}
