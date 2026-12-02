"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CircleHelp, Compass, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMe } from "@/hooks/use-me";
import { useT } from "@/lib/i18n/provider";
import { HELP_BASE, tourForPath } from "@/lib/onboarding/help";
import { PendingTourRunner, useLaunchTour } from "./launch-tour";

/**
 * Top-bar "?" menu: the help center, this page's tour (when it has one) and
 * the getting-started guide. Also hosts the runner that starts a tour asked
 * for from another page, since the top bar is on every dashboard page.
 */
export function HelpMenu() {
  const t = useT();
  const h = t.help.menu;
  const pathname = usePathname() ?? "";
  const me = useMe();
  const launch = useLaunchTour();
  const pageTour = me ? tourForPath(pathname, me.role) : null;

  return (
    <>
      <PendingTourRunner />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" className="size-11" aria-label={h.open} title={h.open}>
            <CircleHelp className="size-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} className="min-w-56">
          <DropdownMenuItem asChild className="touch:min-h-11">
            <Link href={HELP_BASE}>
              <BookOpen className="size-4" aria-hidden />
              {h.helpCenter}
            </Link>
          </DropdownMenuItem>
          {pageTour && (
            <DropdownMenuItem className="touch:min-h-11" onSelect={() => launch(pageTour)}>
              <Compass className="size-4" aria-hidden />
              {h.replayTour}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild className="touch:min-h-11">
            <Link href={`${HELP_BASE}#getting-started`}>
              <ListChecks className="size-4" aria-hidden />
              {h.gettingStarted}
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
