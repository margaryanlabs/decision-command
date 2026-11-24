/** Navigation context only. Never market evidence, personal positions or automatic model calls. */
export type CouncilOrigin="invest"|"portfolio"|"scalp"|"eye";
export type CouncilPreset={origin?:CouncilOrigin;ticker?:string;equity?:string;crypto?:string;geopolitics?:boolean;eyeLens?:string};
const EQUITIES=new Set(["AAPL","MSFT","NVDA","AMZN","META","GOOGL","AMD","TSLA","PLTR","NFLX","COST","TSM","JPM","BAC","V","MA","KO","XOM","UNH","SPY","QQQ","DIA","IWM","TLT"]);
const LENSES=new Set(["MACRO","EQUITIES","RATES","FX","COMMODITIES","GEOPOLITICS","DIGITAL_ASSETS"]);
export function parseCouncilPreset(search:Record<string,unknown>):CouncilPreset {
  const origin=search["from"],symbol=search["researchSymbol"],lens=search["lens"];
  if(origin==="invest"&&typeof symbol==="string"&&/^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(symbol)){
    return {origin,ticker:symbol,...(EQUITIES.has(symbol)?{equity:symbol}:{})};
  }
  if(origin==="scalp"&&typeof symbol==="string"&&/^[A-Z0-9]{2,20}$/.test(symbol))return {origin,crypto:symbol};
  if(origin==="portfolio")return {origin};
  if(origin==="eye"&&typeof lens==="string"&&LENSES.has(lens))return {origin,eyeLens:lens,geopolitics:lens==="GEOPOLITICS"};
  return {};
}
export function councilWorkspaceHref(origin:CouncilOrigin,context?:string):string|null {
  const raw={from:origin,...(origin==="eye"?{lens:context}:origin==="invest"||origin==="scalp"?{researchSymbol:context}:{})};
  if(!parseCouncilPreset(raw).origin)return null;
  const params=new URLSearchParams({from:origin});
  if(context&&origin==="eye")params.set("lens",context);
  if(context&&(origin==="invest"||origin==="scalp"))params.set("researchSymbol",context);
  return "/veto-ai?"+params.toString();
}
