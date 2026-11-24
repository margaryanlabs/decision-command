/** Dated observations for optional user-confirmed valuation inputs. Never a live quote. */
const DAY=86400000;
const record=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export type ReportedShares={shares:number;date:string;filed:string;filingUrl:string};
export function reportedCommonShares(payload:unknown,cik:number,asOf:string):ReportedShares|null{
  const root=record(payload);
  if(!Number.isSafeInteger(cik)||cik<=0||root?.["cik"]!==cik||!date(asOf))return null;
  const dei=record(record(root["facts"])?.["dei"]);
  const values=record(record(dei?.["EntityCommonStockSharesOutstanding"])?.["units"])?.["shares"];
  if(!Array.isArray(values)||values.length>25000)return null;
  const rows=values.flatMap(raw=>{
    const v=record(raw);if(!v)return [];
    const {end,filed,accn,val,form,start}=v;
    if(start!==undefined||!date(end)||!date(filed)||end>filed||filed>asOf||typeof accn!=="string"||!/^\d{10}-\d{2}-\d{6}$/.test(accn)||typeof val!=="number"||!Number.isSafeInteger(val)||val<=0||!["10-K","10-Q","10-K/A","10-Q/A"].includes(String(form)))return [];
    return [{end,filed,accn,val}];
  }).sort((a,b)=>b.end.localeCompare(a.end)||b.filed.localeCompare(a.filed));
  const last=rows[0];if(!last||Date.parse(asOf)-Date.parse(last.end)>180*DAY)return null;
  const same=rows.filter(r=>r.end===last.end&&r.filed===last.filed);
  if(same.some(r=>r.val!==last.val||r.accn!==last.accn))return null;
  return {shares:last.val,date:last.end,filed:last.filed,filingUrl:"https://www.sec.gov/Archives/edgar/data/"+cik+"/"+last.accn.replace(/-/g,"")+"/"+last.accn+"-index.htm"};
}
export type PriceIdentity={id:string;symbol:string;mic:string|null;currency:string|null;kind:string};
export function observedDailyClose(payload:unknown,identity:PriceIdentity,now:number){
  const root=record(payload),s=record(root?.["series"]),instrument=record(s?.["instrument"]);
  if(!Number.isSafeInteger(now)||now<=0||now>8.64e15||root?.["ok"]!==true||!s||!instrument||identity.kind!=="equity"||identity.currency!=="USD"||!identity.mic||Object.entries(identity).some(([k,v])=>instrument[k]!==v))return null;
  if(s["symbol"]!==identity.symbol||s["source"]!=="TWELVE_DATA"||s["sourceUrl"]!=="https://twelvedata.com/docs"||s["interval"]!=="1day"||s["kind"]!=="OHLC"||s["adjustment"]!=="splits")return null;
  const retrievedAt=s["retrievedAt"],points=s["points"];
  if(typeof retrievedAt!=="string"||!Array.isArray(points)||!points.length||points.length>800)return null;
  const at=Date.parse(retrievedAt);if(!Number.isFinite(at)||at>now||now-at>600000)return null;
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
  let previous=0;let last:{date:string;close:number}|null=null;
  for(const raw of points){const p=record(raw),d=p?.["date"],t=p?.["timeMs"],c=p?.["close"];
    if(!date(d)||typeof t!=="number"||t!==Date.parse(d)||t<=previous||d>=today||typeof c!=="number"||!Number.isFinite(c)||c<=0)return null;
    previous=t;last={date:d,close:c};
  }
  return last&&now-previous<=7*DAY?{...last,retrievedAt,sourceUrl:"https://twelvedata.com/docs"}:null;
}
