import test from "node:test";
import assert from "node:assert/strict";
import {
  nvidiaCfoExhibitUrl, parseNvidiaMarginReconciliation, selectNvidiaEarnings8K, validNvidiaMarginEvidence,
} from "../src/domain/veto-nvidia-margin-reconciliation.ts";
import { buildFinancialAnswer } from "../src/domain/veto-financial-answer.ts";

// Numeric tables transcribed from SEC EX-99.2 for FY26 Q1 and FY27 Q3.
const releaseAccession = "0001045810-25-000115";
const quarter = {
  accession:"0001045810-25-000116", end:"2025-04-27", filed:"2025-05-28",
  revenueUsd:44_062_000_000, grossProfitUsd:26_668_000_000,
};
const accepted = "2025-05-28T20:21:30.000Z";
const now = Date.parse("2025-05-29T10:00:00Z");
const base = "https://www.sec.gov/Archives/edgar/data/1045810/000104581025000115/";
const exhibit = "q1fy26cfocommentary.htm";
const submissions = { cik:"0001045810", filings:{recent:{
  accessionNumber:[releaseAccession,quarter.accession], form:["8-K","10-Q"], items:["2.02,9.01",""],
  filingDate:[quarter.filed,quarter.filed], reportDate:[quarter.filed,quarter.end],
  primaryDocument:["nvda-20250528.htm","nvda-20250427.htm"],
  acceptanceDateTime:[accepted,"2025-05-28T20:32:57.000Z"],
}}};
const row = (...cells) => "<tr>"+cells.map(cell=>"<td>"+cell+"</td>").join("")+"</tr>";
const table = (...rows) => "<table>"+rows.join("")+"</table>";
const index = href => table(row("3","EX-99.2",'<a href="'+href+'">CFO Commentary</a>',"EX-99.2","200372"));
const bridgeRows = values => values.map(([label,...cells]) => row(label,...cells.flatMap(
  cell => label.toLowerCase().includes("margin") ? [cell," % "] : ["$",cell],
)));
const main = table(row("RECONCILIATION OF GAAP TO NON-GAAP FINANCIAL MEASURES"),
  row("(In millions, except per share data)"),row("","Three Months Ended"),
  row("","April 27,","January 26,","April 28,"),row("","2025","2025","2024"),
  ...bridgeRows([
    ["GAAP cost of revenue","17,394","10,608","5,638"],
    ["GAAP gross profit","26,668","28,723","20,406"],["GAAP gross margin","60.5","73.0","78.4"],
    ["Non-GAAP cost of revenue","17,204","10,437","5,484"],
    ["Non-GAAP gross profit","26,858","28,894","20,560"],["Non-GAAP gross margin","61.0","73.5","78.9"],
  ]),
);
const h20 = table(row("","Three Months Ended"),row("","April 27,"),row("","2025"),
  ...bridgeRows([
    ["GAAP gross profit","26,668"],["GAAP gross margin","60.5"],
    ["Stock-based compensation expense, acquisition-related costs, and other costs","190"],
    ["H20 excess inventory and purchase obligation charges","4,538"],
    ["Non-GAAP gross profit (as adjusted to exclude H20 excess inventory and purchase obligation charges)","31,396"],
    ["Non-GAAP gross margin (as adjusted to exclude H20 excess inventory and purchase obligation charges)","71.3"],
  ]),
);

test("selects the accepted Item 2.02 release for the same issuer and bound filing date", () => {
  assert.deepEqual(selectNvidiaEarnings8K(submissions,quarter,now),{
    accession:releaseAccession,filed:quarter.filed,acceptedMs:Date.parse(accepted),indexUrl:base+releaseAccession+"-index.htm",
  });
  assert.equal(selectNvidiaEarnings8K(submissions,quarter,Date.parse(accepted)-1),null);
  assert.equal(selectNvidiaEarnings8K({...submissions,cik:"320193"},quarter,now),null);
  assert.equal(selectNvidiaEarnings8K(submissions,{...quarter,filed:"2025-06-02"},now),null);
  const withoutItem = structuredClone(submissions);
  withoutItem.filings.recent.items[0]="9.01";
  assert.equal(selectNvidiaEarnings8K(withoutItem,quarter,now),null);
  const conflicting = structuredClone(submissions);
  for(const column of Object.values(conflicting.filings.recent)) column.push(column[0]);
  conflicting.filings.recent.accessionNumber[2]="0001045810-25-000114";
  assert.equal(selectNvidiaEarnings8K(conflicting,quarter,now),null);
  conflicting.filings.recent.form[2]="8-K/A";
  assert.equal(selectNvidiaEarnings8K(conflicting,quarter,now),null);
});

test("CFO exhibit must be numbered 99.2 and hosted under the selected SEC accession", () => {
  assert.equal(nvidiaCfoExhibitUrl(index(exhibit),releaseAccession),base+exhibit);
  assert.equal(nvidiaCfoExhibitUrl(index(new URL(base+exhibit).pathname),releaseAccession),base+exhibit);
  for(const html of [
    index(exhibit)+index(exhibit), index("../"+exhibit), index("https://example.test/"+exhibit),
    index(exhibit+"?x=1"), index("q1fy26pr.htm"),
    index(base.replace("000115","000116")+exhibit), index(exhibit).replaceAll("EX-99.2","EX-99.1"),
  ]) assert.equal(nvidiaCfoExhibitUrl(html,releaseAccession),null);
});

