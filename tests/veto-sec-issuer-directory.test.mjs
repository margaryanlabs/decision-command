import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  parseSecIssuerDirectory,findSecIssuer,searchSecIssuers,validSecTicker,
} from "../src/domain/veto-sec-issuer-directory.ts";
import {annualStatements} from "../src/domain/veto-invest-filings.ts";

const source={
  0:{cik_str:320193,ticker:"AAPL",title:"Apple Inc."},
  1:{cik_str:789019,ticker:"MSFT",title:"Microsoft Corporation"},
  2:{cik_str:1318605,ticker:"TSLA",title:"Tesla, Inc."},
  3:{cik_str:19617,ticker:"JPM",title:"JPMorgan Chase & Co"},
  4:{cik_str:1067983,ticker:"BRK-B",title:"Berkshire Hathaway Inc."},
};
test("dynamic SEC index is not limited to Apple Microsoft Nvidia",()=>{
  const names=parseSecIssuerDirectory(source);
  assert.equal(names.length,5);
  assert.equal(findSecIssuer(names,"TSLA")?.cik,1318605);
  assert.equal(findSecIssuer(names,"JPM")?.cik,19617);
  assert.equal(findSecIssuer(names,"BRK-B")?.cik,1067983);
  assert.equal(findSecIssuer(names,"TSLAUSDT"),null);
  assert.equal(validSecTicker("../../secrets"),false);
  assert.ok(searchSecIssuers(names,"tesla").some(row=>row.symbol==="TSLA"));
  assert.equal(searchSecIssuers(names,"TSLA")[0]?.symbol,"TSLA");
});
test("ticker collisions with different CIKs are excluded, never arbitrarily chosen",()=>{
  const rows=parseSecIssuerDirectory({...source,
    5:{cik_str:999999,ticker:"TSLA",title:"Imposter Corporation"}});
  assert.equal(findSecIssuer(rows,"TSLA"),null);
  assert.ok(findSecIssuer(rows,"AAPL"));
});
test("empty, ambiguous schema and overlong symbols fail safe",()=>{
  assert.throws(()=>parseSecIssuerDirectory([]),/SEC_TICKER_DIRECTORY_INVALID/);
  assert.throws(()=>parseSecIssuerDirectory({}),/SEC_TICKER_DIRECTORY_INVALID/);
  assert.throws(()=>parseSecIssuerDirectory({xyz:source[0]}),/SEC_TICKER_DIRECTORY_INVALID/);
  const rows=parseSecIssuerDirectory({...source,5:{cik_str:5555,ticker:"../../etc",title:"Bad"}});
  assert.equal(rows.length,5);
});
test("existing financial statement engine strictly rejects a mismatched dynamic CIK",()=>{
  const sourceFacts={cik:320193,facts:{"us-gaap":{
    Revenues:{units:{USD:[{start:"2024-09-29",end:"2025-09-27",
      val:100,accn:"0000320193-25-000079",filed:"2025-10-30",form:"10-K"}]}},
  }}};
  assert.throws(()=>annualStatements(sourceFacts,1318605,"2026-11-23"),/FILING_IDENTITY_UNVERIFIED/);
  assert.equal(annualStatements(sourceFacts,320193,"2026-11-23").length,1);
});
test("SEC issuer directory is official server-side, read-only and wired into existing Invest",()=>{
  const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const server=read("src/lib/veto-sec-issuer-directory.server.ts");
  const api=read("src/routes/api.charts-sec-issuers.ts");
  const filings=read("src/lib/veto-invest-filings.server.ts");
  const invest=read("src/routes/_shell.invest.tsx");
  assert.match(server,/https:\/\/www\.sec\.gov\/files\/company_tickers\.json/);
  assert.match(server,/secUserAgent/);
  assert.match(api,/GET:/);
  assert.doesNotMatch(api,/POST:|sendOrder|createTrade|privateKey/);
  assert.match(filings,/loadSecIssuers/);
  assert.match(filings,/const cik = issuer\.cik;/);
  assert.match(filings,/const payload:unknown=JSON\.parse\(content\);/);
  assert.match(filings,/financialResearch\(payload, cik, asOf\)/);
  assert.match(filings,/readSecText\(sourceUrl, userAgent, "application\/json", MAX_BYTES\)/);
  assert.match(filings,/return \{ok:true as const,issuer:result\.issuer,sourceUrl:result\.sourceUrl,\.\.\.result\.research\};/);
  assert.match(invest,/api\/charts-sec-issuers/);
  assert.match(invest,/api\/charts-invest-filings/);
  assert.match(invest,/VetoInvestValuation/);
});
