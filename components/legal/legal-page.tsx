import { Fragment, type ReactNode } from "react";
import { Section } from "@/components/marketing/Section";

type LegalSection = { heading: string; [key: string]: string };

type LegalPageProps = {
  title: string;
  intro: string;
  updatedLabel: string;
  updated: string;
  sections: Record<string, LegalSection>;
};

const LINK_PATTERN = /(https?:\/\/[^\s]*[^\s.,;:)]|[\w.+-]+@[\w-]+\.[\w.-]*\w)/g;

/** Turns URLs and email addresses in plain text into links. */
function linkify(text: string): ReactNode[] {
  return text.split(LINK_PATTERN).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    const href = part.includes("@") && !part.startsWith("http") ? `mailto:${part}` : part;
    return (
      <a
        key={i}
        href={href}
        className="break-words text-brand underline underline-offset-4 hover:text-foreground"
        {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {part}
      </a>
    );
  });
}

/** Groups a section's keys into paragraphs and bullet lists, in written order. */
function blocks(section: LegalSection) {
  const out: Array<{ kind: "p"; text: string } | { kind: "ul"; items: string[] }> = [];
  for (const [key, text] of Object.entries(section)) {
    if (key === "heading") continue;
    if (key.startsWith("li")) {
      const last = out[out.length - 1];
      if (last?.kind === "ul") last.items.push(text);
      else out.push({ kind: "ul", items: [text] });
    } else {
      out.push({ kind: "p", text });
    }
  }
  return out;
}

/** Shared layout for the Privacy Policy and Terms of Use: title, date, then headed sections. */
export function LegalPage({ title, intro, updatedLabel, updated, sections }: LegalPageProps) {
  return (
    <Section className="max-w-3xl py-14 sm:py-20">
      <h1 className="text-4xl text-balance sm:text-5xl">{title}</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {updatedLabel}: {updated}
      </p>
      <p className="mt-8 text-lg text-muted-foreground">{linkify(intro)}</p>
      {Object.entries(sections).map(([key, section]) => (
        <section key={key} aria-labelledby={`legal-${key}`} className="mt-10">
          <h2 id={`legal-${key}`} className="text-2xl font-semibold">
            {section.heading}
          </h2>
          {blocks(section).map((block, i) =>
            block.kind === "p" ? (
              <p key={i} className="mt-3 leading-relaxed text-muted-foreground">
                {linkify(block.text)}
              </p>
            ) : (
              <ul key={i} className="mt-3 list-disc space-y-2 pl-6 leading-relaxed text-muted-foreground marker:text-brand/60">
                {block.items.map((item, j) => (
                  <li key={j}>{linkify(item)}</li>
                ))}
              </ul>
            ),
          )}
        </section>
      ))}
    </Section>
  );
}
