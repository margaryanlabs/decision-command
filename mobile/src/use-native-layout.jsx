import {useEffect,useState} from "react";
import {Capacitor} from "@capacitor/core";
import {keyboardBaseline} from "./visual-preferences.mjs";
import {viewportState,isEditableTarget} from "./native-layout.mjs";
function read(previous=null){
 const target=document.activeElement;
 const editable=isEditableTarget(target);
 const width=window.innerWidth,height=window.innerHeight,baseline=keyboardBaseline(previous,{width,height,editable:!!editable});
 const state=viewportState({width,height:baseline?.height??height,visualHeight:Math.min(height,window.visualViewport?.height??height),visualScale:window.visualViewport?.scale??1,editable:!!editable,visible:document.visibilityState==="visible"});
 return {...state,baseline,platform:Capacitor.getPlatform()};
}
export function useNativeLayout(){
 const [layout,setLayout]=useState(read);
 useEffect(()=>{
  let frame=null;
  const update=()=>{if(frame!==null)return;frame=requestAnimationFrame(()=>{frame=null;setLayout(previous=>{const next=read(previous.baseline);return next.width===previous.width&&next.height===previous.height&&next.visualHeight===previous.visualHeight&&next.keyboard===previous.keyboard&&next.dual===previous.dual&&next.visible===previous.visible&&next.platform===previous.platform&&next.baseline?.width===previous.baseline?.width&&next.baseline?.height===previous.baseline?.height?previous:next})})};
  const vv=window.visualViewport;
  window.addEventListener("resize",update);
  window.addEventListener("orientationchange",update);
  vv?.addEventListener("resize",update);
  document.addEventListener("focusin",update);
  document.addEventListener("focusout",update);
  document.addEventListener("visibilitychange",update);
  update();
  return()=>{if(frame!==null)cancelAnimationFrame(frame);window.removeEventListener("resize",update);window.removeEventListener("orientationchange",update);vv?.removeEventListener("resize",update);document.removeEventListener("focusin",update);document.removeEventListener("focusout",update);document.removeEventListener("visibilitychange",update)};
 },[]);
 return layout;
}
