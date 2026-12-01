/**
 * Small in-process protection for failing public PostgREST reads.
 * Failure-only backoff: no success caching, no stale source promotion, no
 * user/session data, and no effect on VETO's exchange/trading engine.
 *
 * Vercel isolates may run independently, so this is best-effort load shedding,
 * NOT a global rate limit or an alternative availability verification.
 */
export function createVetoPublicReadBackpressure(
  cooldownMs = 12_000,
  now: () => number = Date.now,
) {
  if(!Number.isFinite(cooldownMs)||cooldownMs<0||cooldownMs>60_000)
    throw new Error("INVALID_READ_MODEL_BACKOFF");
  let retryAfterMs=0;
  return {
    async run<T>(operation:()=>Promise<T>):Promise<T> {
      if(now()<retryAfterMs)throw new Error("PUBLIC_READ_MODEL_BACKOFF");
      try {
        const value=await operation();
        retryAfterMs=0;
        return value;
      }catch(error) {
        retryAfterMs=Math.max(retryAfterMs,now()+cooldownMs);
        throw error;
      }
    },
  };
}
