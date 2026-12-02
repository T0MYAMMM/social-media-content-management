"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthActions } from "@convex-dev/auth/react";
import { LogOut } from "lucide-react";
import { PageTitle } from "@/components/shared/page-title";
import { useMe } from "@/hooks/use-me";
import { useT } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";
import { SETTINGS_BASE, SETTINGS_NAV } from "./settings-nav";

const itemClass =
  "flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The settings area: its own menu on the left (a scrolling row on small
 * screens) and the open section on the right. Sections the member's role
 * can't use are left out of the menu.
 */
export function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const { signOut } = useAuthActions();
  const me = useMe();
  const t = useT();
  const s = t.settingsArea;
  const items = SETTINGS_NAV.filter((item) => !item.cap || !!me?.capabilities[item.cap]);
  // On small screens the menu is a scrolling row: keep the open section in
  // view. Role-gated items appear once the member loads, hence the count.
  const activeRef = React.useRef<HTMLAnchorElement>(null);
  React.useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname, items.length]);
  const isActive = (href: string) =>
    href === SETTINGS_BASE ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="space-y-6">
      <PageTitle>{s.title}</PageTitle>
      <div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <nav aria-label={s.menuLabel} className="min-w-0">
          <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:sticky md:top-0 md:mx-0 md:flex-col md:overflow-visible md:px-0 md:pb-0">
            {items.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    ref={active ? activeRef : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      itemClass,
                      active
                        ? "bg-primary/12 font-semibold text-accent-ink"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    {s.nav[item.id]}
                  </Link>
                </li>
              );
            })}
            <li className="md:mt-4 md:border-t md:pt-4">
              <button
                type="button"
                onClick={() => void signOut()}
                className={cn(itemClass, "w-full text-muted-foreground hover:bg-accent hover:text-foreground")}
              >
                <LogOut className="size-4 shrink-0" aria-hidden />
                {s.nav.logOut}
              </button>
            </li>
          </ul>
        </nav>
        <div className="min-w-0 max-w-3xl">{children}</div>
      </div>
    </div>
  );
}
