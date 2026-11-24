/** Annual cash conversion and capital intensity from the same reported fiscal window. */
export type QualityStatement={start:string;end:string;filed:string;filingUrl:string;values:{revenue:number|null;netIncome:number|null;operatingCashFlow:number|null;capex:number|null;assets:number|null}};
const day=86400000;
const date=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const finite=(n:number|null):n is number=>typeof n==="number"&&Number.isFinite(n);
function divide(a:number|null,b:number|null){if(!finite(a)||!finite(b)||b<=0)return null;const r=a/b;return Number.isFinite(r)?r:null;}
function validFiling(url:string,cik:number){try{const u=new URL(url);return u.protocol==="https:"&&u.hostname==="www.sec.gov"&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith("/Archives/edgar/data/"+cik+"/");}catch{return false;}}
export function investCashQuality(statements:readonly QualityStatement[],cik:number,asOf:string){
  if(!Number.isSafeInteger(cik)||cik<=0||!date(asOf)||statements.length>5)return null;
  const ends=new Set<string>();
  const history=[];
  for(const s of statements){
    if(!date(s.start)||!date(s.end)||!date(s.filed)||s.end>s.filed||s.filed>asOf||ends.has(s.end)||!validFiling(s.filingUrl,cik))return null;
    const days=(Date.parse(s.end)-Date.parse(s.start))/day+1;if(days<350||days>380)return null;
    ends.add(s.end);
    const {revenue,netIncome,operatingCashFlow,capex,assets}=s.values;
    const cashFlow=finite(operatingCashFlow)&&finite(capex)&&capex>=0?operatingCashFlow-capex:null;
    const accrual=finite(netIncome)&&finite(operatingCashFlow)?netIncome-operatingCashFlow:null;
    history.push({end:s.end,filed:s.filed,filingUrl:s.filingUrl,netIncome:finite(netIncome)?netIncome:null,operatingCashFlow:finite(operatingCashFlow)?operatingCashFlow:null,freeCashFlow:finite(cashFlow)?cashFlow:null,cashConversion:divide(operatingCashFlow,netIncome),capexIntensity:finite(capex)&&capex>=0?divide(capex,revenue):null,accrualToClosingAssets:divide(accrual,assets)});
  }
  history.sort((a,b)=>b.end.localeCompare(a.end));
  const observed=history.filter(r=>r.freeCashFlow!==null);
  return {history,observedFcfPeriods:observed.length,positiveFcfPeriods:observed.filter(r=>r.freeCashFlow!>0).length};
}
