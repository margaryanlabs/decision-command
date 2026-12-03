import React,{useEffect,useRef,useState} from "react";
import {Layers} from "lucide-react";
import {decodeWalletView,walletAdmission} from "./mobile-wallet.mjs";
export function MobileWallet({identity,ru,active}){
 const t=(en,r)=>ru?r:en;
 const enabled=import.meta.env.VITE_MOBILE_UHI_WALLET_READ_ENABLED==="true";
 const admitted=walletAdmission(enabled,identity,active);
 const [view,setView]=useState(null),[loading,setLoading]=useState(false);
 const request=useRef(null);
 useEffect(()=>{if(!admitted){setView(null);setLoading(false);}return()=>{request.current?.abort();request.current=null;}},[admitted,identity.sessionEpoch]);
 async function refresh(){
  if(!admitted||request.current||!identity.isCurrentSession())return;
  const controller=new AbortController();request.current=controller;setView(null);setLoading(true);
  try{const response=await identity.aiRequest("uhi_wallet",{},controller.signal);if(request.current!==controller||controller.signal.aborted||!identity.isCurrentSession())return;setView(response.state==="received"?decodeWalletView(response.data)??{state:"unavailable"}:{state:response.state==="wallet-closed"?"closed":"unavailable"});}
  catch{if(request.current===controller&&!controller.signal.aborted&&identity.isCurrentSession())setView({state:"unavailable"});}
  finally{if(request.current===controller){request.current=null;setLoading(false);}}
 }
 const current=admitted?view:null;
 const label=!enabled?t("Accounting not connected","Учёт не подключён"):!admitted?t("Verified AI account required","Требуется подтверждённый AI-аккаунт"):loading?t("Checking server wallet","Проверка серверного кошелька"):current?.state==="ready"?t("Available · server snapshot","Доступно · снимок сервера"):current?.state==="not-initialized"?t("Wallet not initialized","Кошелёк не инициализирован"):current?.state==="closed"?t("Wallet not open yet","Кошелёк пока закрыт"):current?.state==="unavailable"?t("Wallet unavailable","Кошелёк недоступен"):t("Read server balance","Получить баланс с сервера");
 return <div className="wallet-readout"><div className="membership-credits"><Layers size={20}/><div><strong>Intelligence Credits</strong><small role="status">{label}</small>{current?.state==="ready"&&<small>{t("Held","Зарезервировано")}: {current.held.toLocaleString(ru?"ru":"en")}</small>}</div><strong>{current?.state==="ready"?current.available.toLocaleString(ru?"ru":"en"):"—"}</strong></div>{admitted&&<button type="button" className="eye-watch wallet-refresh" disabled={loading} onClick={refresh}>{t("Refresh balance","Обновить баланс")}</button>}</div>;
}
