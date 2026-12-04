import React,{useEffect,useState} from "react";
import {Capacitor} from "@capacitor/core";
import {shareCapability,sharePublicProduct} from "./native-experience.mjs";
export function PwaControls({ru}){
 const [registration,setRegistration]=useState(null),[waiting,setWaiting]=useState(null),[prompt,setPrompt]=useState(null),[installed,setInstalled]=useState(()=>window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true),[open,setOpen]=useState(false),[workerError,setWorkerError]=useState(false),[applying,setApplying]=useState(false),[updateNotice,setUpdateNotice]=useState(null);
 const [shareState,setShareState]=useState(null);
 const web=!Capacitor.isNativePlatform();
 useEffect(()=>{
  if(!web)return;
  let stopped=false,reg=null,installing=null,updating=false;
  const found=()=>{installing=reg?.installing;installing?.addEventListener("statechange",changed);changed()};
  const changed=()=>{if(!stopped)setWaiting(reg?.waiting&&navigator.serviceWorker.controller?reg.waiting:null)};
  const controller=()=>{if(updating)location.reload();else changed()};
  const message=e=>{if(e.data?.type==='VETO_UPDATE_BLOCKED'&&e.source===reg?.waiting&&updating){updating=false;setApplying(false);setUpdateNotice(e.data.reason==='OTHER_WINDOWS'?'other-windows':'unavailable')}};
  const before=e=>{e.preventDefault();setPrompt(e)};
  const done=()=>{setInstalled(true);setPrompt(null)};
  window.addEventListener("beforeinstallprompt",before);window.addEventListener("appinstalled",done);
  if("serviceWorker" in navigator&&window.isSecureContext&&import.meta.env.PROD){
   navigator.serviceWorker.addEventListener("controllerchange",controller);
   navigator.serviceWorker.addEventListener("message",message);
   navigator.serviceWorker.register(new URL("./sw.js",document.baseURI),{updateViaCache:"none"}).then(r=>{if(stopped)return;reg=r;setRegistration(r);changed();r.addEventListener("updatefound",found);found()}).catch(()=>{if(!stopped)setWorkerError(true)});
  }
  const apply=()=>{updating=true;setApplying(true);setUpdateNotice(null)};
  const failed=()=>{updating=false;setApplying(false);setUpdateNotice("unavailable")};
  const check=()=>{if(document.visibilityState==="visible"&&navigator.onLine)reg?.update().catch(()=>{})};
  window.addEventListener("online",check);document.addEventListener("visibilitychange",check);
  window.addEventListener("veto-pwa-update",apply);window.addEventListener("veto-pwa-update-failed",failed);
  return()=>{stopped=true;window.removeEventListener("online",check);document.removeEventListener("visibilitychange",check);window.removeEventListener("beforeinstallprompt",before);window.removeEventListener("appinstalled",done);window.removeEventListener("veto-pwa-update",apply);window.removeEventListener("veto-pwa-update-failed",failed);navigator.serviceWorker?.removeEventListener("controllerchange",controller);navigator.serviceWorker?.removeEventListener("message",message);reg?.removeEventListener("updatefound",found);installing?.removeEventListener("statechange",changed)};
 },[web]);
 const t=(en,rus)=>ru?rus:en;
 const canShare=shareCapability(navigator,document.visibilityState==="visible");
 async function share(){setShareState(null);const result=await sharePublicProduct(navigator,document.visibilityState==="visible");setShareState(result)}
 if(!web)return canShare?<section className="pwa-tools"><button type="button" className="eye-watch" onClick={share}>{t("Share VETO","Поделиться VETO")}</button>{shareState==="unavailable"&&<small role="status">{t("Sharing unavailable","Поделиться не удалось")}</small>}</section>:null;
 async function install(){if(!prompt){setOpen(true);return}try{await prompt.prompt();await prompt.userChoice}catch{setOpen(true)}finally{setPrompt(null)}}
 function update(){if(applying||!waiting||waiting!==registration?.waiting||!window.confirm(t("Reload now? Close other VETO windows first. Unsaved drafts and session will be lost.","Перезагрузить? Сначала закройте другие окна VETO. Несохранённые черновики и сессия будут потеряны.")))return;window.dispatchEvent(new Event("veto-pwa-update"));try{waiting.postMessage({type:"VETO_APPLY_UPDATE"})}catch{window.dispatchEvent(new Event("veto-pwa-update-failed"))}}
 return <section className="pwa-tools" aria-label={t("Application installation","Установка приложения")}>{canShare&&<button type="button" className="eye-watch" onClick={share}>{t("Share VETO","Поделиться VETO")}</button>}{shareState==="unavailable"&&<small role="status">{t("Sharing unavailable","Поделиться не удалось")}</small>}{!installed&&<button className="eye-watch" onClick={install}>{t("Install VETO","Установить VETO")}</button>}{waiting?<button className="primary" disabled={applying} onClick={update}>{applying?t("Applying update…","Применение обновления…"):t("Update available","Доступно обновление")}</button>:registration&&<button className="eye-watch" onClick={()=>registration.update().catch(()=>setWorkerError(true))}>{t("Check updates","Проверить обновления")}</button>}{updateNotice&&<small role="status">{updateNotice==="other-windows"?t("Close other VETO windows before updating. Your current session is unchanged.","Закройте другие окна VETO перед обновлением. Текущая сессия не изменена."):t("Update could not start. Check again.","Обновление не запущено. Проверьте повторно.")}</small>}{workerError&&<small role="status">{t("Offline shell unavailable.","Офлайн-оболочка недоступна.")}</small>}{open&&<div className="pwa-instructions"><strong>iPhone · Safari</strong><p>{t("Share → Add to Home Screen → Add.","Поделиться → На экран «Домой» → Добавить.")}</p><strong>Android · Chrome</strong><p>{t("Menu ⋮ → Install app / Add to Home screen.","Меню ⋮ → Установить приложение / Добавить на главный экран.")}</p><button className="eye-watch" onClick={()=>setOpen(false)}>{t("Close","Закрыть")}</button></div>}</section>
}
