import {test} from 'node:test';
import {investReleaseTargets,investResponseAdmitted,investReleaseEvidence} from '../scripts/invest-release-contract.mjs';
import assert from 'node:assert/strict';
import {admittedInvestSymbol,decodeInvestFilings,readInvestFilings,investHistory} from './invest-filings-mobile.mjs';
const now=Date.parse('2026-12-04T00:00:00Z'),accession='0000320193-26-000001';
const row={start:'2025-10-01',end:'2026-09-30',filed:'2026-11-01',accession,filingUrl:'https://www.sec.gov/Archives/edgar/data/320193/000032019326000001/'+accession+'-index.htm',values:{revenue:100,grossProfit:45,netIncome:20,operatingCashFlow:30,capex:5},freeCashFlow:25};
const raw={ok:true,issuer:{symbol:'AAPL',cik:320193},sourceUrl:'https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json',statements:[row],quarters:[]};
test('exact issuer, period and source; missing fields stay null',()=>{
 const v=decodeInvestFilings(raw,'AAPL',now);assert.equal(v.annual[0].grossMargin,.45);assert.equal(v.annual[0].netMargin,.2);assert.equal(v.annual[0].fcf,25);assert.equal(v.annual[0].values.dilutedEps,null);assert.equal(v.quarter.length,0);assert.equal(admittedInvestSymbol('TSLA'),false);
});
test('foreign issuer, wrong source, future filing, invalid duration and fabricated FCF fail closed',()=>{
 for(const x of [{...raw,issuer:{symbol:'AAPL',cik:1}},{...raw,sourceUrl:'https://example.org'},{...raw,statements:[{...row,filed:'2027-01-01'}]},{...raw,statements:[{...row,start:'2026-07-01'}]},{...raw,statements:[{...row,freeCashFlow:999}]},{...raw,statements:[{...row,filingUrl:'https://example.org'}]},{...raw,statements:[row,row]}])assert.equal(decodeInvestFilings(x,'AAPL',now),null);
 assert.equal(decodeInvestFilings(raw,'NVDA',now),null);
});
test('fixed public route and cancellation before decode',async()=>{
 const v=await readInvestFilings(async(url,opt)=>{assert.equal(url,'https://vetointelligence.com/api/charts-invest-filings?symbol=AAPL');assert.equal(opt.credentials,'omit');assert.equal(opt.redirect,'error');return {status:200,text:async()=>JSON.stringify(raw)}},'AAPL',null,()=>now);assert.equal(v.symbol,'AAPL');
 const controller=new AbortController();assert.equal(await readInvestFilings(async()=>({status:200,text:async()=>{controller.abort();return JSON.stringify(raw)}}),'AAPL',controller.signal,()=>now),null);
 assert.equal(await readInvestFilings(()=>{throw Error('unexpected')},'TSLA'),null);
});

test('same-filing comparable revenue is preserved only for an eligible annual offset',()=>{
 const v=decodeInvestFilings({...raw,statements:[{...row,comparableRevenue:{end:'2025-09-30',change:.25}}]},'AAPL',now);
 assert.equal(v.annual[0].comparableRevenue.change,.25);
 for(const prior of [{end:'2026-06-30',change:.25},{end:'2025-09-30',change:NaN},{end:'2025-09-30',change:-1}]){
  assert.equal(decodeInvestFilings({...raw,statements:[{...row,comparableRevenue:prior}]},'AAPL',now).annual[0].comparableRevenue,null);
 }
});
test('history preserves signed values, missing periods and common zero baseline',()=>{
 const v=decodeInvestFilings(raw,'AAPL',now),r=v.annual[0];
 const other={...r,start:'2024-10-01',end:'2025-09-30',values:{...r.values,netIncome:-10}};
 const older={...r,start:'2022-10-01',end:'2023-09-30',values:{...r.values,netIncome:null}};
 const h=investHistory({...v,annual:[r,older,other]},'annual','netIncome');
 assert.equal(h.available,2);assert.equal(h.points.length,3);assert.equal(h.points[0].value,null);assert.equal(h.points[1].left,25);assert.equal(h.points[2].width,50);
 assert.equal(investHistory({...v,quarter:[r]},'quarter','netIncome'),null);
 assert.equal(investHistory({...v,annual:[r,r]},'annual','netIncome'),null);
});

test('release targets cover all seed issuers and explicitly enabled official origin',()=>{
 const targets=investReleaseTargets();assert.equal(targets.length,3);assert.deepEqual(targets.map(x=>x.symbol),['AAPL','MSFT','NVDA']);assert.equal(investReleaseTargets(true).length,6);assert.equal(investReleaseTargets('true').length,0);
});
test('Invest release rejects unsafe CORS, redirects and non-JSON responses',()=>{
 const origin=investReleaseTargets()[0].origin,base={'content-type':'application/json','access-control-allow-origin':origin};
 const response=(status,h)=>({status,headers:new Headers(h)});
 assert.equal(investResponseAdmitted(response(200,base),origin),true);assert.equal(investResponseAdmitted(response(200,{...base,'access-control-allow-origin':'*'}),origin),true);
 for(const patch of [{'access-control-allow-origin':''},{'access-control-allow-origin':'https://other.invalid'},{'set-cookie':'fixture=1'},{'access-control-allow-credentials':'true'},{'content-type':'text/html'}])assert.equal(investResponseAdmitted(response(200,{...base,...patch}),origin),false);
 assert.equal(investResponseAdmitted(response(302,base),origin),false);
});
test('release requires actual decoded annual and quarterly revenue coverage for exact issuer',()=>{
 const quarter={...row,start:'2026-07-01',end:'2026-09-30'};
 const valid={...raw,quarters:[quarter]};assert.equal(investReleaseEvidence(JSON.stringify(valid),'AAPL',now),true);
 assert.equal(investReleaseEvidence(JSON.stringify(valid),'NVDA',now),false);assert.equal(investReleaseEvidence(JSON.stringify(raw),'AAPL',now),false);assert.equal(investReleaseEvidence('not JSON','AAPL',now),false);assert.equal(investReleaseEvidence('x'.repeat(300001),'AAPL',now),false);
});
