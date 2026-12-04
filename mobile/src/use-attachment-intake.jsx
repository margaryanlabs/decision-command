import {useEffect,useRef,useState} from "react";
import {inspectAttachment} from "./attachment-intake.mjs";
// No file bytes or handle are retained after header inspection. No upload.
export function useAttachmentIntake({enabled,active,authorized,busy,identity,history}){
 const [status,setStatus]=useState(null),version=useRef(0),blocked=useRef(false),latest=useRef(null);
 latest.current={enabled,active,authorized,busy,identity,history};
 const allowed=()=>{const c=latest.current;return c.enabled&&c.active&&c.authorized&&!c.busy&&c.history===null&&c.identity.isCurrentSession()&&document.visibilityState!=="hidden"};
 function clear(){version.current++;blocked.current=false;setStatus(null)}
 useEffect(()=>{if(!enabled||!active||!authorized||history!==null)clear()},[enabled,active,authorized,history]);
 useEffect(()=>{const hide=()=>{if(document.visibilityState==="hidden")clear()};document.addEventListener("visibilitychange",hide);return()=>{version.current++;blocked.current=false;document.removeEventListener("visibilitychange",hide)}},[]);
 async function select(file){
  if(!file||!allowed())return;
  const token=++version.current;blocked.current=true;setStatus({state:"checking"});
  const result=await inspectAttachment(file);
  if(version.current!==token)return;
  if(!allowed()){clear();return}
  // Block text-only submission even after a rejected file until explicitly cleared.
  setStatus(result);
 }
 return {status,select,clear,isBlocked:()=>blocked.current};
}
