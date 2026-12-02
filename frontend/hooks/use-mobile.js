import * as React from "react"

// Project change: dashboards switch the Sidebar to a Sheet below Tailwind `lg` (area-rules.md).
const MOBILE_BREAKPOINT = 1024
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

// Project change: useSyncExternalStore instead of setState inside an effect
// (react-hooks/set-state-in-effect). The server snapshot is "desktop".
function subscribe(onChange) {
  const mql = window.matchMedia(QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  )
}
