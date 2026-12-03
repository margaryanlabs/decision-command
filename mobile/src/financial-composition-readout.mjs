import {reconcileDocumentReceipt} from './document-binding.mjs';
import {compareDecodedDocumentRows} from './document-financial-comparison.mjs';
// Presentation only. Accept only a response received from an authorized server
// and bind it to the requested canonical scopes. Never authorize or fetch here.
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const scopeKeys=['task','symbol','instrumentId'];
const key=s=>JSON.stringify([s.task,s.symbol,s.instrumentId]);
const sources={COMPANY_FUNDAMENTALS:['SEC_EDGAR','REPORTED_ACTUALS',3600000],EARNINGS:['SEC_EDGAR','REPORTED_ACTUALS',3600000],COMMODITY_RESEARCH:['EIA_FRED','EIA_HISTORICAL_SPOT',900000],FX_RESEARCH:['ECB_REFERENCE','ECB_DAILY_REFERENCE',10800000],TREASURY_CURVE:['US_TREASURY_PAR','US_TREASURY_PAR_YIELDS',5400000]};
const energy={WTI:['DCOILWTICO','USD/barrel'],BRENT:['DCOILBRENTEU','USD/barrel'],NATGAS:['DHHNGSP','USD/MMBtu']};
function validScope(s){
 if(!exact(s,scopeKeys)||!Object.hasOwn(sources,s.task))return false;
 if(s.task==='TREASURY_CURVE')return s.symbol===null&&s.instrumentId===null;
 if(typeof s.symbol!=='string'||typeof s.instrumentId!=='string'||s.instrumentId.length>100)return false;
 if(s.task==='COMMODITY_RESEARCH')return Object.hasOwn(energy,s.symbol)&&s.instrumentId==='commodity_reference:'+s.symbol;
 if(s.task==='FX_RESEARCH')return /^[A-Z]{6}$/.test(s.symbol)&&s.symbol.slice(0,3)!==s.symbol.slice(3)&&s.instrumentId==='fx:otc:'+s.symbol.slice(0,3)+'-'+s.symbol.slice(3);
 return ['AAPL','MSFT','NVDA'].includes(s.symbol)&&s.instrumentId==='equity:XNAS:'+s.symbol;
}
function specification(s){
 const annual=s.task==='COMPANY_FUNDAMENTALS',freq=annual?'ANNUAL':'QUARTER';
 if(annual||s.task==='EARNINGS')return {url:'https://www.sec.gov/edgar/search/',required:[['REVENUE','USD',freq]],optional:[['NET_INCOME','USD',freq],...(annual?[['FREE_CASH_FLOW','USD',freq]]:[['DILUTED_EPS','USD_PER_SHARE',freq],['REVENUE_YOY','FRACTION','YEAR_OVER_YEAR']])],missing:['CONSENSUS','VALUATION']};
 if(s.task==='FX_RESEARCH')return {url:'https://data.ecb.europa.eu/data/datasets/EXR',required:[['RATE',s.symbol.slice(3)+'_PER_'+s.symbol.slice(0,3),'LATEST']],optional:[['RETURN','PERCENT','1_OBSERVATION_RETURN'],['RETURN','PERCENT','20_OBSERVATION_RETURN']],missing:['EXECUTABLE_QUOTE']};
 if(s.task==='COMMODITY_RESEARCH'){const [id,unit]=energy[s.symbol];return {url:'https://fred.stlouisfed.org/series/'+id,required:[['SPOT',unit,'LATEST']],optional:[['RETURN','PERCENT','20_OBSERVATION_RETURN'],['RANGE',unit,'21_OBSERVATION_RANGE']],missing:['FUTURES_CURVE','INVENTORY','PRODUCTION','CONSUMPTION']};}
 return {url:'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve',required:[['PAR_YIELD','PERCENT','2Y'],['PAR_YIELD','PERCENT','10Y'],['SPREAD_2S10S','BASIS_POINTS','10Y_MINUS_2Y']],optional:[],missing:['BOND_PRICE','ZERO_COUPON_CURVE']};
}
function validSection(s,scope,cutoff){
 if(!exact(s,[...scopeKeys,'evidence','facts','missing'])||key(s)!==key(scope))return false;
 const e=s.evidence,[source,basis,maxAge]=sources[s.task],spec=specification(s);
 if(!exact(e,['receiptId','source','sourceUrl','captureMs','period','basis','archiveState','verification'])||!hash(e.receiptId)||e.source!==source||e.basis!==basis||e.sourceUrl!==spec.url||e.archiveState!=='NOT_PERSISTED'||e.verification!=='SERVER_ADAPTER_REPORTED'||!stamp(e.captureMs)||e.captureMs>cutoff||cutoff-e.captureMs>maxAge)return false;
 const p=e.period;
 if(source==='SEC_EDGAR'){
  if(!exact(p,['kind','frequency','start','end','filed','accession'])||p.kind!=='FILING'||p.frequency!==(s.task==='EARNINGS'?'QUARTER':'ANNUAL')||![p.start,p.end,p.filed].every(day)||p.start>p.end||p.end>p.filed||p.filed>=new Date(e.captureMs).toISOString().slice(0,10)||typeof p.accession!=='string'||!/^\d{10}-\d{2}-\d{6}$/.test(p.accession))return false;
 }else if(!exact(p,['kind','date'])||p.kind!=='DAILY_REFERENCE'||!day(p.date)||Date.parse(p.date)>e.captureMs||cutoff-Date.parse(p.date)>86400000*(source==='ECB_REFERENCE'?7:source==='EIA_FRED'?14:8))return false;
 if(!Array.isArray(s.facts)||!Array.isArray(s.missing)||s.facts.length>spec.required.length+spec.optional.length||s.missing.length>12)return false;
 const signature=f=>JSON.stringify([f.metric,f.unit,f.window]),allowed=[...spec.required,...spec.optional].map(x=>JSON.stringify(x));
 if(!s.facts.every(f=>exact(f,['metric','value','unit','window'])&&typeof f.value==='number'&&Number.isFinite(f.value)&&allowed.includes(signature(f))))return false;
 const seen=new Set(s.facts.map(signature));if(seen.size!==s.facts.length||!spec.required.every(x=>seen.has(JSON.stringify(x))))return false;
 // A null optional metric is represented by its metric name, possibly repeated
 // for separate windows. Reconcile as a multiset rather than hiding missing data.
 const missing=[...spec.missing,...spec.optional.filter(x=>!seen.has(JSON.stringify(x))).map(x=>x[0])];
 if(JSON.stringify([...s.missing].sort())!==JSON.stringify(missing.sort()))return false;
 if(s.facts.some(f=>['REVENUE','RATE'].includes(f.metric)&&f.value<=0||f.metric==='RANGE'&&f.value<0))return false;
 if(s.task==='TREASURY_CURVE'){
  const two=s.facts.find(f=>f.window==='2Y').value,ten=s.facts.find(f=>f.window==='10Y').value,spread=s.facts.find(f=>f.metric==='SPREAD_2S10S').value;
  if(two< -5||ten< -5||two>30||ten>30||spread!==Math.round((ten-two)*10000)/100)return false;
 }
 return true;
}
export function decodeFinancialComposition(raw,requested,receivedMs){
 if(!stamp(receivedMs)||!Array.isArray(requested)||requested.length<1||requested.length>4||!requested.every(validScope)||new Set(requested.map(key)).size!==requested.length)return null;
 if(!exact(raw,['version','cutoffMs','state','sections','unavailable','conflictingReceipts','synchronized','causalAttribution','forecast','authorizesTrade'])||raw.version!=='financial-composition-v1'||raw.synchronized!==false||raw.causalAttribution!==false||raw.forecast!==null||raw.authorizesTrade!==false||!stamp(raw.cutoffMs)||raw.cutoffMs>receivedMs||receivedMs-raw.cutoffMs>120000||!Array.isArray(raw.sections)||!Array.isArray(raw.unavailable)||raw.sections.length+raw.unavailable.length!==requested.length||!Array.isArray(raw.conflictingReceipts)||raw.conflictingReceipts.length>4||!raw.conflictingReceipts.every(hash)||new Set(raw.conflictingReceipts).size!==raw.conflictingReceipts.length)return null;
 const expected=raw.sections.length?(raw.unavailable.length?'PARTIAL':'DESCRIPTIVE_ONLY'):'UNAVAILABLE';
 if(raw.state!==expected||raw.conflictingReceipts.length>Math.floor(raw.unavailable.length/2))return null;
 const remaining=new Map(requested.map(s=>[key(s),s])),receipts=new Map();
 for(const s of raw.sections){
  if(!s||typeof s!=='object')return null;
  const k=key(s),scope=remaining.get(k);if(!scope||!validSection(s,scope,raw.cutoffMs)||raw.conflictingReceipts.includes(s.evidence.receiptId))return null;
  const e=s.evidence,identity=JSON.stringify([s.instrumentId,e.source,e.captureMs]);
  if(receipts.has(e.receiptId)&&receipts.get(e.receiptId)!==identity)return null;
  receipts.set(e.receiptId,identity);remaining.delete(k);
 }
 for(const s of raw.unavailable){if(!validScope(s)||!remaining.delete(key(s)))return null;}
 return remaining.size?null:structuredClone(raw);
}

// Operator-side comparison seam. Both receipt contracts must pass; no network or authorization.
export function reconcileDocumentComposition({rawDocument,expected,localRows,rawComposition,requested,receivedMs,binding}){
 const document=reconcileDocumentReceipt(rawDocument,expected,localRows);
 const composition=decodeFinancialComposition(rawComposition,requested,receivedMs);
 return document&&composition?compareDecodedDocumentRows(document,composition,binding):null;
}