test("reconciles 61.0% non-GAAP and separately bridges the 4.538 billion H20 charge to 71.3%", () => {
  assert.deepEqual(parseNvidiaMarginReconciliation(main+h20,quarter),{
    grossProfitGaapUsd:26_668_000_000,grossProfitNonGaapUsd:26_858_000_000,grossMarginNonGaapTenthsPct:610,
    h20:{chargeUsd:4_538_000_000,grossProfitExH20Usd:31_396_000_000,grossMarginExH20TenthsPct:713},
  });
  for(const bad of [h20.replace("4,538","4,539"),h20.replace("71.3","71.4"),h20+h20]) {
    const result=parseNvidiaMarginReconciliation(main+bad,quarter);
    assert.equal(result.grossMarginNonGaapTenthsPct,610);
    assert.equal(result.h20,null);
  }
});

test("rejects mismatched gross profit, quarter, scale, arithmetic, and ambiguous reconciliations", () => {
  for(const html of [
    main+main,main.replace("26,668","26,667"),main.replace("17,204","17,205"),
    main.replace("millions","thousands"),main.replace("April 27,","April 28,"),main.replace("61.0","71.3"),
  ]) assert.equal(parseNvidiaMarginReconciliation(html,quarter),null);
  assert.equal(parseNvidiaMarginReconciliation(main,{...quarter,grossProfitUsd:null}),null);
  assert.equal(parseNvidiaMarginReconciliation(h20,quarter),null);
});

test("uses the current-quarter column even when a later YTD column has the same end date", () => {
  const q3=table(row("($ In millions, except per share data)"),row("","Three Months Ended","Nine Months Ended"),
    row("","October 25,","July 26,","October 26,","October 25,","October 26,"),
    row("","2026","2026","2025","2026","2025"),
    ...bridgeRows([
      ["GAAP cost of revenue","29,168","24,079","15,157","73,705","45,441"],
      ["GAAP gross profit","86,676","72,142","41,849","219,976","102,370"],
      ["GAAP gross margin","74.8","75.0","73.4","74.9","69.3"],
      ["Non-GAAP cost of revenue","29,120","24,033","15,109","73,536","45,218"],
      ["Non-GAAP gross profit","86,724","72,188","41,897","220,145","102,593"],
      ["Non-GAAP gross margin*","74.9","75.0","73.5","75.0","69.4"],
    ]),
  );
  const result=parseNvidiaMarginReconciliation(q3,{
    ...quarter,end:"2026-10-25",revenueUsd:115_844_000_000,grossProfitUsd:86_676_000_000,
  });
  assert.deepEqual(result,{
    grossProfitGaapUsd:86_676_000_000,grossProfitNonGaapUsd:86_724_000_000,
    grossMarginNonGaapTenthsPct:749,h20:null,
  });
});

const proof = {
  ...parseNvidiaMarginReconciliation(main+h20,quarter),accession:releaseAccession,
  quarterAccession:quarter.accession,end:quarter.end,filed:quarter.filed,sourceUrl:base+exhibit,
  acceptedMs:Date.parse(accepted),captureMs:now,receiptId:"a".repeat(64),rawSha256:"b".repeat(64),
};
const scope={symbol:"NVDA",instrumentId:"equity:XNAS:NVDA",task:"EARNINGS"};
const raw={
  ...scope,version:"financial-sec-research-v1",period:"QUARTER",start:"2025-01-27",
  end:quarter.end,filed:quarter.filed,accession:quarter.accession,source:"SEC_EDGAR",currency:"USD",
  captureMs:now,receiptId:"c".repeat(64),archiveState:"NOT_PERSISTED",authorizesTrade:false,consensusAvailable:false,
  actuals:{revenueUsd:quarter.revenueUsd,grossProfitUsd:quarter.grossProfitUsd,
    netIncomeUsd:null,dilutedEpsUsd:null,revenueYoy:null,grossMarginGaap:quarter.grossProfitUsd/quarter.revenueUsd},
};

test("earnings answer keeps 10-Q GAAP, 8-K non-GAAP, and H20-adjusted facts separately cited", () => {
  const result=buildFinancialAnswer(scope,{...raw,nvidiaMargin:proof},now);
  const fact = name => result.facts.find(row => row.metric === name);
  assert.equal((fact("GROSS_MARGIN_GAAP").value*100).toFixed(1),"60.5");
  assert.equal(fact("GROSS_MARGIN_GAAP").filingEvidence,undefined);
  assert.equal(fact("GROSS_MARGIN_NON_GAAP").value,0.61);
  assert.equal(fact("GROSS_MARGIN_NON_GAAP_EX_H20").value,0.713);
  assert.equal(fact("H20_INVENTORY_AND_PURCHASE_OBLIGATION_CHARGE").value,4_538_000_000);
  assert.equal(fact("GROSS_MARGIN_NON_GAAP_EX_H20").filingEvidence.accession,releaseAccession);
  assert.equal(fact("GROSS_MARGIN_NON_GAAP_EX_H20").filingEvidence.sourceUrl,base+exhibit);
  assert.equal(result.evidence.period.accession,quarter.accession);
});

test("future, cross-quarter, and tampered reconciliation receipts leave GAAP answers available", () => {
  for(const change of [
    {captureMs:now+1},{acceptedMs:now+1},{quarterAccession:releaseAccession},{filed:"2025-06-01"},
    {sourceUrl:base.replace("000115","000116")+exhibit},
    {grossProfitGaapUsd:26_667_000_000},{grossMarginNonGaapTenthsPct:713},
    {h20:{...proof.h20,chargeUsd:4_539_000_000}},
  ]){
    const receipt={...proof,...change};
    assert.equal(validNvidiaMarginEvidence(receipt,quarter,now),false);
    const result=buildFinancialAnswer(scope,{...raw,nvidiaMargin:receipt},now);
    assert.ok(result.missing.includes("GROSS_MARGIN_NON_GAAP"));
    assert.ok(result.facts.some(row=>row.metric==="GROSS_MARGIN_GAAP"));
  }
});
