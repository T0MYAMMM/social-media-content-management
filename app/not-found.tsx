import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getDictionary();
  return (
    <div className="grid min-h-screen place-items-center bg-background px-6 text-center">
      <div className="max-w-md">
        <p className="font-display text-6xl font-semibold tracking-tight text-brand">404</p>
        <h1 className="mt-3 text-xl font-semibold tracking-tight">{t.errorPages.notFoundTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.errorPages.notFoundBody}
        </p>
        <Button asChild className="mt-6">
          <Link href="/">{t.errorPages.backHome}</Link>
        </Button>
      </div>
    </div>
  );
}
