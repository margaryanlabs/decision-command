import { founder } from "./access.mjs";
import { api } from "./markets.mjs";
import { compile, tracked } from "./patch.mjs";
import script from "./bridge.js";
const compiled = new Map();
const pinned = "https://veto-signature-r19-20270101.margaryanlabs.workers.dev";
const copy = (base, body) => {
  const headers = new Headers(base.headers);
  for (const h of ["Content-Length", "Content-Encoding", "ETag", "Last-Modified", "Content-Range"])
    headers.delete(h);
  headers.set("Cache-Control", "no-store");
  headers.set("X-Veto-Version", "signature-r20");
  headers.set(
    "Content-Security-Policy",
    (headers.get("Content-Security-Policy") || "").replace(
      "wss://api.hyperliquid.xyz;",
      "wss://api.hyperliquid.xyz wss://data-stream.binance.vision wss://fstream.binance.com;",
    ),
  );
  return new Response(body, { status: base.status, headers });
};
export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url),
      path = u.pathname;
    if (path === "/api/private/binance") return founder(req, env);
    if (path.startsWith("/api/")) return api(req, env, ctx);
    if (!["GET", "HEAD"].includes(req.method)) return new Response(null, { status: 405 });
    if (path === "/signature.js")
      return new Response(script, {
        headers: {
          "content-type": "text/javascript;charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    const asset = path.startsWith("/assets/"),
      file = path.split("/").at(-1);
    if (path === "/veto-mark.svg")
      return new Response(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M3 6L15 26" stroke="white" stroke-width="4"/><path d="M18 24L29 6" stroke="#681A2B" stroke-width="4"/></svg>',
        { headers: { "content-type": "image/svg+xml" } },
      );
    if (!asset && path !== "/" && !/^\/[a-z0-9-]+\/?$/.test(path))
      return new Response(null, { status: 404 });
    // The service worker isolate holds only hash-verified public bytes. Never cache founder responses.
    const pinnedPath =
      asset && tracked(file) && path === (file.endsWith(".html") ? "/assets/panels/" : "/assets/") + file;
    const key = pinnedPath ? path : asset ? null : "/index.html";
    if (key && compiled.has(key)) {
      const { headers, body } = compiled.get(key);
      return new Response(req.method === "HEAD" ? null : body, { headers });
    }
    const original = await env.R19.fetch(new Request(pinned + (asset ? path : "/today")));
    if (!original.ok) return original;
    if (asset && !tracked(file)) return original;
    if (asset && !pinnedPath) return new Response(null, { status: 404 });
    function save(body) {
      const output = copy(original, body);
      if (key) compiled.set(key, { headers: [...output.headers], body });
      return output;
    }
    try {
      const raw = await original.text();
      if (!asset) {
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
        if (
          Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("") !==
          "b4ab5e92123ab9785351e1075308f284f0570334aa9bbbb70bebfe09b9543f15"
        )
          throw Error("reference changed");
        return save(raw.replace("<head>", '<head><script src="/signature.js"></script>'));
      }
      return save(await compile(file, raw));
    } catch {
      return new Response("VETO · Reference unavailable", {
        status: 503,
        headers: { "cache-control": "no-store" },
      });
    }
  },
};
