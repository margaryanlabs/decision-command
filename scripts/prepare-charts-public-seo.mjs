/**
 * Explicit opt-in for indexable VETO Charts production builds.
 *
 * Usage (after npm run build:charts-review):
 *   VETO_PUBLIC_INDEXING=1 node scripts/prepare-charts-public-seo.mjs
 *
 * Review builds remain noindex by default. Server-side X-Robots-Tag headers
 * MUST also be checked on the production host before enabling indexing.
 */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

assert.equal(process.env.VETO_PUBLIC_INDEXING, "1",
  "Public indexing is opt-in. Do not run this against preview/staging.");
const origin = process.env.VETO_CANONICAL_ORIGIN || "https://vetointelligence.com";
const parsed = new URL(origin);
assert.equal(parsed.protocol, "https:", "Canonical origin must use HTTPS");
assert.equal(parsed.pathname, "/", "Canonical origin must not include a path");
assert.equal(parsed.search, "", "Canonical origin must not include a query");
assert.equal(parsed.hash, "", "Canonical origin must not include a fragment");
const site = parsed.origin;
const dist = path.resolve(process.env.VETO_CHARTS_DIST_DIR || "dist/charts-review");
const routes = [
  {
    dir: "",
    pathname: "/",
    title: "VETO Intelligence — Explainable Trading Charts & Market Analysis",
    description: "Explore VETO Charts: interactive crypto charts, explainable market structure, observed evidence and risk-aware research tools. Understand the market before you trade.",
    schemaType: "WebSite",
  },
  {
    dir: "veto-charts",
    pathname: "/veto-charts/",
    title: "VETO Charts — Interactive Crypto Charts & Explainable Market Structure",
    description: "Analyze crypto market structure with VETO Charts: interactive candlesticks, explained support and resistance, research context and evidence-aware chart analysis.",
    schemaType: "SoftwareApplication",
  },
];

const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll('"', "&quot;")
  .replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const safeJson = (v) => JSON.stringify(v).replaceAll("<", "\\u003c");
for (const page of routes) {
  const filename = path.join(dist, page.dir, "index.html");
  let html = await readFile(filename, "utf8");
  assert.match(html, /<head>/i, "Built page must contain <head>");
  assert.match(html, /<meta\s+name="robots"\s+content="noindex,nofollow"\s*\/?>/i,
    "Refuse to rewrite an unexpected build: review noindex tag missing");
  html = html.replace(/<meta\s+name="robots"\s+content="noindex,nofollow"\s*\/?>/i,
    '<meta name="robots" content="index,follow,max-image-preview:large"/>');
  html = html.replace(/<title>[^<]*<\/title>/i, '<title>' + esc(page.title) + '</title>');
  html = html.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    '<meta name="description" content="' + esc(page.description) + '"/>');

  const canonical = new URL(page.pathname, site).href;
  const schema = page.schemaType === "WebSite"
    ? {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "VETO Intelligence",
        url: site + "/",
        publisher: { "@type": "Organization", name: "VETO Intelligence", url: site + "/" },
        description: page.description,
      }
    : {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "VETO Charts",
        url: canonical,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Web",
        publisher: { "@type": "Organization", name: "VETO Intelligence", url: site + "/" },
        description: page.description,
      };
  const additions = [
    '<link rel="canonical" href="' + esc(canonical) + '"/>',
    '<meta property="og:type" content="website"/>',
    '<meta property="og:site_name" content="VETO Intelligence"/>',
    '<meta property="og:title" content="' + esc(page.title) + '"/>',
    '<meta property="og:description" content="' + esc(page.description) + '"/>',
    '<meta property="og:url" content="' + esc(canonical) + '"/>',
    '<meta name="twitter:card" content="summary"/>',
    '<meta name="twitter:title" content="' + esc(page.title) + '"/>',
    '<meta name="twitter:description" content="' + esc(page.description) + '"/>',
    '<script type="application/ld+json">' + safeJson(schema) + '</script>',
  ];
  if (page.pathname === "/") {
    additions.push('<meta name="google-site-verification" content="' +
      esc(process.env.VETO_GOOGLE_SITE_VERIFICATION) + '"/>');
  }
  const tags = additions.filter((v) => !v.includes('content="undefined"'));
  html = html.replace(/<\/head>/i, tags.join("") + "</head>");
  await writeFile(filename, html);
}
await writeFile(path.join(dist, "robots.txt"),
  "User-agent: *\nAllow: /\n\nSitemap: " + site + "/sitemap.xml\n");
const urls = routes.map((route) =>
  "  <url><loc>" + esc(new URL(route.pathname, site).href) + "</loc></url>").join("\n");
await writeFile(path.join(dist, "sitemap.xml"),
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls + '\n</urlset>\n');
console.log("SEO production output prepared in " + dist);
console.log("Canonical domain: " + site);
console.log("Indexable routes: /, /veto-charts/");
console.log("Account/login/register/legal routes keep their review noindex tags.");
console.log("IMPORTANT: confirm production does not send X-Robots-Tag: noindex.");
