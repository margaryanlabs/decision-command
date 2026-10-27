import { useEffect,useState } from "react";

/**
 * Lightweight foreground-only clock for public observations.
 * Expiring a packet is a UI operation, not a request or a claim that the
 * original VETO worker or the exchange is operating.
 */
export function usePublicEvidenceClock(active=true,periodMs=5_000):number {
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{
  if(!active)return;
  const tick=()=>setNow(Date.now());
  tick();
  const interval=window.setInterval(()=>{
   if(document.visibilityState==="visible")tick();
  },periodMs);
  document.addEventListener("visibilitychange",tick);
  window.addEventListener("focus",tick);
  return ()=>{
   window.clearInterval(interval);
   document.removeEventListener("visibilitychange",tick);
   window.removeEventListener("focus",tick);
  };
 },[active,periodMs]);
 return now;
}
