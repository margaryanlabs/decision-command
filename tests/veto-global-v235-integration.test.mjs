import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("source-bound Markets race fix survives integration and Treasury entry exists",()=>{
 const c=read("src/components/markets/veto-multi-asset-research.tsx");
 assert.match(c,/const requestUrl=/);
 assert.match(c,/result\?\.url===requestUrl/);
 assert.match(c,/\/api\/charts-public-crypto/);
 assert.match(c,/\/treasury-rates/);
 assert.match(c,/\/world-macro/);
});
test("World Macro locale formatting, calendar alignment and Treasury navigation survive",()=>{
 const c=read("src/routes/_shell.world-macro.tsx");
 assert.match(c,/const num=new Intl\.NumberFormat\(locale/);
 assert.match(c,/compareWorldMacroSeries/);
 assert.match(c,/\/treasury-rates/);
});
test("Treasury and SEC Invest are independent GET-only research interfaces",()=>{
 const treasury=read("src/routes/api.charts-us-treasury-rates.ts");
 const issuer=read("src/routes/api.charts-sec-issuers.ts");
 const statements=read("src/lib/veto-invest-filings.server.ts");
 assert.match(treasury,/GET:/);
 assert.match(issuer,/GET:/);
 assert.doesNotMatch(treasury+issuer,/POST:|executeOrder|sendOrder/);
 assert.match(statements,/loadSecIssuers/);
 // Preserve the issuer-bound SEC parser contract after the V3 refactor:
 // parse the source exactly once and use the resolved CIK, not a browser claim.
 assert.match(statements,/const cik = issuer\.cik;/);
 assert.match(statements,/const payload:unknown=JSON\.parse\(content\);/);
 assert.match(statements,/financialResearch\(payload, cik, asOf\)/);
 assert.match(statements,/readSecText\(sourceUrl, userAgent, "application\/json", MAX_BYTES\)/);
 // V3 private capture must not become part of the legacy public response.
 assert.match(statements,/return \{ok:true as const,issuer:result\.issuer,sourceUrl:result\.sourceUrl,\.\.\.result\.research\};/);
});
