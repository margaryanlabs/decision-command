/**
 * VETO / EVIDENCE TRADE REPLAY
 *
 * A read-only reenactment of existing owner-authenticated server PAPER fills
 * alongside independent public Hyperliquid exchange candle history.
 * No modeled fills are invented, and no later candle is exposed at an earlier
 * replay frame. Missing historic marks remain UNKNOWN, never interpolated.
 */
import type {Candle} from "@/data/market/market-intelligence";

export type ReplayFill={
 id:string;created_at:string;side:string;modeled_price:number;qty:number;
 notional_usd:number;fee_usd:number;realized_pnl_delta:number;reason:string;
};
export type ReplayMark={
 slot:string;price:number;equity_usd:number;decision:string;reason:string;
};
export type ReplayTrade={id:string;entry:ReplayFill;exit:ReplayFill|null;status:"CLOSED"|"OPEN";start:number;end:number|null};
export type ReplayInterval="1m"|"5m"|"15m"|"1h"|"4h"|"1d";
export const REPLAY_INTERVALS:{name:ReplayInterval;span:number}[]=[
 {name:"1m",span:60_000},{name:"5m",span:300_000},{name:"15m",span:900_000},
 {name:"1h",span:3_600_000},{name:"4h",span:14_400_000},{name:"1d",span:86_400_000},
];
export type ReplayWindow={interval:ReplayInterval;span:number;start:number;end:number};
const safeAt=(s:string)=>typeof s==="string"?Date.parse(s):Number.NaN;
const valid=(x:ReplayFill,now:number)=>
 typeof x.id==="string"&&x.id.length>0&&["BUY","CLOSE","SELL_SHORT","BUY_TO_COVER"].includes(x.side)&&
 Number.isFinite(safeAt(x.created_at))&&safeAt(x.created_at)>0&&safeAt(x.created_at)<=now+5000&&
 Number.isFinite(x.modeled_price)&&x.modeled_price>0&&Number.isFinite(x.qty)&&x.qty>0&&
 Number.isFinite(x.fee_usd)&&x.fee_usd>=0&&Number.isFinite(x.notional_usd)&&x.notional_usd>0;

/** Orphan CLOSE and ambiguous overlapping BUY are deliberately not replayable. */
export function buildReplayTrades(fills:readonly ReplayFill[],now:number,maxTrades=30):ReplayTrade[]{
 if(!Number.isFinite(now))return [];
 const seen=new Set<string>();
 const sorted=fills.filter(f=>valid(f,now)).sort((a,b)=>
   safeAt(a.created_at)-safeAt(b.created_at)||a.id.localeCompare(b.id));
 const out:ReplayTrade[]=[];
 let open:ReplayFill|null=null;
 let ambiguous=false;
 for(const fill of sorted){
   if(seen.has(fill.id))continue;
   seen.add(fill.id);
   if(fill.side==="BUY"||fill.side==="SELL_SHORT"){
     if(open!==null){ambiguous=true;continue;}
     open=fill;ambiguous=false;
   }else if(open!==null){
     if(!ambiguous&&safeAt(fill.created_at)>safeAt(open.created_at)&&
       ((open.side==="BUY"&&fill.side==="CLOSE")||
        (open.side==="SELL_SHORT"&&fill.side==="BUY_TO_COVER"))){
       out.push({id:open.id+"-"+fill.id,entry:open,exit:fill,status:"CLOSED",
         start:safeAt(open.created_at),end:safeAt(fill.created_at)});
     }
     open=null;ambiguous=false;
   }
 }
 if(open&&!ambiguous)out.push({id:open.id+"-OPEN",entry:open,exit:null,status:"OPEN",start:safeAt(open.created_at),end:null});
 return out.sort((a,b)=>b.start-a.start).slice(0,Math.max(1,Math.min(100,Math.floor(maxTrades)||30)));
}

