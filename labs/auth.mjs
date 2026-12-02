// LABS-only authorization. No public-app fallback or client role trust.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function config(env) {
  const origin = env.LABS_AUTH_ORIGIN || "";
  const founder = env.LABS_FOUNDER_UUID || "";
  const key = env.LABS_AUTH_PUBLISHABLE_KEY || "";
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(origin) || !uuid.test(founder) ||
      !/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key)) return null;
  return Object.freeze({origin, founder: founder.toLowerCase(), key});
}
export async function authorize(header, cfg, verifyUser, checkSession, now = Date.now()) {
  if (!cfg || typeof verifyUser !== "function" || typeof checkSession !== "function") return 503;
  if (typeof header !== "string" || header.length > 8192 || !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(header)) return 401;
  const token = header.slice(7);
  let claims;
  try { claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")); } catch { return 401; }
  // Untrusted claims are only used to reject; approval requires online verification.
  const t = Math.floor(now / 1000);
  if (!claims || claims.iss !== cfg.origin + "/auth/v1" || claims.aud !== "authenticated" ||
      claims.role !== "authenticated" || claims.aal !== "aal2" ||
      typeof claims.sub !== "string" || !uuid.test(claims.sub) ||
      !uuid.test(claims.session_id || "") || !Number.isSafeInteger(claims.iat) ||
      !Number.isSafeInteger(claims.exp) || claims.iat > t || t - claims.iat > 300 ||
      claims.exp <= t || claims.exp <= claims.iat) return 401;
  try {
    const user = await verifyUser(token, cfg);
    if (!user || typeof user.id !== "string" || user.id.toLowerCase() !== claims.sub.toLowerCase()) return 401;
    if (user.id.toLowerCase() !== cfg.founder || user.is_anonymous !== false) return 403;
    // Mandatory authoritative revocation check; no permissive fallback.
    if (await checkSession(claims.session_id, user.id, token) !== true) return 403;
    return 200;
  } catch { return 503; }
}
export async function verifySupabaseUser(token, cfg, fetcher = fetch) {
  const response = await fetcher(cfg.origin + "/auth/v1/user", {
    headers: {apikey: cfg.key, authorization: "Bearer " + token, accept: "application/json"},
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000)
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw Error("AUTH_UNAVAILABLE");
  if (!response.body) throw Error("AUTH_RESPONSE_EMPTY");
  const reader=response.body.getReader(), chunks=[];let size=0;
  try { for (;;) { const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;if(size>32768){await reader.cancel();throw Error("AUTH_RESPONSE_LIMIT")}
      chunks.push(Buffer.from(value));
    } } finally {reader.releaseLock()}
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
