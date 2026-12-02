"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, ArrowRight, Lightbulb } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { PageTitle } from "@/components/shared/page-title";
import { useI18n } from "@/lib/i18n/provider";
import {
  HELP_BASE,
  adjacentArticles,
  articleBlocks,
  articleHref,
  type ArticleBlock,
  type ArticleId,
} from "@/lib/onboarding/help";

/** One how-to article. Opening it marks it read for this member. */
export function HelpArticle({ id }: { id: ArticleId }) {
  const { t } = useI18n();
  const h = t.help.articleList;
  const article = t.help.articles[id];
  const blocks = React.useMemo(() => articleBlocks(article.body), [article.body]);
  const { prev, next } = adjacentArticles(id);

  const progress = useQuery(api.onboarding.progress);
  const markRead = useMutation(api.onboarding.markArticleRead);
  const alreadyRead = progress?.articlesRead.includes(id);
  React.useEffect(() => {
    // Write once the row is known, and only when it changes something.
    if (progress === undefined || alreadyRead) return;
    markRead({ articleId: id }).catch(() => {
      // Read state is a convenience; the article still shows.
    });
  }, [id, progress, alreadyRead, markRead]);

  return (
    <article className="reveal mx-auto max-w-3xl">
      <Link
        href={HELP_BASE}
        className="-ml-1 inline-flex items-center gap-1.5 rounded-md px-1 text-sm font-medium text-muted-foreground transition hover:text-accent-ink touch:min-h-11"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {h.back}
      </Link>

      <header className="mt-4 space-y-3 border-b border-border/60 pb-6">
        <PageTitle>{article.title}</PageTitle>
        <p className="max-w-[62ch] text-lg leading-relaxed text-muted-foreground">{article.summary}</p>
      </header>

      <div className="max-w-[68ch] space-y-5 py-8 text-[0.9375rem] leading-7">
        {blocks.map((block, i) => (
          <Block key={i} block={block} />
        ))}
      </div>

      <nav aria-label={h.moreArticles} className="grid gap-3 border-t border-border/60 pt-6 sm:grid-cols-2">
        {prev ? <Neighbour id={prev} direction="prev" /> : <span className="hidden sm:block" />}
        {next && <Neighbour id={next} direction="next" />}
      </nav>
    </article>
  );
}

function Block({ block }: { block: ArticleBlock }) {
  const { t } = useI18n();
  switch (block.kind) {
    case "h":
      return <h2 className="pt-3 text-lg font-semibold leading-snug">{block.text}</h2>;
    case "p":
      return <p>{block.text}</p>;
    case "tip":
      return (
        <p className="flex gap-3 rounded-lg bg-surface-2 px-4 py-3 text-sm leading-6">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
          <span>
            <span className="font-semibold">{t.help.articleList.tip} </span>
            {block.text}
          </span>
        </p>
      );
    case "steps":
      return (
        <ol className="space-y-3">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-3">
              <span
                aria-hidden
                className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-accent-ink tabular-nums"
              >
                {i + 1}
              </span>
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </ol>
      );
  }
}

function Neighbour({ id, direction }: { id: ArticleId; direction: "prev" | "next" }) {
  const { t } = useI18n();
  const h = t.help.articleList;
  const isNext = direction === "next";
  return (
    <Link
      href={articleHref(id)}
      className={
        "group flex flex-col gap-1 rounded-lg border border-border/60 bg-card px-4 py-3 transition hover:border-primary/40 hover:bg-accent/40 " +
        (isNext ? "sm:items-end sm:text-right" : "")
      }
    >
      <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
        {!isNext && <ArrowLeft className="size-3.5" aria-hidden />}
        {isNext ? h.next : h.prev}
        {isNext && <ArrowRight className="size-3.5" aria-hidden />}
      </span>
      <span className="font-semibold">{t.help.articles[id].title}</span>
    </Link>
  );
}
