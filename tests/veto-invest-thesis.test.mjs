import test from 'node:test';
import assert from 'node:assert/strict';
import {appendThesisRevision,exportThesisHistory} from '../src/domain/veto-invest-thesis.ts';
const evidence={symbol:'AAPL',cik:320193,periodEnd:'2025-09-30',filed:'2025-11-01',filingUrl:'https://www.sec.gov/Archives/edgar/data/320193/123/report.htm'};
const draft={hypothesis:'Growth',support:'Cash generation',counterevidence:'Demand risk',invalidation:'Negative cash flow'};
const now='2026-11-24T04:00:00.000Z';
test('version history retains earlier drafts and source',()=>{
  const a=appendThesisRevision([],evidence,draft,now);const b=appendThesisRevision(a,evidence,{...draft,hypothesis:'Slower growth'},now);
  assert.equal(a.length,1);assert.equal(b.length,2);assert.equal(b[0].draft.hypothesis,'Growth');assert.equal(b[1].version,2);assert.equal(JSON.parse(exportThesisHistory(b)).revisions.length,2);
});
test('require falsification, counterevidence, and bounded input',()=>{
  assert.equal(appendThesisRevision([],evidence,{...draft,counterevidence:' '},now),null);
  assert.equal(appendThesisRevision([],evidence,{...draft,invalidation:''},now),null);
  assert.equal(appendThesisRevision([],evidence,{...draft,support:'a'.repeat(2001)},now),null);
});
test('reject wrong issuer path, future filings, and duplicate revisions',()=>{
  const a=appendThesisRevision([],evidence,draft,now);assert.equal(appendThesisRevision(a,evidence,draft,now),null);
  assert.equal(appendThesisRevision([], {...evidence,cik:42},draft,now),null);
  assert.equal(appendThesisRevision([], {...evidence,filed:'2027-01-01'},draft,now),null);
  assert.equal(appendThesisRevision(a,{...evidence,symbol:'OTHER'}, {...draft,support:'new'},now),null);
});
