import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * The page title on every admin screen: the display token from tokens-b.json
 * (Parkinsans 44/50, weight 700; 34/40 below 720 px). One per page.
 */
export function PageTitle({ className, ...props }: React.ComponentProps<"h1">) {
  return (
    <h1
      className={cn("font-display text-display-mobile min-[720px]:text-display", className)}
      {...props}
    />
  );
}
