import {vetoChartsSupabase} from "@/lib/veto-charts-identity";

export type Lang="en"|"ru";
export type Native={initData:string;colorScheme?:string;version:string;
  initDataUnsafe?:{start_param?:string;user?:{language_code?:string;first_name?:string}};
  HapticFeedback?:{selectionChanged():void};
  safeAreaInset?:{top:number;right:number;bottom:number;left:number};
  contentSafeAreaInset?:{top:number;right:number;bottom:number;left:number};
  ready():void;expand():void;close():void;requestFullscreen?():void;isVersionAtLeast(v:string):boolean;
  setHeaderColor?(value:string):void;setBackgroundColor?(value:string):void;
  onEvent?(event:string,callback:()=>void):void;offEvent?(event:string,callback:()=>void):void;
  openInvoice?(url:string,callback:(status:string)=>void):void;
  openLink?(url:string):void;
  MainButton?:{setText(t:string):void;onClick(f:()=>void):void;offClick(f:()=>void):void;show():void;hide():void};
  BackButton?:{onClick(f:()=>void):void;offClick(f:()=>void):void;show():void;hide():void};
};
export const getNative=()=> (window as Window & {Telegram?:{WebApp?:Native}}).Telegram?.WebApp;
export const launch="https://t.me/vetointelligence_bot?start=miniapp";
export const api=async <T,>(action:string,data:object={},web=false):Promise<T>=>{
  const jwt=web?(await vetoChartsSupabase()?.auth.getSession())?.data.session?.access_token:null;
  if(web&&!jwt)throw new Error("VETO_LOGIN_REQUIRED");
  const resp=await fetch("/api/veto-telegram",{method:"POST",headers:{"Content-Type":"application/json",
    ...(jwt?{Authorization:"Bearer "+jwt}:{})},body:JSON.stringify({action,...data}),cache:"no-store"});
  const result=await resp.json();
  if(!resp.ok)throw new Error(typeof result.code==="string"?result.code:"TEMPORARILY_UNAVAILABLE");
  return result as T;
};
export const words=(lang:Lang,en:string,ru:string)=>lang==="ru"?ru:en;
export const errorCopy=(lang:Lang,error:unknown)=>{
  const code=error instanceof Error?error.message:"TEMPORARILY_UNAVAILABLE";
  if(code==="REOPEN_TELEGRAM")return words(lang,"Reopen VETO from its Telegram bot.","Откройте VETO заново через бота Telegram.");
  if(code==="VETO_LOGIN_REQUIRED")return words(lang,"Sign in to your VETO account.","Войдите в аккаунт VETO.");
  if(code==="EDITOR_ACCESS_REQUIRED")return words(lang,"VETO editor access is required.","Требуется доступ редактора VETO.");
  if(code==="LINK_AWAITING_APPROVAL"||code==="LINK_UNAVAILABLE")return words(lang,"Check the approval or get a fresh link code.","Проверьте подтверждение или получите новый код.");
  if(code==="RATE_LIMIT")return words(lang,"Please wait before trying again.","Подождите немного и повторите попытку.");
  return words(lang,"This action is temporarily unavailable.","Действие временно недоступно.");
};
