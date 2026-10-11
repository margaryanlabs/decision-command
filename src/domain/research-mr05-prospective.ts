/**
 * MR-05 / DB-clock-frozen prospective hourly snapshots.
 *
 * Runtime evidence comes ONLY from immutable server-inserted rows produced
 * after registration, NEVER from freshly re-queried historical state streams.
 * Provider-supplied market_state_history entered_at is NOT independently
 * exchange-attested; even DB-clock capture does not make it so.
 */
export const MR05_ID="VETO-MR05-WAIT-SYNCHRONY-UTC-1H-V1" as const;
export const MR05_ASSETS=["BTC","ETH","SOL"] as const;
export const MR05_PAIRS=[["BTC","ETH"],["BTC","SOL"],["ETH","SOL"]] as const;
export const MR05_SHIFTS=[3,5,7,9,11,13,17,19,23,29,37,43] as const;
export type Mr05Symbol=(typeof MR05_ASSETS)[number];
export type Mr05Protocol={
  protocol_id:typeof MR05_ID;registered_at:string;first_window_start:string;
  source_class:"VETO_WORKER_JOURNAL_UNATTESTED";
  preregistration_class:"SERVER_DB_CLOCK_FROZEN_PROTOCOL";
  frozen_controls:Record<string,unknown>;
  independently_replicated:false;statistically_validated:false;trading_enabled:false;
};
export type Mr05SourceStatus="OBSERVED_UNATTESTED"|"LOW_SAMPLE"|"SOURCE_STALE"|"LOW_WAIT_EVENTS";
export type Mr05Source={
  minuteBits:(0|1)[];sourceRows:number;waitEntryMinutes:number;
  sourceLastAt:string|null;status:Mr05SourceStatus;
};
export type Mr05Hour={
  protocol_id:typeof MR05_ID;window_start:string;window_end:string;captured_at:string;
  source_status:"OBSERVED_UNATTESTED"|"SOURCE_INCOMPLETE";
  observed_sources:Record<Mr05Symbol,Mr05Source>;
  source_signed:false;statistically_validated:false;trading_enabled:false;
};
export type Mr05PairResult={
  pair:string;observed:number;controlMean:number;controlMin:number;controlMax:number;
  excess:number;
};
export type Mr05HourResult={
  at:number;capturedAt:number;sourceStatus:Mr05Hour["source_status"];
  sourceRows:Record<Mr05Symbol,number>;waitMinutes:Record<Mr05Symbol,number>;
  sourceCells:Record<Mr05Symbol,(0|1)[]>;
  sourceQuality:Record<Mr05Symbol,Mr05SourceStatus>;
  pairs:Mr05PairResult[]|null;
};
export type Mr05Report={
  protocol:typeof MR05_ID;stage:
  "CONNECTING"|"NOT_REGISTERED"|"AWAITING_FIRST_FUTURE_HOUR"|"UNTRUSTED"|"SOURCE_QUALITY_HOLD"|"PROSPECTIVE_OBSERVATIONS";
  dbRegisteredAt:string|null;firstEligibleWindow:string|null;
  capturedWindows:number;completeWindows:number;
  rows:Mr05HourResult[];error:string|null;
  registeredByDbClock:boolean;registeredBeforeEligibleObservation:boolean;
  scientificVerified:false;exchangeAttested:false;statisticallyValidated:false;
  tradingEnabled:false;paperTradingConnected:false;automaticPromotion:false;
};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const iso=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T?\d{2}:\d{2}:\d{2}/.test(v)&&Number.isFinite(Date.parse(v));
const round=(n:number)=>Math.round(n*100)/100;
const arraysEqual=(x:unknown,y:readonly unknown[])=>Array.isArray(x)&&x.length===y.length&&x.every((z,i)=>z===y[i]);
function validateProtocol(v:unknown):v is Mr05Protocol{
  if(!object(v)||v["protocol_id"]!==MR05_ID||!iso(v["registered_at"])||
    !iso(v["first_window_start"])||v["source_class"]!=="VETO_WORKER_JOURNAL_UNATTESTED"||
    v["preregistration_class"]!=="SERVER_DB_CLOCK_FROZEN_PROTOCOL"||
    v["independently_replicated"]!==false||v["statistically_validated"]!==false||
    v["trading_enabled"]!==false||!object(v["frozen_controls"]))return false;
  const c=v["frozen_controls"];
  return Date.parse(v["registered_at"])<Date.parse(v["first_window_start"])&&
    Date.parse(v["first_window_start"])%3_600_000===0&&
    c["source"]==="public.veto_market_state_history"&&
    c["target"]==="WAIT_STATE_ARRIVAL_WITH_PREVIOUS_NOT_WAIT"&&
    c["selection"]==="NONE_ALL_THREE_PRECOMMITTED"&&
    c["minimum_wait_minutes_per_asset"]===5&&
    c["minimum_state_entries_per_asset"]===20&&
    c["window_minutes"]===60&&
    c["statistically_validated"]===false&&c["live_trading_enabled"]===false&&
    c["paper_authorized"]===false&&
    arraysEqual(c["universe"],MR05_ASSETS)&&
    arraysEqual(c["pairs"],["BTC-ETH","BTC-SOL","ETH-SOL"])&&
    arraysEqual(c["phase_shift_minutes"],MR05_SHIFTS);
}
function validateSource(v:unknown,start:number,end:number):v is Mr05Source{
  if(!object(v)||!Array.isArray(v["minuteBits"])||v["minuteBits"].length!==60||
    !v["minuteBits"].every(n=>n===0||n===1)||
    !Number.isSafeInteger(v["sourceRows"])||Number(v["sourceRows"])<0||
    !Number.isSafeInteger(v["waitEntryMinutes"])||Number(v["waitEntryMinutes"])<0||
    !["OBSERVED_UNATTESTED","LOW_SAMPLE","SOURCE_STALE","LOW_WAIT_EVENTS"].includes(String(v["status"]))||
    (v["sourceLastAt"]!==null&&!iso(v["sourceLastAt"])))return false;
  const last=v["sourceLastAt"]===null?null:Date.parse(v["sourceLastAt"] as string);
  const rows=Number(v["sourceRows"]),waitMinutes=Number(v["waitEntryMinutes"]);
  const count=(v["minuteBits"] as number[]).reduce((s,n)=>s+n,0);
  if(count!==waitMinutes||count>rows||
    (last===null&&rows!==0)||
    (last!==null&&(last<start||last>=end)))return false;
  const derived=rows<20?"LOW_SAMPLE":
    last===null||last<end-180_000?"SOURCE_STALE":
      waitMinutes<5?"LOW_WAIT_EVENTS":"OBSERVED_UNATTESTED";
  return v["status"]===derived;
}
function validateHour(v:unknown,registered:Mr05Protocol):v is Mr05Hour{
  if(!object(v)||v["protocol_id"]!==MR05_ID||!iso(v["window_start"])||
    !iso(v["window_end"])||!iso(v["captured_at"])||
    !["OBSERVED_UNATTESTED","SOURCE_INCOMPLETE"].includes(String(v["source_status"]))||
    v["source_signed"]!==false||v["statistically_validated"]!==false||
    v["trading_enabled"]!==false||!object(v["observed_sources"]))return false;
  const start=Date.parse(v["window_start"]),end=Date.parse(v["window_end"]),
    capture=Date.parse(v["captured_at"]);
  if(start<Date.parse(registered.first_window_start)||start%3_600_000!==0||
    end!==start+3_600_000||capture<end||capture>end+1_800_000)return false;
  const sources=v["observed_sources"];
  if(Object.keys(sources).length!==3||
    !MR05_ASSETS.every(x=>validateSource(sources[x],start,end)))return false;
  const complete=MR05_ASSETS.every(x=>(sources[x] as Mr05Source).status==="OBSERVED_UNATTESTED");
  return v["source_status"]===(complete?"OBSERVED_UNATTESTED":"SOURCE_INCOMPLETE");
}
function pairResult(a:Mr05Source,b:Mr05Source,pair:string):Mr05PairResult{
  const overlap=(shift:number)=>{
    let n=0;
    for(let i=0;i<60;i++)if(a.minuteBits[i]===1&&b.minuteBits[(i+shift)%60]===1)n++;
    return n;
  };
  const observed=overlap(0);
  const controls=MR05_SHIFTS.map(overlap);
  const mean=round(controls.reduce((a,b)=>a+b,0)/controls.length);
  return{
    pair,observed,controlMean:mean,controlMin:Math.min(...controls),
    controlMax:Math.max(...controls),excess:round(observed-mean),
  };
}
export function projectMr05(
  rawProtocol:unknown,rawHours:readonly unknown[],transport:"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED"|"MISSING_ENV"|string="LIVE",
):Mr05Report{
  const base:Mr05Report={
    protocol:MR05_ID,stage:"CONNECTING",dbRegisteredAt:null,firstEligibleWindow:null,
    capturedWindows:0,completeWindows:0,rows:[],error:null,
    registeredByDbClock:false,registeredBeforeEligibleObservation:false,
    scientificVerified:false,exchangeAttested:false,statisticallyValidated:false,
    tradingEnabled:false,paperTradingConnected:false,automaticPromotion:false,
  };
  if(transport==="CONNECTING")return base;
  if(transport!=="LIVE"&&transport!=="EMPTY")
    return {...base,stage:"UNTRUSTED",error:"PUBLIC_DB_TRANSPORT_"+transport};
  if(rawProtocol===null||rawProtocol===undefined)return {...base,stage:"NOT_REGISTERED"};
  if(!validateProtocol(rawProtocol))return {...base,stage:"UNTRUSTED",error:"INVALID_DB_FROZEN_PROTOCOL"};
  const prepared={...base,
    stage:"AWAITING_FIRST_FUTURE_HOUR" as const,dbRegisteredAt:rawProtocol.registered_at,
    firstEligibleWindow:rawProtocol.first_window_start,
    registeredByDbClock:true,registeredBeforeEligibleObservation:true,
  };
  if(rawHours.length===0)return prepared;
  if(rawHours.length>72||rawHours.some(v=>!validateHour(v,rawProtocol)))
    return {...prepared,stage:"UNTRUSTED",error:"INVALID_PROSPECTIVE_SERVER_SNAPSHOT"};
  const ordered=[...rawHours].sort((a,b)=>Date.parse((a as Mr05Hour).window_start)-Date.parse((b as Mr05Hour).window_start)) as Mr05Hour[];
  if(ordered.some((x,i)=>i>0&&x.window_start===ordered[i-1]!.window_start))
    return {...prepared,stage:"UNTRUSTED",error:"DUPLICATE_HOURLY_EVIDENCE"};
  const rows=ordered.map((r):Mr05HourResult=>{
    const sources=r.observed_sources;
    return{
      at:Date.parse(r.window_start),capturedAt:Date.parse(r.captured_at),
      sourceStatus:r.source_status,
      sourceRows:Object.fromEntries(MR05_ASSETS.map(s=>[s,sources[s].sourceRows])) as Record<Mr05Symbol,number>,
      waitMinutes:Object.fromEntries(MR05_ASSETS.map(s=>[s,sources[s].waitEntryMinutes])) as Record<Mr05Symbol,number>,
      sourceCells:Object.fromEntries(MR05_ASSETS.map(s=>[s,[...sources[s].minuteBits]])) as Record<Mr05Symbol,(0|1)[]>,
      sourceQuality:Object.fromEntries(MR05_ASSETS.map(s=>[s,sources[s].status])) as Record<Mr05Symbol,Mr05SourceStatus>,
      pairs:r.source_status==="OBSERVED_UNATTESTED"?MR05_PAIRS.map(([a,b])=>
        pairResult(sources[a],sources[b],a+"-"+b)):null,
    };
  });
  const completeWindows=rows.filter(x=>x.pairs!==null).length;
  return{
    ...prepared,stage:completeWindows?"PROSPECTIVE_OBSERVATIONS":"SOURCE_QUALITY_HOLD",
    rows,capturedWindows:rows.length,completeWindows,
  };
}

