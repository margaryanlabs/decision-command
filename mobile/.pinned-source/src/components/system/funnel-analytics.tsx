import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { trackPublicPage } from "@/lib/product-analytics";

const TRACKED_PREFIXES = ["/", "/why-veto", "/pricing", "/faq", "/auth", "/onboarding", "/terminal"];

export function FunnelAnalytics() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    if (!TRACKED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return;
    trackPublicPage(pathname);
  }, [pathname]);

  return null;
}
