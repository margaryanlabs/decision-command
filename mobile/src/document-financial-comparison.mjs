// Internal projection of decoded receipts only. Matching amounts never verify a document.
const metrics=new Set(['REVENUE','NET_INCOME']);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const decimal=v=>typeof v==='string'&&/^-?(?:0|[1-9][0-9]{0,15})(?:\.[0-9]{1,8})?$/.test(v);
function scaled(v){
 const negative=v.startsWith('-'),[whole,fraction='']=v.replace(/^-/,'').split('.');
 return (negative?-1n:1n)*(BigInt(whole)*100000000n+BigInt(fraction.padEnd(8,'0')));
}
export function compareDecodedDocumentRows(document,composition,binding){
 if(document?.kind!=='FINANCIAL_CSV'||document.state!=='EXTRACTED_UNVERIFIED'||document.verification!=='UNVERIFIED_CONTENT'||document.instrument!==null||document.authorizes_trade!==false||!Array.isArray(document.observations)||!composition||composition.authorizesTrade!==false||!Array.isArray(composition.sections))return null;
 if(binding?.confirmed!==true||binding.basis!=='REPORTED_ACTUALS'||!/^equity:XNAS:(AAPL|MSFT|NVDA)$/.test(binding.instrumentId)||!['ANNUAL','QUARTER'].includes(binding.frequency)||!date(binding.periodStart)||!date(binding.periodEnd)||binding.periodStart>binding.periodEnd)return null;
 const candidates=composition.sections.filter(s=>s.instrumentId===binding.instrumentId&&s.task===(binding.frequency==='ANNUAL'?'COMPANY_FUNDAMENTALS':'EARNINGS')&&s.evidence?.source==='SEC_EDGAR'&&s.evidence.basis===binding.basis&&s.evidence.verification==='SERVER_ADAPTER_REPORTED'&&s.evidence.period?.kind==='FILING'&&s.evidence.period.frequency===binding.frequency&&s.evidence.period.start===binding.periodStart&&s.evidence.period.end===binding.periodEnd);
 const section=candidates.length===1?candidates[0]:null;
 const rows=document.observations.map(row=>{
  const base={sourceRow:row.source_row,metric:row.metric,unit:row.unit,periodEnd:row.period_end,documentValue:row.value_decimal};
  const missing=reason=>({...base,state:'NOT_COMPARABLE',reason});
  if(row.period_end!==binding.periodEnd)return missing('PERIOD_MISMATCH');
  if(!metrics.has(row.metric)||row.unit!=='USD'||!decimal(row.value_decimal))return missing('METRIC_OR_UNIT_UNSUPPORTED');
  if(!section)return missing(candidates.length>1?'AMBIGUOUS_SOURCE':'NO_MATCHING_FILING');
  const facts=section.facts.filter(f=>f.metric===row.metric&&f.unit===row.unit&&f.window===binding.frequency);
  if(facts.length!==1)return missing('MISSING_OR_AMBIGUOUS_METRIC');
  if(!Number.isSafeInteger(facts[0].value))return missing('SOURCE_PRECISION_UNSUPPORTED');
  const sourceValue=String(facts[0].value);
  return {...base,state:scaled(row.value_decimal)===BigInt(facts[0].value)*100000000n?'NUMERIC_MATCH':'NUMERIC_DIFFERENCE',sourceValue,sourceReceiptId:section.evidence.receiptId,accession:section.evidence.period.accession};
 });
 return {state:'CONDITIONAL_COMPARISON',instrumentId:binding.instrumentId,periodStart:binding.periodStart,periodEnd:binding.periodEnd,frequency:binding.frequency,documentVerification:'UNVERIFIED_CONTENT',sourceVerification:'SERVER_ADAPTER_REPORTED',bindingVerification:'USER_CONFIRMED_NOT_VERIFIED',authorizesTrade:false,rows};
}
