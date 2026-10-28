import * as React from "react"

const subscribe = () => () => {}

/** True after hydration on the client, false during SSR/prerender. */
export function useMounted(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
