import test from "node:test";
import assert from "node:assert/strict";
import {projectFinancialSec} from "../src/domain/veto-financial-sec-research.ts";
import {parseNvidiaEndMarkets, selectNvidia10Q} from "../src/domain/veto-nvidia-end-market.ts";
import {buildFinancialAnswer} from "../src/domain/veto-financial-answer.ts";
import "./veto-nvidia-margin-reconciliation.test.mjs";
const now=1796240000000,id="equity:XNAS:AAPL",hash="a".repeat(64);
const row={start:"2025-01-01",end:"2025-12-31",filed:"2026-02-01",accession:"0000000001-26-000001"};
const identity={instrumentId:id,cutoffMs:now,receiptId:hash,authorizesTrade:false,state:"OBSERVED"};
const capture={version:"invest-current-context-v1",authorizesTrade:false,archiveState:"NOT_PERSISTED",clockBasis:"CAPTURE_COMPLETION",context:{version:"financial-context-v1",authorizesTrade:false,dataState:"OBSERVED",instrument:{id,symbol:"AAPL",kind:"equity",currency:"USD"},cutoffMs:now,observation:{source:"SEC_EDGAR",observationKind:"FILING",instrumentId:id,evidenceId:hash,availableMs:now,observedMs:now}},equity:{...identity,version:"equity-research-v1",annual:[{...row,values:{revenue:100,netIncome:20},freeCashFlow:12}]},earnings:{...identity,version:"earnings-research-v1",consensus:{state:"UNAVAILABLE"},quarters:[{...row,start:"2025-10-01",revenueUsd:30,netIncomeUsd:6,dilutedEpsUsd:1.5,revenueYoy:0.1}]}};
test("existing SEC annual and earnings actuals are projected without trade or consensus claims",()=>{const a=projectFinancialSec("COMPANY_FUNDAMENTALS","AAPL",id,capture,now);assert.deepEqual(a.actuals,{revenueUsd:100,netIncomeUsd:20,freeCashFlowUsd:12});const q=projectFinancialSec("EARNINGS","AAPL",id,capture,now);assert.equal(q.actuals.dilutedEpsUsd,1.5);assert.equal(q.authorizesTrade,false);assert.equal(q.consensusAvailable,false);assert.equal(q.receiptId,hash)});
test("wrong identity, stale or future capture, and mismatched receipt are refused",()=>{assert.equal(projectFinancialSec("EARNINGS","MSFT",id,capture,now),null);assert.equal(projectFinancialSec("EARNINGS","AAPL",id,capture,now-1),null);assert.equal(projectFinancialSec("EARNINGS","AAPL",id,capture,now+3600001),null);assert.equal(projectFinancialSec("EARNINGS","AAPL",id,{...capture,earnings:{...capture.earnings,receiptId:"b".repeat(64)}},now),null)});
test("filings after cutoff, missing data, unsupported task, and unsafe consensus fail closed",()=>{assert.equal(projectFinancialSec("COMPANY_FUNDAMENTALS","AAPL",id,{...capture,equity:{...capture.equity,annual:[{...capture.equity.annual[0],filed:"2027-01-01"}]}},now),null);assert.equal(projectFinancialSec("EARNINGS","AAPL",id,null,now),null);assert.equal(projectFinancialSec("VALUATION","AAPL",id,capture,now),null);assert.equal(projectFinancialSec("EARNINGS","AAPL",id,{...capture,earnings:{...capture.earnings,consensus:{state:"OBSERVED"}}},now),null)});

// Numeric fixture transcribed from SEC 0001045810-25-000116, note 13.
const nvda = {accession:"0001045810-25-000116", start:"2025-01-27", end:"2025-04-27",
 filed:"2025-05-28", revenueUsd:44_062_000_000};
const host = "https://www.sec.gov/Archives/edgar/data/1045810/";
const filedAt = "2025-05-28T20:32:57.000Z";
const captured = Date.parse("2025-05-29T00:15:00.000Z");
const nvdaId = "equity:XNAS:NVDA";
const submission = {
 cik:"0001045810", filings:{recent:{
  accessionNumber:[nvda.accession], form:["10-Q"], reportDate:[nvda.end], filingDate:[nvda.filed],
  acceptanceDateTime:[filedAt], primaryDocument:["nvda-20250427.htm"],
 }},
};
const htmlRow = (...cells) => "<tr>"+cells.map(cell=>"<td>"+cell+"</td>").join("")+"</tr>";
function table(dates, values) {
 return "<table>"+htmlRow("","Three Months Ended",...(dates.length===4?["Nine Months Ended"]:[]))
  +htmlRow("",...dates)+htmlRow("","(In&nbsp;millions)")+htmlRow("<b>Revenue by End Market:</b>")
  +values.map(([label,...digits])=>htmlRow(label,...digits.flatMap(digit=>["$","<ix:nonfraction><span>"+digit+"</span></ix:nonfraction>","&nbsp;"]))).join("")
  +"</table>";
}
const values=[
 ["Data Center","39,112","22,563"],["Compute","34,155","19,392"],["Networking","4,957","3,171"],
 ["Total revenue","44,062","26,044"],
];
const exactTable=table(["Apr 27, 2025","Apr 28, 2024"],values);

test("NVIDIA 10-Q current and comparable Data Center amounts match EDGAR and cross-foot",()=>{
 const data=parseNvidiaEndMarkets(exactTable,nvda);
 assert.deepEqual(data.current,{end:"2025-04-27",dataCenterRevenueUsd:39_112_000_000,
  computeRevenueUsd:34_155_000_000,networkingRevenueUsd:4_957_000_000,consolidatedRevenueUsd:44_062_000_000});
 assert.equal(data.prior.dataCenterRevenueUsd,22_563_000_000);
 assert.equal(data.prior.end,"2024-04-28");
});

