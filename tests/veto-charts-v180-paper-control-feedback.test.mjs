import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {formatV180PaperControlError} from
 "../src/domain/veto-charts-v180-paper-control-feedback.ts";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("Free trial exhausted copy is honest about virtual positions and Pro",()=>{
 const ru=formatV180PaperControlError("FREE_PAPER_TRIAL_EXHAUSTED","ru");
 const en=formatV180PaperControlError('rpc failed: FREE_PAPER_TRIAL_EXHAUSTED',"en");
 assert.match(ru,/Три бесплатные виртуальные сделки/);
 assert.match(ru,/Pro/);
 assert.match(ru,/не подтверждено/);
 assert.match(en,/three free virtual trades/);
 assert.match(en,/fresh quote/);
});
test("one active Free Paper agent is not confused with three total Pro agents",()=>{
 assert.match(formatV180PaperControlError("FREE_ONE_ACTIVE_AGENT","ru"),/один личный Paper Bot/);
 assert.match(formatV180PaperControlError("MAX_THREE_ACTIVE_AGENTS","en"),/three simultaneously running/);
});
test("virtual capital cap is not described as an investment or wallet deposit",()=>{
 const en=formatV180PaperControlError("FREE_VIRTUAL_CAPITAL_LIMIT","en");
 assert.match(en,/\$1,000/);assert.match(en,/No real money/);
 const ru=formatV180PaperControlError("INVALID_VIRTUAL_CAPITAL","ru");
 assert.match(ru,/виртуальный баланс/);
});
test("risk-halted position copy never claims a protective CLOSE happened",()=>{
 const ru=formatV180PaperControlError("RISK_HALT_REQUIRES_REVIEW","ru");
 const en=formatV180PaperControlError("RISK_HALT_REQUIRES_REVIEW","en");
 assert.match(ru,/не.*исполненным заранее/);
 assert.match(en,/must not be claimed/);
});
test("error parser requires proper RPC code boundaries, not arbitrary substring",()=>{
 for(const value of ["PREFIX_FREE_PAPER_TRIAL_EXHAUSTED","FREE_PAPER_TRIAL_EXHAUSTED_EXTRA","abc","",null,undefined,{}]){
  assert.match(formatV180PaperControlError(value,"en"),/could not be confirmed/);
 }
 assert.match(formatV180PaperControlError("ERROR: FREE_ONE_ACTIVE_AGENT\nCONTEXT:", "en"),/one personal Paper Bot/);
});
test("unknown backend errors are not dumped to clients or mistaken for paid success",()=>{
 const leak="password=FAKE rpc error";
 const text=formatV180PaperControlError(leak,"en");
 assert.doesNotMatch(text,/password=|FAKE/);
 assert.match(text,/could not be confirmed/);
});
test("only Paper control error path is replaced; worker and auth remain unchanged",()=>{
 const ui=read("../src/components/charts/veto-auto-paper-live.tsx");
 assert.match(ui,/formatV180PaperControlError\(e instanceof Error\?e\.message:e,ru\?"ru":"en"\)/);
 assert.match(ui,/supabase\.rpc\("veto_chart_paper_control"/);
 assert.match(ui,/data-v175-ledger-mismatch/);
});
test("this UI cannot authorize paid access, which remains in the SQL proposal",()=>{
 const source=read("../src/domain/veto-charts-v180-paper-control-feedback.ts");
 const sql=read("../docs/charts-release/sql-proposals/V180_PAPER_FREE_TRIAL_PRO_GUARD_STAGING_ONLY.sql");
 assert.doesNotMatch(source,/supabase\.rpc\(|localStorage|service_role|setMembership/);
 assert.match(sql,/FREE_PAPER_TRIAL_EXHAUSTED/);
 assert.match(sql,/FREE_VIRTUAL_CAPITAL_LIMIT/);
 assert.match(sql,/FREE_ONE_ACTIVE_AGENT/);
});
