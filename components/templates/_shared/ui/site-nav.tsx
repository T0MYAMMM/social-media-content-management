"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Brand, Cta, NavItem } from "../types/common";
import { useT } from "@/lib/i18n/provider";

/**
 * Shared public site nav. Per-template config:
 * - `brand`   : brand identity (letter + name)
 * - `homeHref`: link target for the brand mark
 * - `items`   : nav items
 * - `cta`     : optional CTA button on the right
 * - `extras`  : optional extra buttons rendered before CTA (e.g. ID/EN toggle)
 * - `menuExtras`: optional controls shown at the bottom of the mobile menu
 */
export function SiteNav({
  brand,
  homeHref,
  items,
  cta,
  extras,
  menuExtras,
}: {
  brand: Pick<Brand, "brandLetter" | "brandName">;
  homeHref: string;
  items: NavItem[];
  cta?: Cta;
  extras?: React.ReactNode;
  menuExtras?: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const t = useT();
  const [open, setOpen] = React.useState(false);
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6">
        <Link href={homeHref} className="group flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid size-7 place-items-center rounded-md bg-foreground text-background transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3">
            {brand.brandLetter}
          </span>
          <span className="transition-colors group-hover:text-brand">{brand.brandName}</span>
        </Link>
        <nav className="hidden items-center gap-1 text-sm md:flex">
          {items.map((n) => {
            const on = pathname === n.href || pathname.startsWith(n.href + "/");
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "rounded-md px-3 py-1.5 font-medium transition-colors",
                  on
                    ? "bg-brand/10 text-brand"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-1 sm:gap-1.5">
          {extras}
          {cta && (
            <Button asChild size="sm">
              <Link href={cta.href}>
                {cta.label} <ArrowRight className="hidden size-3.5 sm:inline" aria-hidden />
              </Link>
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="size-11 md:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-label={t.landing.toggleMenu}
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </Button>
        </div>
      </div>
      {open && (
        <div className="border-t border-border/60 bg-background md:hidden">
          <nav className="mx-auto flex max-w-6xl flex-col px-4 py-2 sm:px-6">
            {items.map((n) => {
              const on = pathname === n.href || pathname.startsWith(n.href + "/");
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    on
                      ? "bg-brand/10 text-brand"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
            {menuExtras && <div className="mt-1 border-t border-border/60 px-1 pt-2">{menuExtras}</div>}
          </nav>
        </div>
      )}
    </header>
  );
}
