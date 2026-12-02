import { siAnthropic, siGoogledrive, siGooglephotos, siInstagram, siThreads } from "simple-icons";

/** Service marks for the Integrations cards (simple-icons, CC0). */
type SimpleIcon = { title: string; path: string };

export type ServiceMark = { kind: "svg"; icon: SimpleIcon } | { kind: "letter"; letter: string };

export const SERVICE_MARKS = {
  instagram: { kind: "svg", icon: siInstagram },
  threads: { kind: "svg", icon: siThreads },
  googlePhotos: { kind: "svg", icon: siGooglephotos },
  googleDrive: { kind: "svg", icon: siGoogledrive },
  anthropic: { kind: "svg", icon: siAnthropic },
  // simple-icons ships no OpenAI or Voyage AI mark, so these use a neutral letter.
  openai: { kind: "letter", letter: "O" },
  voyage: { kind: "letter", letter: "V" },
} as const satisfies Record<string, ServiceMark>;

/**
 * A service mark in the theme ink, on a quiet tile. Decorative: the card title
 * next to it names the service.
 */
export function ServiceMarkTile({ mark }: { mark: ServiceMark }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2 text-foreground"
    >
      {mark.kind === "svg" ? (
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" focusable="false">
          <path d={mark.icon.path} />
        </svg>
      ) : (
        <span className="font-display text-base font-bold leading-none">{mark.letter}</span>
      )}
    </span>
  );
}
