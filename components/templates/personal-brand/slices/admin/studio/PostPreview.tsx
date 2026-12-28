"use client";

import * as React from "react";
import Link from "next/link";
import { Bookmark, ChevronLeft, ChevronRight, Heart, ImageOff, MessageCircle, Repeat2, Send } from "lucide-react";

import { pickPublishAccount } from "@/convex/lib/publishAccount";
import { SETTINGS_SOCIAL } from "@/components/settings/settings-nav";
import { useAccounts } from "@/components/templates/personal-brand/shared/store";
import type { Format, MediaAsset, Platform, SocialAccount } from "@/components/templates/personal-brand/shared/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { imageSrc, initials } from "@/lib/initials";
import { cn } from "@/lib/utils";
import { platformMeta } from "../pipeline/shared";
import { foldCaption, instagramAspect, outsideInstagramShapes } from "./previewText";

/** Formats Cadence publishes, per platform (the rest have no honest preview). */
const PREVIEWED: Record<Platform, readonly Format[]> = {
  instagram: ["post", "carousel"],
  threads: ["post", "thread"],
};

/** Natural width / height per asset id; "failed" when the image did not load. */
type Shapes = Record<string, number | "failed">;

const aspectOf = (shape: number | "failed" | undefined) => (typeof shape === "number" ? shape : undefined);

/** How the draft will roughly look in the feed, from the account that will publish it. */
export function PostPreview({
  platform,
  format,
  caption,
  images,
  slideCount,
  className,
}: {
  platform: Platform;
  format: Format;
  caption: string;
  images: MediaAsset[];
  /** Story slides on the draft; they are not published, so the preview says so. */
  slideCount: number;
  className?: string;
}) {
  const t = useT();
  const s = t.studio.preview;
  const accounts = useAccounts();
  // The accounts query is newest first; the publisher picks from the oldest.
  const account = React.useMemo(
    () => pickPublishAccount(accounts.filter((a) => a.platform === platform).reverse(), (a) => !!a.hasToken),
    [accounts, platform],
  );
  const label = platformMeta(platform).label;

  return (
    <section aria-labelledby="studio-preview" className={cn("min-w-0", className)}>
      <div className="mx-auto max-w-sm space-y-3 @3xl:sticky @3xl:top-20">
        <div className="space-y-1">
          <h3 id="studio-preview" className="text-sm font-semibold tracking-tight">
            {s.title}
          </h3>
          <p className="text-xs text-muted-foreground">{s.hint}</p>
        </div>

        {!PREVIEWED[platform].includes(format) ? (
          <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
            {fmt(s.noFormat, { format: t.formats[format], platform: label })}
          </p>
        ) : platform === "instagram" ? (
          <InstagramCard account={account} caption={caption} images={images} />
        ) : (
          <ThreadsCard account={account} caption={caption} image={images[0]} />
        )}

        {!account && (
          <p className="text-xs text-muted-foreground">
            {fmt(s.noAccount, { platform: label })}.{" "}
            <Link href={SETTINGS_SOCIAL} className="font-medium text-accent-ink underline underline-offset-2">
              {s.connect}
            </Link>
          </p>
        )}
        {slideCount > 0 && <p className="text-xs text-muted-foreground">{s.slidesNote}</p>}
      </div>
    </section>
  );
}

