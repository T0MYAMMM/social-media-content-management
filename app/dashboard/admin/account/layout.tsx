import type { ReactNode } from "react";
import { SettingsLayout } from "@/components/settings/settings-layout";

export default function SettingsAreaLayout({ children }: { children: ReactNode }) {
  return <SettingsLayout>{children}</SettingsLayout>;
}
