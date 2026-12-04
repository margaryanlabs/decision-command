// Mobile admission for existing public Invest server, not direct SEC provider access.
export const SEC_MOBILE_ISSUERS=Object.freeze({AAPL:320193,MSFT:789019,NVDA:1045810});
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const amount=v=>v===null||typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e16;
const fields=['revenue','grossProfit','operatingIncome','netIncome','operatingCashFlow','capex','cash','assets','liabilities','dilutedEps'];
export function admittedInvestSymbol(symbol){return typeof symbol==='string'&&Object.hasOwn(SEC_MOBILE_ISSUERS,symbol)}
export function decodeInvestFilings(raw,symbol,now=Date.now()){
 if(!admittedInvestSymbol(symbol)||!Number.isSafeInteger(now)||now<1e12||now>4102444800000||raw?.ok!==true||raw.issuer?.symbol!==symbol||raw.issuer.cik!==SEC_MOBILE_ISSUERS[symbol])return null;
 const cik=raw.issuer.cik,source='https://data.sec.gov/api/xbrl/companyfacts/CIK'+String(cik).padStart(10,'0')+'.json',today=new Date(now).toISOString().slice(0,10);
 if(raw.sourceUrl!==source||!Array.isArray(raw.statements)||raw.statements.length>5||!Array.isArray(raw.quarters)||raw.quarters.length>12)return null;
 function periods(rows,min,max){
  const out=[],seen=new Set();
  for(const r of rows){
   if(!object(r)||!date(r.start)||!date(r.end)||!date(r.filed)||r.start>r.end||r.end>r.filed||r.filed>today||seen.has(r.end)||typeof r.accession!=='string'||!/^\d{10}-\d{2}-\d{6}$/.test(r.accession)||!object(r.values))return null;
   const days=(Date.parse(r.end)-Date.parse(r.start))/86400000+1;
   if(days<min||days>max)return null;
   const url='https://www.sec.gov/Archives/edgar/data/'+cik+'/'+r.accession.replace(/-/g,'')+'/'+r.accession+'-index.htm';
   if(r.filingUrl!==url)return null;
   const values=Object.fromEntries(fields.map(k=>[k,r.values[k]??null]));
   if(!Object.values(values).every(amount)||!amount(r.freeCashFlow??null))return null;
   const fcf=values.operatingCashFlow!==null&&values.capex!==null&&values.capex>=0?values.operatingCashFlow-values.capex:null;
   if((r.freeCashFlow??null)!==fcf)return null;
   const ratio=x=>x!==null&&values.revenue!==null&&values.revenue>0&&Number.isFinite(x/values.revenue)?x/values.revenue:null;
   seen.add(r.end);out.push({start:r.start,end:r.end,filed:r.filed,url,values,fcf,grossMargin:ratio(values.grossProfit),netMargin:ratio(values.netIncome)});
  }
  return out.sort((a,b)=>b.end.localeCompare(a.end));
 }
 const annual=periods(raw.statements,350,380),quarter=periods(raw.quarters,65,115);
 if(!annual||!quarter||annual.length+quarter.length===0)return null;
 return {symbol,cik,annual,quarter,source,receivedAt:now};
}
export async function readInvestFilings(fetcher,symbol,signal,clock=Date.now){
 if(!admittedInvestSymbol(symbol)||signal?.aborted)return null;
 try{
 const r=await fetcher('https://vetointelligence.com/api/charts-invest-filings?symbol='+symbol,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json'},signal});
 if(signal?.aborted||r.status!==200)return null;
 const body=await r.text();if(signal?.aborted||typeof body!=='string'||body.length>300000)return null;
 return decodeInvestFilings(JSON.parse(body),symbol,clock());
 }catch{return null}
}
