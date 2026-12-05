import React,{useEffect,useRef,useState} from "react";
import {Layers} from "lucide-react";
import {currentWalletSnapshot,walletResponseView,walletAdmission} from "./mobile-wallet.mjs";
import {walletUsagePresentation} from "./premium-experience.mjs";
export function MobileWallet({identity,ru,active,busy=false}){
 const t=(en,r)=>ru?r:en;
 const enabled=import.meta.env.VITE_MOBILE_UHI_WALLET_READ_ENABLED==="true";
 const admitted=walletAdmission(enabled,identity,active);
 const [snapshot,setSnapshot]=useState(null),[loadingEpoch,setLoadingEpoch]=useState(null);
 const epoch=identity.sessionEpoch,loading=admitted&&loadingEpoch===epoch;
 const request=useRef(null);
 useEffect(()=>{setSnapshot(null);setLoadingEpoch(null);return()=>{request.current?.abort();request.current=null;}},[admitted,epoch]);
 async function refresh(){
  if(!admitted||busy||identity.busy||request.current||!identity.isCurrentSession())return;
  const controller=new AbortController();request.current=controller;setSnapshot(null);setLoadingEpoch(epoch);
  try{const response=await identity.aiRequest("uhi_wallet",{},controller.signal);if(request.current!==controller||controller.signal.aborted||!identity.isCurrentSession())return;setSnapshot({epoch,view:walletResponseView(response)});}
  catch{if(request.current===controller&&!controller.signal.aborted&&identity.isCurrentSession())setSnapshot({epoch,view:{state:"unavailable"}});}
  finally{if(request.current===controller){request.current=null;setLoadingEpoch(null);}}
 }
 const current=currentWalletSnapshot(snapshot,epoch,admitted),usage=walletUsagePresentation(current);
 const label=!enabled?t("Accounting not connected","Учёт не подключён"):!admitted?t("Verified AI account required","Требуется подтверждённый AI-аккаунт"):loading?t("Checking server wallet","Проверка серверного кошелька"):current?.state==="ready"?t("Available · server snapshot","Доступно · снимок сервера"):current?.state==="not-initialized"?t("Wallet not initialized","Кошелёк не инициализирован"):current?.state==="closed"?t("Wallet not open yet","Кошелёк пока закрыт"):current?.state==="busy"?t("Another request is active · retry","Выполняется другой запрос · повторите"):current?.state==="unavailable"?t("Wallet unavailable","Кошелёк недоступен"):t("Read server balance","Получить баланс с сервера");
 return <div className="wallet-readout"><div className="membership-credits"><Layers size={20}/><div><strong>Intelligence Credits</strong><small role="status">{label}</small>{usage.held!==null&&<small>{t("Held","Зарезервировано")}: {usage.held.toLocaleString(ru?"ru":"en")}</small>}{usage.available!==null&&<small>{t("Monthly usage and reset not reported by server","Расход за месяц и сброс не предоставлены сервером")}</small>}</div><strong>{usage.available!==null?usage.available.toLocaleString(ru?"ru":"en"):"—"}</strong></div>{admitted&&<button type="button" className="eye-watch wallet-refresh" disabled={loading||busy||identity.busy} onClick={refresh}>{t("Refresh balance","Обновить баланс")}</button>}</div>;
}
