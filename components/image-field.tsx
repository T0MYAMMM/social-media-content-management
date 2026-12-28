"use client";

import * as React from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ImagePickerButton, type GooglePhotosImport, type ImageValue } from "@/components/image-picker";
import { useGooglePhotosPicker } from "@/components/image-picker/use-google-photos-picker";

// Project adapter for the portable image-picker slice: ONE button → dialog
// (gallery · upload · link · Unsplash · Google Photos). Upload backend = Convex
// files. Unsplash uses the bundled curated set (no API key needed). Google
// Photos copies picked photos into the Gallery itself, so it reports through
// `onImported` instead of `onUploaded`.

export function ImageField({
  label,
  size = "sm",
  onUploaded,
  onImported,
}: {
  label?: string;
  /** Button size; use "default" (44 px) when this is the page's main action. */
  size?: "sm" | "default";
  /** `storageId` is set when the image was uploaded here (not linked or picked). */
  onUploaded: (url: string, storageId?: string) => void;
  /** Google Photos copied photos into the Gallery (the rows already exist). */
  onImported?: (result: GooglePhotosImport) => void;
}) {
  const googlePhotos = useGooglePhotosPicker();
  const genUrl = useMutation(api.files.generateUploadUrl);
  const getUrl = useMutation(api.files.getUrl);
  // The picker only hands back the served URL; remember which file it came from.
  const storageIds = React.useRef(new Map<string, string>());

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
      if (served) storageIds.current.set(served, storageId);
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
      googlePhotos={googlePhotos}
      onImported={onImported}
      onChange={(img: ImageValue) => onUploaded(img.value, storageIds.current.get(img.value))}
    />
  );
}
