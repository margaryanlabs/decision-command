import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareAnnualPeers} from '../../src/domain/veto-invest-peers.ts';
import {decodeInvestFilings} from './invest-filings-mobile.mjs';
import {compareMobilePeers} from './invest-peer-view.mjs';
const now=Date.parse('2026-12-04T00:00:00Z');
function fixture(symbol,cik,start,end,values){
 const acc=String(cik).padStart(10,'0')+'-26-000001';
 return decodeInvestFilings({ok:true,issuer:{symbol,cik},sourceUrl:'https://data.sec.gov/api/xbrl/companyfacts/CIK'+String(cik).padStart(10,'0')+'.json',statements:[{start,end,filed:'2026-11-15',accession:acc,filingUrl:'https://www.sec.gov/Archives/edgar/data/'+cik+'/'+acc.replace(/-/g,'')+'/'+acc+'-index.htm',values,freeCashFlow:values.operatingCashFlow-values.capex}],quarters:[]},symbol,now);
}
const a=fixture('AAPL',320193,'2025-10-01','2026-09-30',{revenue:100,operatingIncome:20,netIncome:10,assets:150,liabilities:60,operatingCashFlow:30,capex:5});
const b=fixture('MSFT',789019,'2025-09-01','2026-08-31',{revenue:200,operatingIncome:60,netIncome:null,assets:300,liabilities:90,operatingCashFlow:40,capex:10});
test('actual SEC decoder and original peer engine agree on periods, ratios and missing values',()=>{
 const v=compareMobilePeers(a,b,now,compareAnnualPeers);assert.ok(v);assert.equal(v.periodGapDays,30);
 const m=Object.fromEntries(v.rows.map(r=>[r.metric,r]));assert.ok(Math.abs(m.operatingMargin.difference+10)<1e-9);assert.equal(m.netMargin.peer,null);assert.equal(m.netMargin.difference,null);assert.ok(Math.abs(m.freeCashFlowMargin.difference-10)<1e-9);assert.ok(Math.abs(m.liabilitiesToAssets.difference-10)<1e-9);assert.equal(v.base.filingUrl,a.annual[0].url);
});
test('original peer engine rejects period mismatch beyond 45 days and invalid filing provenance',()=>{
 const c=fixture('MSFT',789019,'2025-07-01','2026-06-30',{revenue:200,operatingCashFlow:40,capex:10});assert.equal(compareMobilePeers(a,c,now,compareAnnualPeers),null);
 assert.equal(compareMobilePeers(a,{...b,annual:[{...b.annual[0],url:'https://www.sec.gov.evil.invalid/Archives/edgar/data/789019/test'}]},now,compareAnnualPeers),null);
});
test('malformed projected receipt fails closed without throwing',()=>{
 assert.equal(compareMobilePeers(a,{...b,annual:[null]},now,compareAnnualPeers),null);
 assert.equal(compareMobilePeers(a,{...b,annual:[{...b.annual[0],values:null}]},now,compareAnnualPeers),null);
});
