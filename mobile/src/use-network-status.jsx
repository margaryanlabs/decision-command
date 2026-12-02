import {useEffect,useState} from "react";
import {Capacitor} from "@capacitor/core";
export function useNetworkStatus(){
 const [status,setStatus]=useState(()=>navigator.onLine?"checking":"offline");
 useEffect(()=>{
  let stopped=false,seq=0,controller;
  const web=!Capacitor.isNativePlatform()&&import.meta.env.PROD;
  async function check(){
   const id=++seq;controller?.abort();
   if(!navigator.onLine){setStatus("offline");return}
   if(!web){setStatus("device-online");return}
   const requestController=new AbortController();controller=requestController;const signal=requestController.signal;
   const timer=setTimeout(()=>requestController.abort(),4500);
   try{
    const url=new URL("./version.json",document.baseURI);
    const response=await fetch(url,{cache:"no-store",credentials:"omit",redirect:"error",signal});
    const data=response.ok?await response.json():null;
    if(!stopped&&id===seq)setStatus(!signal.aborted&&data&&typeof data.version==="string"&&/^[a-f0-9]{24}$/.test(data.version)?"reachable":"unreachable");
   }catch{if(!stopped&&id===seq)setStatus(navigator.onLine?"unreachable":"offline")}
   finally{clearTimeout(timer)}
  }
  const visible=()=>{if(document.visibilityState==="visible")check();else{seq++;controller?.abort()}};
  window.addEventListener("online",visible);window.addEventListener("offline",visible);document.addEventListener("visibilitychange",visible);window.addEventListener("focus",visible);
  const interval=setInterval(()=>{if(document.visibilityState==="visible")check()},15000);visible();
  return()=>{stopped=true;seq++;controller?.abort();clearInterval(interval);window.removeEventListener("online",visible);window.removeEventListener("offline",visible);document.removeEventListener("visibilitychange",visible);window.removeEventListener("focus",visible)};
 },[]);
 return status;
}
