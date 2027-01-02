import { embedPanel } from "./panels.mjs";
import signature from "./worker.mjs";
import { verifiedOwner } from "./access.mjs";
import { admit, response } from "./markets.mjs";
import { quantBars, quantHealth, quantMacro } from "./quant-origin.mjs";
import { sovereign } from "./sovereign.mjs";
import manifest from "./R19.sha256";

const embedded = new Map();
const hashes = new Map(manifest.trim().split("\n").map(line=>line.split("  ").reverse()));
const pages = new Set(["/today","/oracle","/veto-charts","/sentinel","/portfolio"]);
const reject = status => new Response(null,{status,headers:{"Cache-Control":"no-store"}});

export async function reference(request, env) {
  const path = new URL(request.url).pathname;
  const key = path === "/today" ? "index.html" : path.slice(1);
  if (!hashes.has(key)) return reject(404);
  const {value,metadata} = await env.REFERENCE.getWithMetadata("r19:"+key, "arrayBuffer");
  if (!value) return reject(503);
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",value)),
    n=>n.toString(16).padStart(2,"0")).join("");
  if (hash !== hashes.get(key)) return reject(503);
  const headers = new Headers({"Content-Type":metadata.type});
  if (metadata.csp) headers.set("Content-Security-Policy",metadata.csp);
  return new Response(value,{headers});
}

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      if (env.EXECUTION_AUTHORIZED !== "false" || env.DATA_LICENSE_MODE !== "INTERNAL" ||
          !(await verifiedOwner(request,env))) return reject(403);
      if (!["GET","HEAD"].includes(request.method)) return reject(405);
      if (url.pathname === "/") return new Response(null,{status:302,headers:{Location:"/today","Cache-Control":"no-store"}});
      if (url.pathname === "/sovereign" || url.pathname === "/sovereign/") {
        // Mobile share links and Access redirects may append query parameters.
        // The diagnostic page takes no inputs; ignore them and construct every upstream path internally.
        if (!admit("sovereign")) return reject(429);
        const result=await sovereign(env), headers=new Headers(result.headers);
        headers.set("X-Content-Type-Options","nosniff");
        headers.set("X-Robots-Tag","noindex, nofollow");
        headers.set("Referrer-Policy","no-referrer");
        headers.set("X-Frame-Options","DENY");
        headers.set("X-Veto-Execution","disabled");
        return new Response(request.method==="HEAD"?null:result.body,{headers});
      }
      const api = url.pathname.startsWith("/api/");
      if (!pages.has(url.pathname) && !api && !hashes.has(url.pathname.slice(1)) &&
          !["/signature.js","/veto-mark.svg"].includes(url.pathname)) return reject(404);
      if (url.pathname === "/index.html" || url.searchParams.has("example") ||
          (url.pathname.endsWith(".html") && !pages.has(url.pathname.slice(14,-5)))) return reject(404);
      if (api && (request.method !== "GET" || request.headers.get("sec-fetch-site") !== "same-origin"))
        return reject(403);
      let result, fromQuant = false;
      if (url.pathname === "/api/v1/quant/status") {
        if (url.search) return reject(400);
        if (!admit("quant-status")) return reject(429);
        result = response(await quantHealth(env));
      }
      if (url.pathname === "/api/v1/quant/macro") {
        if (url.search) return reject(400);
        if (!admit("quant-macro")) return reject(429);
        result = response(await quantMacro(env));
      }
      if (url.pathname === "/api/v1/candles" && env.VETO_QUANT_INTERNAL_TOKEN) {
        if (!admit("quant-origin")) return reject(429);
        const bars = await quantBars(url,env).catch(()=>null);
        if (bars) { result = response(bars); fromQuant = true; }
      }
      // Keep the R20 venue adapter on a missing origin. No synthetic candles or venue switching.
      result ??= await signature.fetch(request, {R19:{fetch:r=>reference(r,env)}},ctx);
      if (result.ok && url.pathname.endsWith(".html") && request.method === "GET") {
        if (!embedded.has(url.pathname)) {
          const content = await embedPanel(await result.text(), path => reference(new Request(url.origin+path),env));
          embedded.set(url.pathname,content);
        }
        result = new Response(embedded.get(url.pathname),{headers:result.headers});
      }
      const headers = new Headers(result.headers);
      headers.set("Cache-Control","private, no-store");
      headers.set("X-Content-Type-Options","nosniff");
      headers.set("X-Robots-Tag","noindex, nofollow");
      headers.set("Referrer-Policy","same-origin");
      headers.set("X-Frame-Options","SAMEORIGIN");
      headers.set("X-Veto-Execution","disabled");
      if (url.pathname === "/api/v1/candles")
        headers.set("X-Veto-Source", result.ok ? (fromQuant ? "quant" : "venue") : "unavailable");
      return new Response(request.method==="HEAD" ? null : result.body,{status:result.status,headers});
    } catch {
      return reject(503);
    }
  }
};
