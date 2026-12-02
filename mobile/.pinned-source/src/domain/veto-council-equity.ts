/** Split-adjusted listed instrument observations, not total returns or executable prices. */
type Identity={id:string;symbol:string;kind:string;mic:string|null;currency:string|null;timezone:string|null};
type Series={symbol:string;instrument:Identity;source:string;sourceUrl:string;interval:string;kind:string;adjustment:string;retrievedAt:string;points:readonly {date:string;timeMs:number;close:number}[]};
type Result={ok:true;series:Series}|{ok:false};
const IDS=["EQUITY_CLOSE","EQUITY_RETURN20","EQUITY_DRAWDOWN20"] as const;
type Receipt={id:typeof IDS[number];status:"OBSERVED"|"UNAVAILABLE";source:string;sourceUrl:string|null;period:string|null;retrievedAt:string|null;value:number|null;unit:string|null;detail:string|null};
const DAY=86400000;
export function councilEquityReceipts(result:Result|null,identity:Identity,now:number):Receipt[]{
  const blank=():Receipt[]=>IDS.map(id=>({id,status:"UNAVAILABLE",source:"Twelve Data",sourceUrl:null,period:null,retrievedAt:null,value:null,unit:null,detail:null}));
  if(!result?.ok||!Number.isSafeInteger(now)||now<=0||!identity.mic||identity.currency!=="USD"||identity.timezone!=="America/New_York"||!["equity","depositary_receipt","etf"].includes(identity.kind))return blank();
  const s=result.series;
  if(s.source!=="TWELVE_DATA"||s.sourceUrl!=="https://twelvedata.com/docs"||s.symbol!==identity.symbol||s.interval!=="1day"||s.kind!=="OHLC"||s.adjustment!=="splits"||Object.entries(identity).some(([k,v])=>s.instrument[k as keyof Identity]!==v))return blank();
  const at=Date.parse(s.retrievedAt),today=new Intl.DateTimeFormat("sv-SE",{timeZone:identity.timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
  if(!Number.isFinite(at)||at>now||now-at>600000||s.points.length<1||s.points.length>800)return blank();
  const p=s.points.slice(-21),last=p.at(-1)!;
  if(p.some((r,i)=>!Number.isSafeInteger(r.timeMs)||r.timeMs<=0||r.timeMs%DAY!==0||r.timeMs>now||r.date!==new Date(r.timeMs).toISOString().slice(0,10)||r.date>=today||!Number.isFinite(r.close)||r.close<=0||(i>0&&r.timeMs<=p[i-1]!.timeMs))||now-last.timeMs>7*DAY)return blank();
  // Observation-count window, not a claim of consecutive exchange sessions.
  const window=p.length===21&&last.timeMs-p[0]!.timeMs<=45*DAY&&p.every((r,i)=>i===0||r.timeMs-p[i-1]!.timeMs<=7*DAY);
  let peak=0,drawdown=0;
  for(const row of p){peak=Math.max(peak,row.close);drawdown=Math.min(drawdown,row.close/peak-1);}
  const values=[last.close,window?(last.close/p[0]!.close-1)*100:null,window?drawdown*100:null];
  return blank().map((r,i)=>{const value=values[i];if(value==null||!Number.isFinite(value))return r;
    return {...r,status:"OBSERVED",sourceUrl:s.sourceUrl,period:last.date,retrievedAt:s.retrievedAt,value,unit:i===0?"USD split-adjusted close":i===1?"% 20 observation return":"% 21 observation drawdown",detail:identity.symbol+" · "+identity.mic+" · "+identity.kind};});
}