function InstagramCard({
  account,
  caption,
  images,
}: {
  account: SocialAccount | null;
  caption: string;
  images: MediaAsset[];
}) {
  const t = useT();
  const s = t.studio.preview;
  const [expanded, setExpanded] = React.useState(false);
  const [wanted, setWanted] = React.useState(0);
  const [shapes, setShape] = useShapes();
  // Removing an image can leave the position past the end.
  const index = Math.min(wanted, Math.max(0, images.length - 1));

  const handle = account?.handle ?? t.accounts.handlePlaceholder;
  const text = caption.trim();
  const folded = foldCaption(caption);
  const odd = images.findIndex((image) => outsideInstagramShapes(aspectOf(shapes[image.id])));
  const aspect = instagramAspect(aspectOf(shapes[images[0]?.id ?? ""]));

  return (
    <>
      <article className="overflow-hidden rounded-md border border-border bg-background text-sm">
        <div className="flex items-center gap-2 px-3 py-2">
          <AccountAvatar account={account} />
          <span className="min-w-0 truncate font-semibold">{handle}</span>
        </div>

        <div className="relative bg-muted" style={{ aspectRatio: aspect }}>
          {images.length === 0 ? (
            <p className="absolute inset-0 grid place-items-center px-6 text-center text-xs text-muted-foreground">
              {s.noImage}
            </p>
          ) : (
            // All images stay mounted: the first one's shape sets the frame for the rest.
            images.map((image, i) => (
              <PreviewImage
                key={image.id}
                image={image}
                shape={shapes[image.id]}
                onShape={setShape}
                className={cn("absolute inset-0 size-full object-cover", i !== index && "hidden")}
              />
            ))
          )}
        </div>

        {images.length > 1 && (
          <div className="flex items-center justify-between px-1 pt-1">
            <Button variant="ghost" size="icon-sm" disabled={index === 0} onClick={() => setWanted(index - 1)} aria-label={s.previous}>
              <ChevronLeft />
            </Button>
            <span aria-live="polite" className="text-xs tabular-nums text-muted-foreground">
              {fmt(s.imageOf, { n: index + 1, total: images.length })}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={index === images.length - 1}
              onClick={() => setWanted(index + 1)}
              aria-label={s.next}
            >
              <ChevronRight />
            </Button>
          </div>
        )}

        {/* Part of the picture, not controls. */}
        <div aria-hidden className="flex items-center gap-3 px-3 pt-2">
          <Heart className="size-5" />
          <MessageCircle className="size-5" />
          <Send className="size-5" />
          <Bookmark className="ml-auto size-5" />
        </div>

        <div className="px-3 pt-2 pb-3">
          {text ? (
            <p className="break-words whitespace-pre-wrap">
              <span className="font-semibold">{handle}</span> {folded !== null && !expanded ? `${folded}… ` : `${text} `}
              {folded !== null && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((v) => !v)}
                  className="rounded-sm text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring touch:min-h-11 touch:px-2"
                >
                  {expanded ? s.less : s.more}
                </button>
              )}
            </p>
          ) : (
            <p className="text-muted-foreground">{s.emptyText}</p>
          )}
        </div>
      </article>

      {odd >= 0 && <p className="text-xs text-warning-text">{fmt(s.shape, { position: odd + 1 })}</p>}
      {images.length > 1 && <p className="text-xs text-muted-foreground">{s.cropNote}</p>}
    </>
  );
}

function ThreadsCard({
  account,
  caption,
  image,
}: {
  account: SocialAccount | null;
  caption: string;
  image: MediaAsset | undefined;
}) {
  const t = useT();
  const s = t.studio.preview;
  const [shapes, setShape] = useShapes();
  const text = caption.trim();
  return (
    <article className="flex gap-3 rounded-md border border-border bg-background p-3 text-sm">
      <AccountAvatar account={account} />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="truncate font-semibold">{account?.handle ?? t.accounts.handlePlaceholder}</p>
        {text ? (
          <p className="break-words whitespace-pre-wrap">{text}</p>
        ) : (
          !image && <p className="text-muted-foreground">{s.emptyText}</p>
        )}
        {image && (
          <div
            className="relative max-h-96 max-w-full overflow-hidden rounded-md bg-muted"
            style={{ aspectRatio: aspectOf(shapes[image.id]) ?? 1 }}
          >
            <PreviewImage
              key={image.id}
              image={image}
              shape={shapes[image.id]}
              onShape={setShape}
              className="absolute inset-0 size-full object-cover"
            />
          </div>
        )}
        {/* Part of the picture, not controls. */}
        <div aria-hidden className="flex items-center gap-4 pt-1">
          <Heart className="size-4" />
          <MessageCircle className="size-4" />
          <Repeat2 className="size-4" />
          <Send className="size-4" />
        </div>
      </div>
    </article>
  );
}

/** Image shapes as the browser measures them (the stored width and height can be placeholders). */
function useShapes() {
  const [shapes, setShapes] = React.useState<Shapes>({});
  const setShape = React.useCallback(
    (id: string, shape: number | "failed") => setShapes((all) => ({ ...all, [id]: shape })),
    [],
  );
  return [shapes, setShape] as const;
}

function PreviewImage({
  image,
  shape,
  onShape,
  className,
}: {
  image: MediaAsset;
  shape: number | "failed" | undefined;
  onShape: (id: string, shape: number | "failed") => void;
  className: string;
}) {
  const s = useT().studio.preview;
  if (shape === "failed") {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground", className)}>
        <ImageOff className="size-5" aria-hidden />
        {s.imageFailed}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.url}
      alt={image.alt}
      className={className}
      onLoad={(e) => onShape(image.id, e.currentTarget.naturalWidth / (e.currentTarget.naturalHeight || 1) || 1)}
      onError={() => onShape(image.id, "failed")}
    />
  );
}

function AccountAvatar({ account }: { account: SocialAccount | null }) {
  return (
    <Avatar className="size-8 shrink-0">
      <AvatarImage src={imageSrc(account?.avatarUrl)} alt="" />
      <AvatarFallback className="text-xs">{account ? initials(account.displayName || account.handle) : "?"}</AvatarFallback>
    </Avatar>
  );
}