/** Caps upstream public candle request at 240 complete bars, with some lead-in. */
export function replayWindow(trade:ReplayTrade,now:number):ReplayWindow|null{
 if(!Number.isFinite(now)||trade.start<=0||trade.start>now+5000)return null;
 const end=Math.min(now,trade.end??now);
 if(end<trade.start||end-trade.start>2*365*86_400_000)return null;
 const required=end-trade.start;
 // Up to 24 completed bars after recorded CLOSE permit fixed-horizon
 // what-if exits; fit the full evidence window inside a 240-bar request.
 const choice=REPLAY_INTERVALS.find(v=>Math.ceil(required/v.span)+8+24+2<=240);
 if(!choice)return null;
 const start=Math.floor((trade.start-choice.span*8)/choice.span)*choice.span;
 const windowEnd=Math.min(now,end+choice.span*(trade.exit?24:0));
 return {interval:choice.name,span:choice.span,start:Math.max(0,start),end:windowEnd};
}
export function verifiedReplayBars(rows:readonly Candle[],window:ReplayWindow,now:number):Candle[]{
 const dedupe=new Map<number,Candle>();
 for(const c of rows){
  if(!Number.isFinite(c.openTime)||!Number.isFinite(c.closeTime)||c.openTime<window.start||
    c.openTime>=window.end||c.closeTime>now||c.closeTime<c.openTime||
    c.closeTime>c.openTime+window.span||
    ![c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite)||
    c.open<=0||c.close<=0||c.low<=0||c.high<c.low||c.volume<0||
    c.low>Math.min(c.open,c.close)||c.high<Math.max(c.open,c.close))continue;
  dedupe.set(c.openTime,c);
 }
 return [...dedupe.values()].sort((a,b)=>a.openTime-b.openTime).slice(0,240);
}
/** Frame = completed bars revealed, not a future candle index. */
export function replayCursor(bars:readonly Candle[],frame:number,window:ReplayWindow):number{
 if(frame<=0||bars.length===0)return window.start;
 const index=Math.min(bars.length,Math.floor(frame))-1;
 return bars[index]?.closeTime??window.start;
}
export function replayEvidence(marks:readonly ReplayMark[],cursor:number,window:ReplayWindow){
 const eligible=marks.filter(m=>{
   const at=safeAt(m.slot);
   return Number.isFinite(at)&&at>=window.start&&at<=cursor&&
     Number.isFinite(m.price)&&m.price>0&&Number.isFinite(m.equity_usd)&&m.equity_usd>=0;
 });
 return eligible.sort((a,b)=>safeAt(a.slot)-safeAt(b.slot)).at(-1)??null;
}
export function replayFillEvidence(fill:ReplayFill,marks:readonly ReplayMark[]){
 const slot=Math.floor(safeAt(fill.created_at)/60_000);
 const evidence=marks.find(m=>Math.floor(safeAt(m.slot)/60_000)===slot);
 return evidence!==undefined&&evidence.decision===fill.side&&evidence.reason===fill.reason?"MATCHED":"UNVERIFIED";
}

/** Explicit historical range. No account/order endpoints, no fallback fake OHLC. */
export async function fetchReplayCandles(symbol:string,window:ReplayWindow,now=Date.now()):Promise<Candle[]>{
 const allowed=["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"];
 if(!allowed.includes(symbol)||!Number.isFinite(now)||window.start>=window.end||
    window.end>now+5000||window.end-window.start>window.span*240||
    !REPLAY_INTERVALS.some(x=>x.name===window.interval&&x.span===window.span))
   throw new Error("INVALID_REPLAY_WINDOW");
 const response=await fetch("https://api.hyperliquid.xyz/info",{
   method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({type:"candleSnapshot",req:{
     coin:symbol,interval:window.interval,startTime:window.start,endTime:window.end,
   }}),signal:AbortSignal.timeout(9000),
 });
 if(!response.ok)throw new Error("CANDLE_PROVIDER_"+response.status);
 const raw:unknown=await response.json();
 if(!Array.isArray(raw)||raw.length>300)throw new Error("INVALID_CANDLE_PAYLOAD");
 const bars:Candle[]=raw.map(row=>{
   if(!row||typeof row!=="object")return {openTime:NaN,closeTime:NaN,open:NaN,high:NaN,low:NaN,close:NaN,volume:NaN,trades:NaN};
   const v=row as Record<string,unknown>;
   return {openTime:Number(v['t']),closeTime:Number(v['T']),open:Number(v['o']),
     high:Number(v['h']),low:Number(v['l']),close:Number(v['c']),volume:Number(v['v']),trades:Number(v['n'])};
 });
 return verifiedReplayBars(bars,window,now);
}
