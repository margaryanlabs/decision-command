import test from 'node:test';
import assert from 'node:assert/strict';
import {readInvestFilings} from './invest-filings-mobile.mjs';
import {readRelationship} from './eye-relationship-mobile.mjs';
import {readHistoricalAnalog} from './eye-historical-mobile.mjs';
const now=Date.parse('2026-12-04T00:00:00Z'),accession='0000320193-26-000001';
const row={start:'2025-10-01',end:'2026-09-30',filed:'2026-11-01',accession,filingUrl:'https://www.sec.gov/Archives/edgar/data/320193/000032019326000001/'+accession+'-index.htm',values:{revenue:100,grossProfit:45,netIncome:20,operatingCashFlow:30,capex:5},freeCashFlow:25};
const filings={ok:true,issuer:{symbol:'AAPL',cik:320193},sourceUrl:'https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json',statements:[row],quarters:[]};
const relationship={base:'BTC',peer:'ETH',source:'Hyperliquid',instrumentType:'PERPETUAL',status:'PARTIAL'};
const historical={symbol:'BTC',source:'Hyperliquid',instrumentType:'PERPETUAL',status:'OBSERVED'};
const cases=[
 {name:'Invest',body:filings,read:(fetcher,signal)=>readInvestFilings(fetcher,'AAPL',signal,()=>now),assertValue:v=>{assert.equal(v.symbol,'AAPL');assert.equal(v.annual[0].fcf,25);assert.equal(v.annual[0].grossMargin,.45)}},
 {name:'EYE relationship',body:relationship,read:(fetcher,signal)=>readRelationship(fetcher,v=>v,'BTC','ETH',signal,()=>now),assertValue:v=>assert.deepEqual(v,relationship)},
 {name:'EYE historical',body:historical,read:(fetcher,signal)=>readHistoricalAnalog(fetcher,v=>v,'BTC',signal,()=>now),assertValue:v=>assert.deepEqual(v,historical)}
];
const turn=()=>new Promise(resolve=>setImmediate(resolve));
for(const item of cases){
 test(item.name+' abort settles stalled transport and stalled response body',async()=>{
  for(const phase of ['fetch','body']){
   const c=new AbortController();let release,calls=0;
   const stall=()=>new Promise(resolve=>{release=resolve});
   const p=item.read(async()=>{calls++;return phase==='fetch'?stall():{status:200,text:stall}},c.signal);
   await turn();assert.equal(typeof release,'function');c.abort();assert.equal(await p,null);
   release(phase==='fetch'?{status:200,text:async()=>JSON.stringify(item.body)}:JSON.stringify(item.body));await turn();assert.equal(calls,1);
  }
 });
 test(item.name+' normal response preserves admitted data and pre-abort never calls provider',async()=>{
  const c=new AbortController();let calls=0;
  const f=async(_,opts)=>{calls++;assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');return {status:200,text:async()=>JSON.stringify(item.body)}};
  item.assertValue(await item.read(f,c.signal));c.abort();assert.equal(await item.read(f,c.signal),null);assert.equal(calls,1);
 });
}
test('SEC filing validation still rejects wrong issuer and fabricated cash flow',async()=>{
 for(const body of [{...filings,issuer:{symbol:'MSFT',cik:789019}},{...filings,statements:[{...row,freeCashFlow:999}]}])assert.equal(await readInvestFilings(async()=>({status:200,text:async()=>JSON.stringify(body)}),'AAPL',undefined,()=>now),null);
});
