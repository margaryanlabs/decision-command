import {useEffect,useState} from "react";
import {Capacitor} from "@capacitor/core";
import {createForegroundProbe} from "./foreground-probe.mjs";
export function useNetworkStatus(){
 const [status,setStatus]=useState(()=>navigator.onLine?"checking":"offline");
 useEffect(()=>{
  const web=!Capacitor.isNativePlatform()&&import.meta.env.PROD;
  const control=createForegroundProbe({
   read:()=>({visible:document.visibilityState==="visible",online:navigator.onLine,web}),
   publish:setStatus,schedule:setTimeout,cancel:clearTimeout,
   async probe(parent){
    const request=new AbortController();
    const abort=()=>request.abort();
    parent.addEventListener("abort",abort,{once:true});
    if(parent.aborted)abort();
    const timeout=setTimeout(abort,4500);
    try{
     const response=await fetch(new URL("./version.json",document.baseURI),{cache:"no-store",credentials:"omit",redirect:"error",signal:request.signal});
     const data=response.ok?await response.json():null;
     return !request.signal.aborted&&data&&typeof data.version==="string"&&/^[a-f0-9]{24}$/.test(data.version)?"reachable":"unreachable";
    }catch{return "unreachable"}
    finally{clearTimeout(timeout);parent.removeEventListener("abort",abort)}
   }
  });
  const sync=()=>control.sync();
  window.addEventListener("online",sync);window.addEventListener("offline",sync);document.addEventListener("visibilitychange",sync);window.addEventListener("focus",sync);
  sync();
  return()=>{control.stop();window.removeEventListener("online",sync);window.removeEventListener("offline",sync);document.removeEventListener("visibilitychange",sync);window.removeEventListener("focus",sync)};
 },[]);
 return status;
}