/**
 * Visual plotting only. Missing hourly captures remain NULL rather than
 * interpolated or painted 0. The DB-proven hourly ledger is authoritative.
 */
export type Mr05TimelineCell={
  at:number;
  sourceStatus:"OBSERVED_UNATTESTED"|"SOURCE_INCOMPLETE"|"MISSING_CAPTURE";
  observed:number|null;control:number|null;excess:number|null;
  waitBTC:number|null;waitETH:number|null;waitSOL:number|null;
};
export function buildMr05ChartTimeline(
  report:Mr05Report,pair:"BTC-ETH"|"BTC-SOL"|"ETH-SOL",
):Mr05TimelineCell[]{
  if(report.stage==="UNTRUSTED"||report.stage==="CONNECTING"||report.rows.length===0)return [];
  const map=new Map(report.rows.map(r=>[r.at,r]));
  const min=report.rows[0]!.at,max=report.rows.at(-1)!.at;
  if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||max-min>72*3_600_000)return [];
  const data:Mr05TimelineCell[]=[];
  for(let at=min;at<=max;at+=3_600_000){
    const row=map.get(at);
    const p=row?.pairs?.find(p=>p.pair===pair);
    const complete=!!row?.pairs;
    data.push({
      at,sourceStatus:row?.sourceStatus??"MISSING_CAPTURE",
      observed:p?.observed??null,control:p?.controlMean??null,
      excess:p?.excess??null,
      waitBTC:complete?row!.waitMinutes.BTC:null,
      waitETH:complete?row!.waitMinutes.ETH:null,
      waitSOL:complete?row!.waitMinutes.SOL:null,
    });
  }
  return data;
}
