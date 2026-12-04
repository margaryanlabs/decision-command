import test from 'node:test';
import assert from 'node:assert/strict';
import {compareAnnualPeers} from '../src/domain/veto-invest-peers.ts';
const asOf='2026-11-24';
const make=(symbol,cik,start='2025-01-01',end='2025-12-31',filed='2026-02-20')=>({issuer:{symbol,cik,name:symbol},statements:[{start,end,filed,filingUrl:'https://www.sec.gov/Archives/edgar/data/'+cik+'/123/report.htm',values:{revenue:100,operatingIncome:20,netIncome:10,assets:150,liabilities:60},freeCashFlow:15}]});
test('matched annual reports and percentage point differences',()=>{
  const a=make('AAA',1),b=make('BBB',2);b.statements[0].values.operatingIncome=30;
  const r=compareAnnualPeers(a,b,asOf);assert.equal(r.periodGapDays,0);assert.ok(Math.abs(r.rows[0].difference+10)<1e-10);assert.equal(r.rows[1].difference,0);
});
test('disclose fiscal date mismatch and reject noncomparable periods',()=>{
  const a=make('AAA',1),b=make('BBB',2,'2024-12-01','2025-11-30');assert.equal(compareAnnualPeers(a,b,asOf).periodGapDays,31);
  assert.equal(compareAnnualPeers(a,make('BBB',2,'2024-07-01','2025-06-30'),asOf),null);
  assert.equal(compareAnnualPeers(a,make('BBB',2,'2025-10-01','2025-12-31'),asOf),null);
});
test('reject lookahead, same issuer and invalid provenance',()=>{
  const a=make('AAA',1);assert.equal(compareAnnualPeers(a,make('BBB',1),asOf),null);
  assert.equal(compareAnnualPeers(a,make('BBB',2,'2025-01-01','2025-12-31','2026-12-01'),asOf),null);
  const b=make('BBB',2);b.statements[0].filingUrl='https://www.sec.gov.evil.test/Archives/edgar/data/2/report';assert.equal(compareAnnualPeers(a,b,asOf),null);
});
test('missing or invalid denominator does not become zero',()=>{
  const a=make('AAA',1),b=make('BBB',2);b.statements[0].values.revenue=0;b.statements[0].freeCashFlow=null;
  const r=compareAnnualPeers(a,b,asOf);assert.equal(r.rows[0].peer,null);assert.equal(r.rows[0].difference,null);assert.equal(r.rows[2].peer,null);assert.equal(r.rows[3].peer,.4);
});
