/**
 * VETO Charts V176 — per-sweep, native-market-only shared-source loader.
 *
 * Reuse one exact provider capture for separately HMAC-verified owner
 * decisions on the same coin. Cache NEVER persists past a single batch,
 * including failures: an unhealthy exchange gets at most one fetch per
 * coin per sweep. This has NO effect on per-owner evidence/authorization.
 */
export type V176NativeCoin="BTC"|"ETH";
export type V176SourceBatch<T>={
  get:(coin:V176NativeCoin)=>Promise<T>;
  requests:()=>number;
};
export function createV176SourceBatch<T>(
 load:(coin:V176NativeCoin)=>Promise<T>,
):V176SourceBatch<T>{
 const cache=new Map<V176NativeCoin,Promise<T>>();
 return {
  get(coin:V176NativeCoin):Promise<T>{
   if(coin!=="BTC"&&coin!=="ETH")
    return Promise.reject(new Error("V176_UNSUPPORTED_NATIVE_MARKET"));
   const existing=cache.get(coin);
   if(existing)return existing;
   // Install the promise synchronously before invoking the provider so
   // simultaneous owners cannot trigger duplicate requests.
   const pending=Promise.resolve().then(()=>load(coin));
   cache.set(coin,pending);
   return pending;
  },
  requests:()=>cache.size,
 };
}
