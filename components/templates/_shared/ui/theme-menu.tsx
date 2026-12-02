"use client";

import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui";
import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useMounted } from "@/hooks/use-mounted";
import { useT } from "@/lib/i18n/provider";

type ThemeChoice = "system" | "light" | "dark";

const CHOICES: { value: ThemeChoice; icon: LucideIcon }[] = [
  { value: "system", icon: Monitor },
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
];

/**
 * Top-bar theme control: an icon button that opens System / Light / Dark, with
 * a check on the active choice. The button shows the active choice's icon
 * (the monitor until the client knows the stored theme).
 */
export function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const t = useT();
  const active: ThemeChoice = mounted && (theme === "light" || theme === "dark") ? theme : "system";
  const TriggerIcon = CHOICES.find((c) => c.value === active)?.icon ?? Monitor;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="size-11" aria-label={t.theme.choose} title={t.theme.choose}>
          <TriggerIcon className="size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="min-w-44">
        <DropdownMenuPrimitive.RadioGroup value={active} onValueChange={setTheme}>
          {CHOICES.map(({ value, icon: Icon }) => (
            <DropdownMenuPrimitive.RadioItem
              key={value}
              value={value}
              className="relative flex min-h-9 cursor-default items-center gap-2 rounded-sm px-2 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-[state=checked]:font-semibold touch:min-h-11"
            >
              <Icon className="size-4 text-muted-foreground" aria-hidden />
              {t.theme[value]}
              <DropdownMenuPrimitive.ItemIndicator className="ml-auto">
                <Check className="size-4 text-accent-ink" aria-hidden />
              </DropdownMenuPrimitive.ItemIndicator>
            </DropdownMenuPrimitive.RadioItem>
          ))}
        </DropdownMenuPrimitive.RadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
