/** Comparable fiscal years only; historical annualized growth is not a forecast. */
export type TrendStatement={start:string;end:string;filed:string;filingUrl:string;values:{revenue:number|null;operatingIncome:number|null;netIncome:number|null;operatingCashFlow:number|null;capex:number|null}};
const DAY=86400000;
const date=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const finite=(n:number|null):n is number=>typeof n==="number"&&Number.isFinite(n);
const safe=(n:number)=>Number.isFinite(n)?n:null;
function validFiling(url:string,cik:number){try{const u=new URL(url);return u.protocol==="https:"&&u.hostname==="www.sec.gov"&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith("/Archives/edgar/data/"+cik+"/");}catch{return false;}}
export function investAnnualTrend(statements:readonly TrendStatement[],cik:number,asOf:string){
  if(!Number.isSafeInteger(cik)||cik<=0||!date(asOf)||!statements.length||statements.length>5)return null;
  const ends=new Set<string>();
  for(const s of statements){
    if(!date(s.start)||!date(s.end)||!date(s.filed)||s.end>s.filed||s.filed>asOf||ends.has(s.end)||!validFiling(s.filingUrl,cik))return null;
    const days=(Date.parse(s.end)-Date.parse(s.start))/DAY+1;if(days<350||days>380)return null;
    ends.add(s.end);
  }
  const sorted=[...statements].sort((a,b)=>b.end.localeCompare(a.end));
  const contiguous=[sorted[0]!];
  for(const prior of sorted.slice(1)){
    const newer=contiguous.at(-1)!;
    if(Date.parse(newer.start)-Date.parse(prior.end)!==DAY)break;
    contiguous.push(prior);
  }
  contiguous.reverse();
  const points=contiguous.map(s=>{
    const v=s.values;
    const revenue=finite(v.revenue)&&v.revenue>0?v.revenue:null;
    const fcf=finite(v.operatingCashFlow)&&finite(v.capex)&&v.capex>=0?safe(v.operatingCashFlow-v.capex):null;
    return {end:s.end,filed:s.filed,filingUrl:s.filingUrl,revenue,operatingIncome:finite(v.operatingIncome)?v.operatingIncome:null,netIncome:finite(v.netIncome)?v.netIncome:null,fcf,operatingMargin:revenue!==null&&finite(v.operatingIncome)?safe(v.operatingIncome/revenue):null};
  });
  const first=points[0]!,last=points.at(-1)!,years=points.length-1;
  const cagr=(key:"revenue"|"netIncome"|"fcf")=>{
    if(years<1||!points.every(p=>finite(p[key])&&p[key]!>0))return null;
    return safe(Math.expm1((Math.log(last[key]!)-Math.log(first[key]!))/years));
  };
  const marginChange=years>0&&points.every(p=>p.operatingMargin!==null)?safe((last.operatingMargin!-first.operatingMargin!)*100):null;
  return {points,years,omittedPeriods:sorted.length-points.length,revenueCagr:cagr("revenue"),netIncomeCagr:cagr("netIncome"),fcfCagr:cagr("fcf"),operatingMarginChangePp:marginChange};
}
