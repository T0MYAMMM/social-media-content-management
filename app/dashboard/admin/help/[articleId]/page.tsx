import { notFound } from "next/navigation";
import { HelpArticle } from "@/components/help/help-article";
import { isArticleId } from "@/lib/onboarding/help";

export default async function Page({ params }: { params: Promise<{ articleId: string }> }) {
  const { articleId } = await params;
  if (!isArticleId(articleId)) notFound();
  return <HelpArticle id={articleId} />;
}