test("quarter columns are used when year-to-date columns share the same end dates",()=>{
 const ytd=table(["Oct 26, 2025","Oct 27, 2024","Oct 26, 2025","Oct 27, 2024"],[
  ["Data Center","51,215","30,771","131,423","79,606"],
  ["Compute","43,028","27,644","111,027","69,640"],
  ["Networking","8,187","3,127","20,396","9,966"],
  ["Total revenue","57,006","35,082","147,811","91,166"],
 ]);
 const data=parseNvidiaEndMarkets(ytd,{...nvda,end:"2025-10-26",revenueUsd:57_006_000_000});
 assert.equal(data.current.dataCenterRevenueUsd,51_215_000_000);
 assert.equal(data.prior.dataCenterRevenueUsd,30_771_000_000);
});

test("missing, conflicting, relabeled and differently denominated 10-Q tables fail closed",()=>{
 for(const html of [
  exactTable+exactTable, exactTable.replace("4,957","4,958"),
  exactTable.replace("44,062","44,061"), exactTable.replace("Apr 28, 2024","Apr 31, 2024"),
  exactTable.replace("Data Center","Compute &amp; Networking"), exactTable.replace("millions","thousands"),
  exactTable.replace("Three Months Ended","Six Months Ended"), exactTable.replace("Apr 27, 2025","Jul 27, 2025"),
 ]) assert.equal(parseNvidiaEndMarkets(html,nvda),null);
});

test("the archive URL is bound to the issuer, accession, period and accepted 10-Q",()=>{
 const filing=selectNvidia10Q(submission,nvda,captured);
 assert.deepEqual(filing,{sourceUrl:host+"000104581025000116/nvda-20250427.htm",acceptedMs:Date.parse(filedAt)});
 assert.equal(selectNvidia10Q(submission,nvda,Date.parse(filedAt)-1),null);
 assert.equal(selectNvidia10Q({...submission,cik:"320193"},nvda,captured),null);
 for(const changes of [{form:["8-K"]},{reportDate:["2025-07-27"]},{primaryDocument:["../nvda-20250427.htm"]},
  {acceptanceDateTime:["2025-05-28T20:32:57"]},{accessionNumber:["0001045810-25-000115"]}]){
  assert.equal(selectNvidia10Q({...submission,filings:{recent:{...submission.filings.recent,...changes}}},nvda,captured),null);
 }
 const amended=structuredClone(submission);
 Object.values(amended.filings.recent).forEach(column=>column.push(column[0]));
 amended.filings.recent.accessionNumber[1]="0001045810-25-000117";
 amended.filings.recent.form[1]="10-Q/A";
 assert.equal(selectNvidia10Q(amended,nvda,captured),null);
});

test("the earnings answer preserves the GAAP basis and attaches separate SEC filing evidence",()=>{
 const filing=selectNvidia10Q(submission,nvda,captured);
 const supplemental={...parseNvidiaEndMarkets(exactTable,nvda),...filing,
  accession:nvda.accession,filed:nvda.filed,captureMs:captured+1,rawSha256:"b".repeat(64),receiptId:"c".repeat(64)};
 const candidate={
  ...capture,context:{...capture.context,instrument:{...capture.context.instrument,id:nvdaId,symbol:"NVDA"},
   cutoffMs:captured,observation:{...capture.context.observation,instrumentId:nvdaId,availableMs:captured,observedMs:captured}},
  equity:{...capture.equity,instrumentId:nvdaId,cutoffMs:captured},
  earnings:{...capture.earnings,instrumentId:nvdaId,cutoffMs:captured,quarters:[{
   ...nvda,netIncomeUsd:18_775_000_000,dilutedEpsUsd:0.76,revenueYoy:.69,grossMarginGaap:26_668/44_062,
  }]},nvidiaEndMarkets:supplemental,
 };
 const scope={task:"EARNINGS",symbol:"NVDA",instrumentId:nvdaId};
 const projected=projectFinancialSec(scope.task,scope.symbol,scope.instrumentId,candidate,captured+1);
 const answer=buildFinancialAnswer(scope,projected,captured+1);
 const margin=answer.facts.find(f=>f.metric==="GROSS_MARGIN_GAAP");
 assert.equal((margin.value*100).toFixed(1),"60.5");
 const center=answer.facts.find(f=>f.metric==="DATA_CENTER_REVENUE"&&f.window==="QUARTER");
 assert.equal(center.value,39_112_000_000);
 assert.equal(center.filingEvidence.sourceUrl,filing.sourceUrl);
 assert.equal(center.filingEvidence.acceptedMs,Date.parse(filedAt));
 assert.equal(center.filingEvidence.captureMs,captured+1);
 assert.notEqual(center.filingEvidence.receiptId,answer.evidence.receiptId);
 assert.equal(answer.facts.find(f=>f.metric==="DATA_CENTER_REVENUE_YOY").value,39_112/22_563-1);
 assert.equal(projectFinancialSec(scope.task,scope.symbol,scope.instrumentId,candidate,captured).nvidiaEndMarkets,undefined);
 const tampered={...projected,nvidiaEndMarkets:{...supplemental,sourceUrl:"https://www.sec.gov/edgar/search/"}};
 assert.ok(buildFinancialAnswer(scope,tampered,captured+1).missing.includes("DATA_CENTER_REVENUE"));
});
