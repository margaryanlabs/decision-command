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
    const marker = "terminal-" + crypto.randomUUID();
    window.history.pushState({ ...window.history.state, vetoSheet: marker }, "");
    let popped = false;
    const back = () => {
      if (popped || location.href !== url) return;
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
