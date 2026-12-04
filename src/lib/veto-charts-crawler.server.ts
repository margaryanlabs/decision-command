import { chartsSitemap, isPrivatePublicVariant, normalizePath, publicPage, VETO_ORIGIN } from "./veto-charts-public-seo";

const primaryHost = new URL(VETO_ORIGIN).hostname;
const noIndex = "noindex, nofollow";

export function isPrimaryVetoHost(url: URL) {
  return url.hostname === primaryHost;
}

export function crawlerResponse(request: Request, enabled: boolean): Response | undefined {
  const { method } = request;
  if (method !== "GET" && method !== "HEAD") return undefined;
  const url = new URL(request.url);
  const path = normalizePath(url.pathname);
  if (path === "/robots.txt") {
    const ready = enabled && isPrimaryVetoHost(url);
    const text = enabled
      ? ["User-agent: *", "Disallow: /api/", "Disallow: /_serverFn/", "Disallow: /mcp",
        ...(ready ? ["", "Sitemap: " + VETO_ORIGIN + "/sitemap.xml"] : []), ""].join("\n")
      : "User-agent: *\nAllow: /\n";
    return new Response(method === "HEAD" ? null : text, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
    });
  }
  if (!enabled) return undefined;
  if (path === "/sitemap.xml") {
    return new Response(method === "HEAD" ? null : chartsSitemap(), {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
        ...(!isPrimaryVetoHost(url) ? { "X-Robots-Tag": noIndex } : {}),
      },
    });
  }
  if (!publicPage(path)) return undefined;
  // Query-driven product state remains intact. Redirect only safe canonical aliases.
  const alternateHost = url.hostname === "www." + primaryHost;
  const sharedCase = url.searchParams.getAll("case");
  const preserveCaseLocale = path === "/" && sharedCase.length === 1 && /^[012]$/.test(sharedCase[0] ?? "");
  const explicitEnglish = !preserveCaseLocale &&
    url.searchParams.getAll("lang").length === 1 && url.searchParams.get("lang") === "en";
  const faqAlias = path === "/support" && url.searchParams.get("view") === "faq" && !url.searchParams.has("article");
  if (alternateHost || path !== url.pathname || explicitEnglish || faqAlias) {
    if (explicitEnglish) url.searchParams.delete("lang");
    if (faqAlias) url.searchParams.delete("view");
    const origin = isPrimaryVetoHost(url) || alternateHost ? VETO_ORIGIN : url.origin;
    return Response.redirect(origin + (faqAlias ? "/faq" : path) + url.search, 308);
  }
  return undefined;
}

export function crawlerHeader(request: Request, status: number) {
  const url = new URL(request.url);
  return status >= 400 || !isPrimaryVetoHost(url) || !publicPage(url.pathname) ||
    isPrivatePublicVariant(url.pathname, url.searchParams) ? noIndex : undefined;
}
