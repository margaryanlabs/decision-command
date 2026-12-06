import {useEffect,useRef,useState} from "react";
import {inspectAttachment} from "./attachment-intake.mjs";
// No file bytes or handle are retained after inspection. CSV observations are local only.
export function useAttachmentIntake({enabled,active,authorized,busy,identity,history}){
 const [status,setStatus]=useState(null),version=useRef(0),blocked=useRef(false),latest=useRef(null),inspection=useRef(null);
 latest.current={enabled,active,authorized,busy,identity,history};
 const allowed=()=>{const c=latest.current;return c.enabled&&c.active&&c.authorized&&!c.busy&&c.history===null&&c.identity.isCurrentSession()&&document.visibilityState!=="hidden"};
 function clear(){version.current++;inspection.current?.abort();inspection.current=null;blocked.current=false;setStatus(null)}
 useEffect(()=>{clear()},[enabled,active,authorized,history,identity.sessionEpoch]);
 useEffect(()=>{const hide=()=>{if(document.visibilityState==="hidden")clear()};document.addEventListener("visibilitychange",hide);window.addEventListener("pagehide",clear);return()=>{version.current++;inspection.current?.abort();inspection.current=null;blocked.current=false;document.removeEventListener("visibilitychange",hide);window.removeEventListener("pagehide",clear)}},[]);
 async function select(file){
  if(!file||!allowed())return;
  inspection.current?.abort();const controller=new AbortController();inspection.current=controller;
  const token=++version.current,epoch=latest.current.identity.sessionEpoch;blocked.current=true;setStatus({state:"checking"});
  const result=await inspectAttachment(file,controller.signal);
  if(version.current!==token||controller.signal.aborted||epoch!==latest.current.identity.sessionEpoch)return;
  inspection.current=null;
  if(!allowed()){clear();return}
  // Block text-only submission even after a rejected file until explicitly cleared.
  setStatus(result);
 }
 return {status,select,clear,isBlocked:()=>blocked.current};
}
