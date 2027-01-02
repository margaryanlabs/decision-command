import { response } from "./markets.mjs";
const decode = (part) =>
  Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), (ch) => ch.charCodeAt(0));
const read = (part) => JSON.parse(new TextDecoder().decode(decode(part)));
// Production builds must be on an Access-protected hostname. Never trust email headers.
export async function founder(req, env) {
  if (req.method !== "GET") return response(null, 405);
  const url = new URL(req.url);
  if (url.hostname.endsWith(".workers.dev") || !env.ACCOUNT_ORIGIN) return response(null);
  try {
    if (
      url.hostname !== env.FOUNDER_HOST ||
      url.search ||
      req.headers.get("Sec-Fetch-Site") !== "same-origin"
    )
      throw Error();
    if (
      !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM) ||
      !env.ACCESS_AUD ||
      !env.FOUNDER_EMAIL ||
      !(env.VETO_ACCOUNT_TOKEN?.length >= 32)
    )
      throw Error();
    const issuer = "https://" + env.ACCESS_TEAM;
    const [head, body, sig, ...tail] = (req.headers.get("Cf-Access-Jwt-Assertion") || "").split(".");
    const h = read(head);
    if (tail.length || !sig || h.alg !== "RS256" || typeof h.kid !== "string") throw Error();
    const r = await fetch(issuer + "/cdn-cgi/access/certs", {
      redirect: "manual",
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) throw Error();
    const jwk = (await r.json()).keys.find((k) => k.kid === h.kid && k.kty === "RSA");
    const algo = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const key = await crypto.subtle.importKey("jwk", jwk, algo, false, ["verify"]);
    if (!(await crypto.subtle.verify(algo, key, decode(sig), new TextEncoder().encode(head + "." + body))))
      throw Error();
    const p = read(body),
      now = Date.now() / 1000;
    if (
      p.iss !== issuer ||
      !Array.isArray(p.aud) ||
      !p.aud.includes(env.ACCESS_AUD) ||
      p.email !== env.FOUNDER_EMAIL ||
      !Number.isFinite(p.exp) ||
      p.exp <= now ||
      p.nbf > now ||
      p.iat > now + 30
    )
      throw Error();
    const origin = new URL(env.ACCOUNT_ORIGIN);
    if (origin.protocol !== "https:" || origin.origin !== env.ACCOUNT_ORIGIN) throw Error();
    const account = await fetch(origin.origin + "/founder/binance", {
      redirect: "manual",
      headers: { Authorization: "Bearer " + env.VETO_ACCOUNT_TOKEN },
      signal: AbortSignal.timeout(11000),
    });
    if (!account.ok) throw Error();
    const value = await account.json();
    if (
      value.execution_authorized !== false ||
      !Number.isSafeInteger(value.observedAt) ||
      Math.abs(Date.now() - value.observedAt) > 30000
    )
      throw Error();
    return response(value);
  } catch {
    return response(null, 403);
  }
}
