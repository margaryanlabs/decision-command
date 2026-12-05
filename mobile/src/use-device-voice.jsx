import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {appendDictation,createDeviceVoice} from "./device-voice.mjs";
export function useDeviceVoice({enabled,active,authorized,busy,locale,identity,question,onDraft,scopeKey}){
 const [status,setStatus]=useState({state:"idle",id:null});
 const current=useRef(null),controller=useRef(null);
 current.current={enabled,active,authorized,busy,locale,identity,question,onDraft,scopeKey};
 const allowed=()=>{const c=current.current;return c.enabled&&c.active&&c.authorized&&!c.busy&&c.identity.isCurrentSession()&&document.visibilityState!=="hidden"};
 useEffect(()=>{
  const engine=createDeviceVoice(window,setStatus,text=>{
   if(!allowed())return false;
   const c=current.current,next=appendDictation(c.question,text);
   if(next===null)return false;
   c.onDraft(next);return true;
  });
  controller.current=engine;
  const hidden=()=>{if(document.visibilityState==="hidden")engine.stop()};
  document.addEventListener("visibilitychange",hidden);
  return()=>{document.removeEventListener("visibilitychange",hidden);engine.stop(false);controller.current=null};
 },[]);
 useLayoutEffect(()=>{controller.current?.stop()},[enabled,active,authorized,busy,locale,scopeKey]);
 const guard=()=>{const key=current.current.scopeKey;return ()=>allowed()&&current.current.scopeKey===key};
 return {status,stop:()=>controller.current?.stop(),listen:()=>{if(allowed())controller.current?.listen(locale,guard())},speak:(id,text,lang)=>{if(allowed())controller.current?.speak(id,text,lang,guard())}};
}
