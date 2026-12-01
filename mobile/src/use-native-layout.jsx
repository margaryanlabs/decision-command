import {useEffect,useState} from "react";
import {Capacitor} from "@capacitor/core";
import {viewportState} from "./native-layout.mjs";
function read(){
 const target=document.activeElement;
 const editable=!!target&&(target.matches?.("textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])")||target.isContentEditable);
 return {...viewportState({width:window.innerWidth,height:window.innerHeight,visualHeight:window.visualViewport?.height,editable,visible:document.visibilityState==="visible"}),platform:Capacitor.getPlatform()};
}
export function useNativeLayout(){
 const [layout,setLayout]=useState(read);
 useEffect(()=>{
  let frame=0;
  const update=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>setLayout(read()))};
  const vv=window.visualViewport;
  window.addEventListener("resize",update);
  window.addEventListener("orientationchange",update);
  vv?.addEventListener("resize",update);
  document.addEventListener("focusin",update);
  document.addEventListener("focusout",update);
  document.addEventListener("visibilitychange",update);
  update();
  return()=>{cancelAnimationFrame(frame);window.removeEventListener("resize",update);window.removeEventListener("orientationchange",update);vv?.removeEventListener("resize",update);document.removeEventListener("focusin",update);document.removeEventListener("focusout",update);document.removeEventListener("visibilitychange",update)};
 },[]);
 return layout;
}
