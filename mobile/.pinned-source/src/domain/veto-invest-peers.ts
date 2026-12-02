/** Compare reported USD annual financials, never market valuation multiples.
 * Fiscal dates need not be identical: the permitted mismatch is explicit. */
export type PeerStatement={start:string;end:string;filed:string;filingUrl:string;values:{revenue:number|null;operatingIncome:number|null;netIncome:number|null;assets:number|null;liabilities:number|null};freeCashFlow:number|null};
export type PeerIssuer={symbol:string;cik:number;name:string};
export type PeerRecord={issuer:PeerIssuer;statements:PeerStatement[]};
const DAY=86400000;
function day(s:string):number|null{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
  const t=Date.parse(s);return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:null;
}
function filing(s:PeerStatement,cik:number,asOf:number):boolean{
  const start=day(s.start),end=day(s.end),filed=day(s.filed);
  if(start===null||end===null||filed===null||end>filed||filed>asOf||(end-start)/DAY+1<350||(end-start)/DAY+1>380)return false;
  try{const u=new URL(s.filingUrl);return u.protocol==='https:'&&u.hostname==='www.sec.gov'&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith('/Archives/edgar/data/'+cik+'/');}catch{return false;}
}
function ratio(a:number|null,b:number|null):number|null{
  if(a===null||b===null||!Number.isFinite(a)||!Number.isFinite(b)||b<=0)return null;
  const r=a/b;return Number.isFinite(r)?r:null;
}
function ratios(s:PeerStatement){return {operatingMargin:ratio(s.values.operatingIncome,s.values.revenue),netMargin:ratio(s.values.netIncome,s.values.revenue),freeCashFlowMargin:ratio(s.freeCashFlow,s.values.revenue),liabilitiesToAssets:ratio(s.values.liabilities,s.values.assets)};}
export function compareAnnualPeers(base:PeerRecord,peer:PeerRecord,asOf:string){
  const cutoff=day(asOf);
  if(cutoff===null||base.issuer.cik===peer.issuer.cik||base.issuer.symbol===peer.issuer.symbol||![base.issuer.cik,peer.issuer.cik].every(c=>Number.isSafeInteger(c)&&c>0))return null;
  const latest=base.statements.filter(s=>filing(s,base.issuer.cik,cutoff)).sort((a,b)=>b.end.localeCompare(a.end)||b.filed.localeCompare(a.filed))[0];
  if(!latest)return null;
  const gap=(s:PeerStatement)=>Math.abs(Date.parse(s.end)-Date.parse(latest.end))/DAY;
  const other=peer.statements.filter(s=>filing(s,peer.issuer.cik,cutoff)&&gap(s)<=45).sort((a,b)=>gap(a)-gap(b)||b.filed.localeCompare(a.filed))[0];
  if(!other)return null;
  const a=ratios(latest),b=ratios(other);
  const rows=(Object.keys(a) as (keyof typeof a)[]).map(metric=>({metric,base:a[metric],peer:b[metric],difference:a[metric]===null||b[metric]===null?null:(a[metric]!-b[metric]!)*100}));
  return {base:latest,peer:other,periodGapDays:gap(other),rows};
}
