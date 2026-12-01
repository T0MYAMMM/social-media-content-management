"use client";

import * as React from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ImagePickerButton, type ImageValue } from "@/components/image-picker";

// Project adapter for the portable image-picker slice: ONE button → dialog
// (gallery · upload · link · Unsplash). Upload backend = Convex files. Unsplash
// uses the bundled curated set (no API key needed). Drop-in for the old
// ConvexImageUpload — same `onUploaded(url)` callback (stores a plain URL).

export function ImageField({
  label = "Pilih gambar",
  size = "sm",
  onUploaded,
}: {
  label?: string;
  /** Button size; use "default" (44 px) when this is the page's main action. */
  size?: "sm" | "default";
  onUploaded: (url: string) => void;
}) {
  const genUrl = useMutation(api.files.generateUploadUrl);
  const getUrl = useMutation(api.files.getUrl);

  const onUpload = React.useCallback(
    async (file: File) => {
      const uploadUrl = await genUrl();
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const { storageId } = (await res.json()) as { storageId: string };
      const served = await getUrl({ storageId: storageId as never });
      return (served as string) ?? "";
    },
    [genUrl, getUrl],
  );

  return (
    <ImagePickerButton
      label={label}
      variant="outline"
      size={size}
      className="w-full gap-1"
      onUpload={onUpload}
      onChange={(img: ImageValue) => onUploaded(img.value)}
    />
  );
}
