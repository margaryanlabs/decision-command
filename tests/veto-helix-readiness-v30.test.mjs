import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {summarizeHelixReadiness} from "../src/domain/veto-helix-readiness-diagnostics.ts";

const account=(id,venue="binance",status="LIVE_APPROVED",mode="live")=>({id,venue,status,mode});
const run=(accountId,market="spot",state="RUNNING")=>({accountId,market,state,strategy:"HELIX"});

test("readiness never implies that an owner is allowed to place orders",()=>{
  const result=summarizeHelixReadiness(
    [account("a"),account("b","bybit"),account("c","okx","REVOKED")],
    [run("a"),run("b","futures"),run("c")],
    {spot:true,futures:true},true);
  assert.deepEqual(result.map(x=>x.state),
    ["ACCOUNT_CHECKS","RESEARCH_ONLY","REVOKED"]);
  assert.ok(result.every(x=>x.authorizedForLive===false));
  assert.equal(result[0].hostState,"ENABLED");
  assert.equal(result[1].hostState,"NOT_APPLICABLE");
  assert.equal(result[2].hostState,"NOT_APPLICABLE");
});

test("unknown host and missing bot record must never look READY",()=>{
  const unknown=summarizeHelixReadiness([account("d")],[],undefined,false);
  assert.equal(unknown[0].state,"UNVERIFIED");
  assert.equal(unknown[0].hostState,"NOT_APPLICABLE");
  const noRun=summarizeHelixReadiness([account("d")],[],{spot:true,futures:true},true);
  assert.equal(noRun[0].state,"NO_HELIX_RUN");
  assert.equal(noRun[0].authorizedForLive,false);
});

test("emergency overrides running state and disabled host stays disabled",()=>{
  const rows=summarizeHelixReadiness([account("a")],
    [run("a","spot","RUNNING"),run("a","spot","EMERGENCY")],
    {spot:false,futures:true},true);
  assert.equal(rows[0].state,"EMERGENCY");
  assert.equal(rows[0].runState,"EMERGENCY");
  assert.equal(rows[0].hostState,"DISABLED");
});

test("revoked and unapproved account do not gain trade capability",()=>{
  const rows=summarizeHelixReadiness([
    account("r","binance","REVOKED"),
    account("p","binance","LIVE_PENDING"),
    account("t","binance","LIVE_APPROVED","testnet"),
  ],[run("r"),run("p"),run("t")],{spot:true,futures:true},true);
  assert.equal(rows.length,2);
  assert.equal(rows[0].state,"REVOKED");
  assert.equal(rows[1].state,"ACCOUNT_CHECKS");
  assert.ok(rows.every(x=>x.authorizedForLive===false));
});

test("readiness is per account, and VETO standard bot runs are excluded",()=>{
  const rows=summarizeHelixReadiness([account("first"),account("second")],[
    {...run("first"),strategy:"VELOCITY"},
    run("second","futures","ARMED"),
  ],{spot:true,futures:false},true);
  assert.equal(rows[0].state,"NO_HELIX_RUN");
  assert.equal(rows[1].state,"ACCOUNT_CHECKS");
  assert.equal(rows[1].market,"futures");
  assert.equal(rows[1].hostState,"DISABLED");
});

test("live workspace diagnostics read existing owner-scoped APIs only",()=>{
  const pulse=readFileSync("src/components/charts/veto-helix-runtime-pulse.tsx","utf8");
  const source=readFileSync("src/domain/veto-helix-readiness-diagnostics.ts","utf8");
  const css=readFileSync("src/components/charts/veto-helix-runtime-pulse.css","utf8");
  assert.match(pulse,/summarizeHelixReadiness\(data.accounts,data.runs,data.hostDispatch,data.botAvailable\)/);
  assert.match(pulse,/request\("\?view=bots"\)/);
  assert.match(pulse,/request\("\?view=futures-ledger"\)/);
  assert.match(pulse,/request\(""/);
  assert.match(pulse,/Account.*STATUS|account\.accountStatus/);
  assert.match(pulse,/None of these statuses grants an order/);
  assert.match(source,/authorizedForLive:false/);
  assert.doesNotMatch(pulse,/execute-mainnet-pilot|action:"bot-start"|method:"POST"/);
  assert.match(css,/vhp-pulse-readiness-row/);
  assert.match(css,/@media\(max-width:590px\)/);
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
});
