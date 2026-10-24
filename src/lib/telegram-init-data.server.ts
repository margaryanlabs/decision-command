import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verify Telegram WebApp initData against this bot's server-only secret.
 * Returns an identity claim only, NOT a Supabase session or PRO entitlement.
 */
export function verifyTelegramInitData(
  initData: unknown, botToken: string | undefined, nowMs = Date.now(),
): { id: number; authDate: number } | null {
  if (typeof initData !== "string" || initData.length === 0 || initData.length > 8_192 ||
      typeof botToken !== "string" || botToken.length < 15 ||
      !Number.isFinite(nowMs)) return null;
  const pairs = new URLSearchParams(initData);
  const seen = new Set<string>();
  const data: string[] = [];
  let providedHash: string | null = null;
  let authDate: string | null = null;
  let rawUser: string | null = null;
  for (const [key, value] of pairs.entries()) {
    if (!/^[a-z_]{2,45}$/.test(key) || seen.has(key) || value.length > 4096) return null;
    seen.add(key);
    if (key === "hash") { providedHash = value; continue; }
    if (key === "signature") continue;
    if (key === "auth_date") authDate = value;
    if (key === "user") rawUser = value;
    data.push(key + "=" + value);
  }
  if (!providedHash || !/^[a-f0-9]{64}$/i.test(providedHash) ||
      !authDate || !/^\d{10,11}$/.test(authDate) || !rawUser) return null;
  const authSeconds = Number(authDate);
  // Reject replay older than five minutes and clock skew more than 30 seconds.
  if (nowMs / 1000 - authSeconds > 300 || authSeconds - nowMs / 1000 > 30) return null;
  data.sort();
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const calculated = createHmac("sha256", secret).update(data.join("\n")).digest();
  const supplied = Buffer.from(providedHash, "hex");
  if (supplied.length !== calculated.length || !timingSafeEqual(calculated, supplied)) return null;
  try {
    const user: unknown = JSON.parse(rawUser);
    if (!user || typeof user !== "object" || Array.isArray(user) || !("id" in user)) return null;
    const id = user.id;
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) return null;
    return { id, authDate: authSeconds };
  } catch { return null; }
}
