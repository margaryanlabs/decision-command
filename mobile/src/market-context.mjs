import {verifiedCandles} from "./shared/veto-ai-dialogue.ts";
export const MARKET_ASSETS=Object.freeze(["BTCUSDT","ETHUSDT","SOLUSDT"]);
export const initialMarket=()=>({symbol:"BTCUSDT",snapshots:{}});
export function selectMarket(s,symbol){return MARKET_ASSETS.includes(symbol)?{...s,symbol}:s}
export function acceptSnapshot(s,symbol,reply,archived=false){
 if(!MARKET_ASSETS.includes(symbol)||!reply)return s;
 const p=reply.evidence?.find(e=>e.tool==="market")?.payload,c=p?.context;
 if(c?.instrument!==symbol||c.venue!=="binance_us"||c.market_type!=="spot"||c.timeframe!=="1h"||c.quote!=="USDT")return s;
 const chart=verifiedCandles(reply);
 if(!chart)return s;
 const old=s.snapshots[symbol];
 if(old&&old.observedMs>chart.observedMs)return s;
 return {...s,snapshots:{...s.snapshots,[symbol]:{reply,observedMs:chart.observedMs,archived:archived||chart.stale}}};
}
export function currentSnapshot(s){return s.snapshots[s.symbol]??null}
export function clearSnapshots(s){return {...s,snapshots:{}}}
