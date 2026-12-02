import {useEffect,useState} from "react";

/** Local presentation clock only: no source fetch, no background monitoring.
 * Keep the existing source freshness gates live even when inputs stop changing. */
export function useEyeEvidenceClock(){
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{
    const tick=()=>{if(document.visibilityState==="visible")setNow(Date.now());};
    const timer=window.setInterval(tick,15000);
    document.addEventListener("visibilitychange",tick);
    tick();
    return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",tick);};
  },[]);
  return now;
}
