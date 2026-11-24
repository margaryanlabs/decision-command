/** Spot public data only: honour upstream cooldown across catalogue and depth reads. */
export function createBinancePublicGuard(){
  let until=0;
  return {
    remaining(now=Date.now()){return Math.max(0,until-now);},
    observe(status:number,retryAfter:string|null,now=Date.now()){
      if((status!==418&&status!==429)||!Number.isSafeInteger(now)||now<=0)return;
      const parsed=retryAfter!==null&&/^\d{1,6}$/.test(retryAfter)?Number(retryAfter):0;
      const seconds=parsed>0?parsed:status===418?900:60;
      until=Math.max(until,now+seconds*1000);
    },
  };
}
// Shared per JS runtime. Browser and server have separate network origins.
export const binanceSpotPublicGuard=createBinancePublicGuard();
