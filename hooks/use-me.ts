"use client"

import { useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "@/convex/_generated/api"

/** The signed-in member as `users:currentUser` returns it. */
export type Me = NonNullable<FunctionReturnType<typeof api.users.currentUser>>
export type Capabilities = Me["capabilities"]
export type Capability = { [K in keyof Capabilities]: Capabilities[K] extends boolean ? K : never }[keyof Capabilities]

/**
 * The signed-in member: `undefined` while loading, `null` when signed out.
 * Convex shares one subscription between every caller of the same query.
 */
export function useMe(): Me | null | undefined {
  return useQuery(api.users.currentUser)
}

/**
 * Whether the signed-in member may do `cap` (`undefined` while loading). The
 * server enforces every rule; this only decides which controls to show.
 */
export function useCan(cap: Capability): boolean | undefined {
  const me = useMe()
  if (me === undefined) return undefined
  return !!me?.capabilities[cap]
}

/**
 * Whether to show controls that change content (editor and up). False while
 * loading, so a viewer never sees a control that would fail.
 */
export function useCanEdit(): boolean {
  return !!useCan("editContent")
}
