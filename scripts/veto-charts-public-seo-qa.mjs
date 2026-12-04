import assert from "node:assert/strict";
import { request } from "node:http";

const local = new URL(process.argv[2] ?? "http://127.0.0.1:3486");
const canonical = "https://vetointelligence.com";
const host = new URL(canonical).host;

function read(path, options = {}) {
  return new Promise((resolve, reject) => {
    const req = request(new URL(path, local), {
      headers: { Host: options.host ?? host },
      method: options.method ?? "GET",
      timeout: 15_000,
    }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => { body += chunk; });
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body }));
      response.on("error", reject);
    });
    req.once("error", reject);
    req.once("timeout", () => req.destroy(new Error("Request timed out: " + path)));
    req.end();
  });
}

function attributes(tag) {
  return Object.fromEntries(Array.from(tag.matchAll(/([\w:-]+)="([^"]*)"/g), m =>
    [m[1].toLowerCase(), m[2].replaceAll("&amp;", "&")]));
}

function htmlHead(body) {
  const head = body.split("</head>")[0];
  const links = [...head.matchAll(/<link\b[^>]*>/gi)].map(match => attributes(match[0]));
  const meta = [...head.matchAll(/<meta\b[^>]*>/gi)].map(match => attributes(match[0]));
  return {
    title: head.match(/<title>([^<]+)<\/title>/)?.[1],
    lang: head.match(/<html lang="([^"]+)"/)?.[1],
    links,
    meta,
    jsonLd: [...head.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)].map(m => JSON.parse(m[1])),
  };
}

const sitemap = await read("/sitemap.xml");
assert.equal(sitemap.status, 200);
assert.match(sitemap.headers["content-type"], /^application\/xml/);
assert.match(sitemap.body, /xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml"/);
const entries = [...sitemap.body.matchAll(/<url>(.*?)<\/url>/gs)].map(match => {
  const url = match[1].match(/<loc>([^<]+)<\/loc>/)[1];
  const alternate = Object.fromEntries([...match[1].matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)]
    .map(alternate => [alternate[1], alternate[2]]));
  return { url, alternate };
});
const locations = new Set(entries.map(entry => entry.url));
assert.equal(locations.size, entries.length, "duplicate sitemap locations");
for (const path of ["/", "/veto-charts", "/helix-private", "/charts-bots", "/academy", "/academy/foundation", "/pricing", "/support", "/faq", "/billing-policy", "/refund-policy"]) {
  assert(locations.has(canonical + path), path);
  assert(locations.has(canonical + path + "?lang=ru"), path + "?lang=ru");
}

const robots = await read("/robots.txt");
assert.equal(robots.status, 200);
assert.match(robots.headers["content-type"], /^text\/plain/);
assert.match(robots.body, /^Sitemap: https:\/\/vetointelligence.com\/sitemap.xml$/m);
assert.doesNotMatch(robots.body, /Disallow:.*(?:account|checkout|billing|login)/);
for (const path of ["/robots.txt", "/sitemap.xml"]) {
  const head = await read(path, { method: "HEAD" });
  assert.equal(head.status, 200, path);
  assert.equal(head.body, "", path);
}

