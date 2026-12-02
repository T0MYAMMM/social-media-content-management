"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useMounted } from "@/hooks/use-mounted";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/provider";

export function ThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme();
  const mounted = useMounted();
  const t = useT();

  const isDark = mounted && resolvedTheme === "dark";
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t.theme.toggle}
      title={isDark ? t.theme.switchToLight : t.theme.switchToDark}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="size-11 rounded-full"
    >
      {/* render both, cross-fade via opacity, to avoid hydration flash */}
      <Sun className={`size-4 transition-all ${isDark ? "scale-100 rotate-0" : "scale-0 -rotate-90 absolute"}`} />
      <Moon className={`size-4 transition-all ${isDark ? "scale-0 rotate-90 absolute" : "scale-100 rotate-0"}`} />
    </Button>
  );
}
