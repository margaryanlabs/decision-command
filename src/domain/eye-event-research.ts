import type { WorldEvent } from "@/components/world/use-world-events";
import type { PolicyPublication } from "@/domain/world-policy-evidence";

/** The replay is a bounded, point-in-time view of the source feeds currently
 * available in memory. It does not claim a historical archive of all events. */
export type EyeReplaySelection = "recent" | number;
export type EyeReplayWindow = {start:number;end:number} | null;
export type EyeRadarItem =
  | {kind:"observation";id:string;observedAt:number;event:WorldEvent}
  | {kind:"publication";id:string;observedAt:number;publication:PolicyPublication};

const DAY=86400000;
export function eyeReplayDays(now:number):readonly number[]{
  const today=Math.floor(now/DAY)*DAY;
  return Array.from({length:7},(_,i)=>today-i*DAY);
}
export function eyeReplayWindow(selection:EyeReplaySelection):EyeReplayWindow {
  if(selection==="recent")return null;
  if(!Number.isFinite(selection))return null;
  const day=Math.floor(selection/DAY)*DAY;
  return {start:day,end:day+DAY};
}
export function withinEyeWindow(at:number,window:EyeReplayWindow):boolean {
  return Number.isFinite(at) && (!window||(at>=window.start && at<window.end));
}
export function eyeRadarItems(
  events:readonly WorldEvent[],policies:readonly PolicyPublication[],
  window:EyeReplayWindow,limit=80,
):EyeRadarItem[]{
  const observations:EyeRadarItem[]=events.filter(e=>withinEyeWindow(e.observedAt,window))
    .map(event=>({kind:"observation",id:event.id,observedAt:event.observedAt,event}));
  const publications:EyeRadarItem[]=policies.filter(e=>withinEyeWindow(e.publishedAt,window))
    .map(publication=>({kind:"publication",id:publication.id,observedAt:publication.publishedAt,publication}));
  return [...observations,...publications]
    .sort((a,b)=>b.observedAt-a.observedAt || a.id.localeCompare(b.id))
    .slice(0,Math.max(0,Math.min(limit,150)));
}
export type EyeSpotSymbol = "BTCUSDT" | "ETHUSDT";
export const EYE_SPOT_SYMBOLS: readonly EyeSpotSymbol[] = ["BTCUSDT","ETHUSDT"];
export type BtcReactionWindow = 15 | 60 | 1440;
export type BtcReactionRow = {
  windowMinutes:BtcReactionWindow;
  status:"OBSERVED"|"NOT_MEASURED";
  changePct:number|null;
  startPrice:number|null;
  endPrice:number|null;
  firstCandleAt:number|null;
  lastCandleAt:number|null;
};
/** Independently measured BTC moves AFTER a timestamp. Never causal claims. */
export type EyeMarketReaction={
  eventId:string;
  observedAt:number;
  symbol:EyeSpotSymbol;
  exchange:"Binance spot";
  provenance:"OFFICIAL_EVENT_AND_EXCHANGE_CANDLES";
  rows:BtcReactionRow[];
  baseline60m:BtcReactionRow;
};
export function verifyMinuteClose(raw:unknown,target:number):{at:number;price:number}|null {
  if(!Array.isArray(raw))return null;
  for(const row of raw){
    if(!Array.isArray(row))continue;
    // Reject synthetic/invalid timestamps and quotes. Candle open must
    // be >= target and < target + 2min. Even second-level source
    // timestamps can be compared against complete minute candles.
    const at=row[0],price=Number(row[4]);
    const closedAt=row[6];
    if(typeof at==="number" && Number.isFinite(at) &&
       at>=target && at<target+120000 &&
       typeof closedAt==="number" && closedAt>=at+59999 &&
       typeof row[4]==="string" && row[4].length<28 &&
       Number.isFinite(price) && price>0){
      return {at,price};
    }
  }
  return null;
}
export function measuredBtcReaction(
  eventId:string,observedAt:number,
  candles:Readonly<Record<string,unknown>>,now:number,symbol:EyeSpotSymbol="BTCUSDT",
):EyeMarketReaction {
  const start=verifyMinuteClose(candles["0"],observedAt);
  const rows:BtcReactionRow[] = ([15,60,1440] as const).map(windowMinutes=>{
    const end=verifyMinuteClose(candles[String(windowMinutes)],observedAt+windowMinutes*60000);
    const ready=Boolean(
      start && end && now>=observedAt+windowMinutes*60000+120000 &&
      end!.at>start!.at && end!.at-start!.at>=windowMinutes*60000-120000 &&
      end!.at-start!.at<=windowMinutes*60000+120000
    );
    const change=ready?(end!.price/start!.price-1)*100:null;
    const valid=ready && change!==null && Number.isFinite(change) && Math.abs(change)<=50;
    return {
      windowMinutes,status:valid?"OBSERVED":"NOT_MEASURED",
      changePct:valid?change:null,
      startPrice:valid?start!.price:null,
      endPrice:valid?end!.price:null,
      firstCandleAt:valid?start!.at:null,
      lastCandleAt:valid?end!.at:null,
    };
  });
  const before=verifyMinuteClose(candles["-60"],observedAt-60*60000);
  // The same event-minute BTC candle is the end of the preceding hour and
  // the start of the subsequent hour. Compare like with like, not different
  // exchanges or synthetic benchmarks.
  const baseReady=Boolean(
    before && start && now>=observedAt+120000 &&
    start!.at>before!.at &&
    start!.at-before!.at>=58*60000 &&
    start!.at-before!.at<=62*60000
  );
  const baseChange=baseReady?(start!.price/before!.price-1)*100:null;
  const baseValid=baseReady && baseChange!==null && Number.isFinite(baseChange) &&
    Math.abs(baseChange)<=50;
  const baseline60m:BtcReactionRow={
    windowMinutes:60,status:baseValid?"OBSERVED":"NOT_MEASURED",
    changePct:baseValid?baseChange:null,
    startPrice:baseValid?before!.price:null,
    endPrice:baseValid?start!.price:null,
    firstCandleAt:baseValid?before!.at:null,
    lastCandleAt:baseValid?start!.at:null,
  };
  return {eventId,observedAt,symbol,exchange:"Binance spot",
    provenance:"OFFICIAL_EVENT_AND_EXCHANGE_CANDLES",rows,baseline60m};
}


/** A descriptive, finite before/after BTC or ETH spot move contrast.
 * The reference point is an official observation timestamp, not necessarily
 * first news publication. This never expresses causal attribution. */
export type EyeObservedContrast={beforePct:number;afterPct:number;axisPct:number};
export function eyeObservedContrast(reaction:EyeMarketReaction):EyeObservedContrast|null {
  const before=reaction.baseline60m,after=reaction.rows.find(r=>r.windowMinutes===60);
  if(before.status!=="OBSERVED" || !after || after.status!=="OBSERVED" ||
    before.changePct===null || after.changePct===null ||
    !Number.isFinite(before.changePct) || !Number.isFinite(after.changePct))return null;
  return {
    beforePct:before.changePct,
    afterPct:after.changePct,
    axisPct:Math.max(Math.abs(before.changePct),Math.abs(after.changePct),.01),
  };
}
