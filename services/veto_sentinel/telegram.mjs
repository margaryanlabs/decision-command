/**
 * Telegram operator opt-in only; no chat IDs or bot credentials in GitHub.
 * Message is strictly sourced from one persisted exchange observation.
 */
const TOKEN=/^[0-9]{5,16}:[A-Za-z0-9_-]{30,}$/;
const CHAT=/^-?[0-9]{5,20}$/;
export function notificationEligible(event){
  if(!event||!["BTC","ETH","SOL"].includes(event.symbol)||!["B","A"].includes(event.side))
    return false;
  const value=Number(event.quote_notional);
  return Number.isFinite(value)&&(
    event.kind==="LARGE_PRINT"&&value>=2_000_000||
    event.kind==="SUSTAINED_BOOK_IMBALANCE"&&value>=10_000_000
  );
}
export function createTelegramNotifier({token,chatId,fetchImpl=globalThis.fetch,now=()=>Date.now()}={}){
  if(!TOKEN.test(token||"")||!CHAT.test(chatId||""))return null;
  const endpoint="https://api.telegram.org/bot"+token+"/sendMessage";
  const lastSent=new Map();
  async function send(event){
    if(!notificationEligible(event))return {state:"SKIPPED"};
    const previous=lastSent.get(event.symbol)??-Infinity;
    if(now()-previous<300_000)return {state:"SUPPRESSED"};
    if(!/^[0-9a-f]{64}$/.test(event.event_id))throw Error("SENTINEL_TELEGRAM_INVALID_EVENT");
    const money=new Intl.NumberFormat("ru-RU",{maximumFractionDigits:0}).format(Number(event.quote_notional));
    const label=event.kind==="LARGE_PRINT"?
      "Крупная исполненная "+(event.side==="B"?"покупка":"продажа"):
      "Устойчивый перекос "+(event.side==="B"?"bid":"ask")+"-заявок";
    const msg="VETO SENTINEL · НАБЛЮДЕНИЕ\n"+
      event.symbol+" / Hyperliquid\n"+
      label+" · около "+money+" USD\n"+
      "Время источника: "+String(event.source_time).slice(0,19)+" UTC\n"+
      "Это не торговый сигнал и не рекомендация сделки.";
    const response=await fetchImpl(endpoint,{
      method:"POST",signal:AbortSignal.timeout(6_000),
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({chat_id:chatId,text:msg,disable_notification:false,
        disable_web_page_preview:true}),
    });
    if(!response.ok)throw Error("SENTINEL_TELEGRAM_HTTP_"+response.status);
    const body=await response.text();
    if(body.length>5_000)throw Error("SENTINEL_TELEGRAM_OVERSIZED");
    let packet;try{packet=JSON.parse(body)}catch{throw Error("SENTINEL_TELEGRAM_NON_JSON")}
    if(packet?.ok!==true)throw Error("SENTINEL_TELEGRAM_REJECTED");
    lastSent.set(event.symbol,now());
    return {state:"SENT"};
  }
  return {send};
}
