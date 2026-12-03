import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareDecodedDocumentRows as compare} from './document-financial-comparison.mjs';
const binding={confirmed:true,basis:'REPORTED_ACTUALS',instrumentId:'equity:XNAS:AAPL',frequency:'QUARTER',periodStart:'2026-07-01',periodEnd:'2026-09-30'};
const row={source_row:2,metric:'REVENUE',unit:'USD',period_end:binding.periodEnd,value_decimal:'100.00000000'};
const doc={kind:'FINANCIAL_CSV',state:'EXTRACTED_UNVERIFIED',verification:'UNVERIFIED_CONTENT',instrument:null,authorizes_trade:false,observations:[row]};
const section={instrumentId:binding.instrumentId,task:'EARNINGS',evidence:{source:'SEC_EDGAR',basis:'REPORTED_ACTUALS',verification:'SERVER_ADAPTER_REPORTED',receiptId:'a'.repeat(64),period:{kind:'FILING',frequency:'QUARTER',start:binding.periodStart,end:binding.periodEnd,accession:'0000000001-26-000001'}},facts:[{metric:'REVENUE',unit:'USD',window:'QUARTER',value:100}]};
const composition={authorizesTrade:false,sections:[section]};
const result=(d=doc,c=composition,b=binding)=>compare(d,c,b);
test('exact numeric match remains conditional and unverified',()=>{
 const r=result();assert.equal(r.rows[0].state,'NUMERIC_MATCH');assert.equal(r.rows[0].sourceReceiptId,section.evidence.receiptId);assert.equal(r.documentVerification,'UNVERIFIED_CONTENT');assert.equal(r.bindingVerification,'USER_CONFIRMED_NOT_VERIFIED');assert.equal(r.authorizesTrade,false);
});
test('exact decimal comparison does not round away a difference',()=>{
 assert.equal(result({...doc,observations:[{...row,value_decimal:'100.00000001'}]}).rows[0].state,'NUMERIC_DIFFERENCE');
 const value=9007199254740991;assert.equal(result({...doc,observations:[{...row,value_decimal:'9007199254740991.00000001'}]},{...composition,sections:[{...section,facts:[{...section.facts[0],value}]}]}).rows[0].state,'NUMERIC_DIFFERENCE');
});
test('requires explicit scope binding and unverified document state',()=>{
 for(const patch of [{confirmed:false},{periodStart:'2026-02-30'},{instrumentId:'equity:XNYS:AAPL'},{basis:'FORECAST'}])assert.equal(result(doc,composition,{...binding,...patch}),null);
 assert.equal(result({...doc,verification:'VERIFIED'}),null);assert.equal(result(doc,{...composition,authorizesTrade:true}),null);
});
test('period, source and issuer mismatch never compare',()=>{
 assert.equal(result({...doc,observations:[{...row,period_end:'2025-09-30'}]}).rows[0].reason,'PERIOD_MISMATCH');
 for(const patch of [{instrumentId:'equity:XNAS:MSFT'},{periodStart:'2026-01-01'},{frequency:'ANNUAL'}])assert.equal(result(doc,composition,{...binding,...patch}).rows[0].reason,'NO_MATCHING_FILING');
 assert.equal(result(doc,{...composition,sections:[section,section]}).rows[0].reason,'AMBIGUOUS_SOURCE');
});
test('unsupported metrics, absent facts and uncertain numeric precision stay incomparable',()=>{
 assert.equal(result({...doc,observations:[{...row,metric:'FREE_CASH_FLOW'}]}).rows[0].reason,'METRIC_OR_UNIT_UNSUPPORTED');
 assert.equal(result({...doc,observations:[{...row,unit:'EUR'}]}).rows[0].reason,'METRIC_OR_UNIT_UNSUPPORTED');
 assert.equal(result(doc,{...composition,sections:[{...section,facts:[]}]}).rows[0].reason,'MISSING_OR_AMBIGUOUS_METRIC');
 for(const value of [100.1,Number.MAX_SAFE_INTEGER+1])assert.equal(result(doc,{...composition,sections:[{...section,facts:[{...section.facts[0],value}]}]}).rows[0].reason,'SOURCE_PRECISION_UNSUPPORTED');
});