const titles = new Set();
const descriptions = new Set();
for (const { url, alternate } of entries) {
  const { origin, pathname, search } = new URL(url);
  assert.equal(origin, canonical, url);
  assert(["", "?lang=ru"].includes(search), url);
  const locale = search ? "ru" : "en";
  assert.deepEqual(alternate, {
    en: canonical + pathname, ru: canonical + pathname + "?lang=ru", "x-default": canonical + pathname,
  }, url);
  assert(Object.values(alternate).every(item => locations.has(item)), url);
  const page = await read(pathname + search);
  assert.equal(page.status, 200, url);
  assert.equal(page.headers["x-robots-tag"], undefined, url);
  assert.match(page.body, /<main[\s>]|<h1[\s>]/, url);
  const head = htmlHead(page.body);
  assert.equal(head.lang, locale, url);
  assert(head.title && !titles.has(head.title), url + " title");
  titles.add(head.title);
  const description = head.meta.filter(tag => tag.name === "description");
  assert.equal(description.length, 1, url);
  assert(description[0].content && !descriptions.has(description[0].content), url + " description");
  descriptions.add(description[0].content);
  assert.equal(head.meta.find(tag => tag.property === "og:url")?.content, url);
  assert.equal(head.meta.find(tag => tag.property === "og:image")?.content, canonical + "/assets/veto-charts-social.png");
  assert(!head.meta.some(tag => tag.name === "robots" && tag.content?.includes("noindex")), url);
  assert.deepEqual(head.links.filter(tag => tag.rel === "canonical").map(tag => tag.href), [url]);
  assert.deepEqual(Object.fromEntries(head.links.filter(tag => tag.rel === "alternate")
    .map(tag => [tag.hreflang, tag.href])), alternate);
  if (pathname === "/") assert(head.jsonLd[0]?.["@graph"].some(item => item["@type"] === "WebSite"), url);
  if (pathname === "/veto-charts") {
    assert.equal(head.jsonLd[0]?.["@type"], "WebApplication", url);
    const legalNav = page.body.match(/<nav[^>]*class="v45-legal-links[^"]*"[^>]*>(.*?)<\/nav>/s)?.[1];
    assert(legalNav, url + " chart legal links");
    const policies = [...legalNav.matchAll(/<a\b[^>]*>/g)].map(tag => attributes(tag[0]).href);
    for (const policy of ["/terms", "/privacy", "/risk-disclosure", "/billing-policy", "/refund-policy", "/support"]) {
      assert(policies.includes(policy + search), url + " legal link " + policy);
    }
  }
  if (pathname === "/academy/book") assert.equal(head.jsonLd[0]?.["@type"], "Book", url);
}

for (const path of ["/account", "/login", "/checkout", "/billing", "/support?view=requests&lang=ru",
  "/support?view=queue", "/helix-private?mode=live", "/charts-bots?engine=helix", "/community?compose=1",
  "/academy?lang=hy", "/api/charts-server-health", "/intelligence/veto-editorial-wire.json",
  "/research/frontier-ledger.json", "/seo-qa-missing-page"]) {
  const result = await read(path);
  assert.match(result.headers["x-robots-tag"] ?? "", /noindex/, path);
  if (result.headers["content-type"]?.startsWith("text/html")) {
    assert(!htmlHead(result.body).links.some(tag => tag.rel === "canonical"), path);
  }
  if (path === "/seo-qa-missing-page") assert.equal(result.status, 404);
}
for (const [path, destination] of [
  ["/pricing/", "/pricing"], ["/helix-private?lang=en", "/helix-private"],
  ["/support?view=faq&lang=ru", "/faq?lang=ru"],
]) {
  const result = await read(path);
  assert.equal(result.status, 308, path);
  assert.equal(result.headers.location, canonical + destination, path);
}
const www = await read("/academy?lang=ru", { host: "www." + host });
assert.equal(www.status, 308);
assert.equal(www.headers.location, canonical + "/academy?lang=ru");
const tracked = htmlHead((await read("/pricing?lang=ru&utm_source=seo-qa")).body);
assert.equal(tracked.links.find(tag => tag.rel === "canonical")?.href, canonical + "/pricing?lang=ru");
const preview = await read("/pricing?lang=ru", { host: "preview.example" });
assert.match(preview.headers["x-robots-tag"] ?? "", /noindex/);
assert.doesNotMatch((await read("/robots.txt", { host: "preview.example" })).body, /Sitemap:/);
const socialImage = await read("/assets/veto-charts-social.png", { method: "HEAD" });
assert.equal(socialImage.status, 200);
assert.match(socialImage.headers["content-type"], /^image\/png/);
console.log(`SEO SSR verified: ${entries.length} unique localized URLs, crawl controls, 404, canonical aliases and social image`);
