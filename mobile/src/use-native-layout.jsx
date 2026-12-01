import {useEffect,useState} from "react";
import {Capacitor} from "@capacitor/core";
import {keyboardBaseline} from "./visual-preferences.mjs";
import {viewportState} from "./native-layout.mjs";
function read(previous=null){
 const target=document.activeElement;
 const editable=!!target&&(target.matches?.("textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])")||target.isContentEditable);
 const width=window.innerWidth,height=window.innerHeight,baseline=keyboardBaseline(previous,{width,height,editable:!!editable});
 const state=viewportState({width,height:baseline?.height??height,visualHeight:Math.min(height,window.visualViewport?.height??height),editable:!!editable,visible:document.visibilityState==="visible"});
 return {...state,baseline,platform:Capacitor.getPlatform()};
}
export function useNativeLayout(){
 const [layout,setLayout]=useState(read);
 useEffect(()=>{
  let frame=0;
  const update=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>setLayout(previous=>read(previous.baseline)))};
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
