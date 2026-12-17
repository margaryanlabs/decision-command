import { useEffect, useLayoutEffect, useRef, useState } from "react";

// One history entry for the terminal surface. Switching tabs and unfolding
// must not accumulate entries or close a neighbouring route's dialog.
export function useTerminalBack(active: boolean, dismiss: () => void) {
  const close = useRef(dismiss);
  useLayoutEffect(() => {
    close.current = dismiss;
  });
  const [revision, rearm] = useState(0);
  useEffect(() => {
    if (!active || !window.matchMedia("(max-width: 900px), (pointer: coarse)").matches) return;
    const url = location.href;
    const marker = "terminal-" + (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
    window.history.pushState({ ...window.history.state, vetoSheet: marker }, "");
    let popped = false;
    const back = (event: PopStateEvent) => {
      // Forward navigation or returning from a nested history entry to our
      // own marker is not a request to dismiss the terminal surface.
      if (popped || location.href !== url || event.state?.vetoSheet === marker) return;
      popped = true;
      close.current();
      // If an underlying layer is still open, arm Back for that one.
      rearm((n) => n + 1);
    };
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      if (!popped && location.href === url && window.history.state?.vetoSheet === marker)
        window.history.back();
    };
  }, [active, revision]);
}
