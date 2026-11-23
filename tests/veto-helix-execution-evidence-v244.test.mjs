import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  parseHelixAccountEvidence,helixEvidenceAge,
} from "../src/domain/veto-helix-evidence-v244.ts";

const read=p=>readFileSync(p,"utf8");
const panel=read("src/components/charts/veto-helix-execution-evidence-v244.tsx");
const css=read("src/components/charts/veto-helix-evidence-v244.css");
const bot=read("src/components/charts/veto-live-bot-controls.tsx");
const server=read("src/lib/veto-charts-live-execution.server.ts");
const snapshotServer=read("src/lib/veto-binance-futures-fills.server.ts");
const workspace=read("src/components/charts/veto-execution-workspace.tsx");
const now=1763916000000;
const fixture=()=>({
  instrument:"BTCUSDT",observedAt:now,
  positions:[{side:"LONG",quantity:"0.1",entry:"90000",mark:"90400",unrealized:"40"}],
  conditional:[{id:"123",type:"STOP_MARKET",side:"SELL",trigger:"88000"}],
  funding:{entries:2,amounts:{USDT:"-0.34"}},
});

test("Selected account evidence only accepts source-matched, typed Binance snapshots",()=>{
  const good=parseHelixAccountEvidence(fixture(),"BTCUSDT",now);
  assert.ok(good);
  assert.equal(good.positions[0].unrealized,"40");
  assert.equal(good.funding.amounts.USDT,"-0.34");
  assert.equal(parseHelixAccountEvidence(fixture(),"ETHUSDT",now),null);
  assert.equal(parseHelixAccountEvidence({...fixture(),instrument:"ETHUSDT"},"BTCUSDT",now),null);
  assert.equal(parseHelixAccountEvidence({...fixture(),observedAt:now+130000},"BTCUSDT",now),null);
  assert.equal(parseHelixAccountEvidence({...fixture(),positions:[{...fixture().positions[0],mark:"NaN"}]},"BTCUSDT",now),null);
  assert.equal(parseHelixAccountEvidence({...fixture(),conditional:[{...fixture().conditional[0],side:"CANCEL"}]},"BTCUSDT",now),null);
  assert.equal(parseHelixAccountEvidence({...fixture(),funding:{entries:3,amounts:{USDT:"Infinity"}}},"BTCUSDT",now),null);
  assert.equal(parseHelixAccountEvidence({...fixture(),funding:undefined},"BTCUSDT",now),null);
});

test("Unknown optional Binance endpoints never become a zero funding/conditional balance",()=>{
  const unavailable=parseHelixAccountEvidence({...fixture(),conditional:null,funding:null},"BTCUSDT",now);
  assert.ok(unavailable);
  assert.equal(unavailable.conditional,null);
  assert.equal(unavailable.funding,null);
  const confirmedEmpty=parseHelixAccountEvidence({...fixture(),positions:[],conditional:[],funding:{entries:0,amounts:{}}},"BTCUSDT",now);
  assert.ok(confirmedEmpty);
  assert.equal(confirmedEmpty.positions.length,0);
  assert.equal(confirmedEmpty.funding.entries,0);
});

test("Stale reconciliation remains explicitly marked as an old observation",()=>{
  const evidence=parseHelixAccountEvidence(fixture(),"BTCUSDT",now);
  assert.equal(helixEvidenceAge(evidence,now+1000),"recent");
  assert.equal(helixEvidenceAge(evidence,now+120000),"stale");
  assert.equal(helixEvidenceAge(null,now),"unavailable");
});

test("HELIX uses existing authenticated per-owner, per-account, per-instrument read only API",()=>{
  for(const marker of [
    'key={[owner,accountId,account.venue,account.status,market,terms.base].join(":")}',
    'venue={account.venue}', 'accountStatus={account.status}',
    'new URLSearchParams({view:"futures-position",accountId,base:terms.base})',
    'api("?"+query.toString(),undefined,signal,owner)',
    '<VetoHelixExecutionEvidence',
    'market==="futures"&&<FuturesPosition',
  ]) assert.ok(bot.includes(marker),"Missing account-bounded contract: "+marker);
  assert.match(server,/readChartsFuturesPositionSnapshot\(ownerId:string,accountId:unknown,base:unknown\)/);
  assert.match(server,/const account=await readAccount\(ownerId,accountId\)/);
  assert.match(server,/account\.venue!=="binance"/);
  assert.match(snapshotServer,/readBinanceFuturesPositionSnapshot/);
  assert.match(snapshotServer,/incomeType:"FUNDING_FEE"/);
  assert.match(panel,/venue==="binance"&&market==="futures"/);
  assert.doesNotMatch(panel,/fetch\(|localStorage|method:"POST"|execute-mainnet-pilot|bot-start|Math\.random/);
});

test("Owner-wide ledger cannot impersonate selected-account execution evidence",()=>{
  assert.match(bot,/Owner-wide HELIX Futures ledger/);
  assert.match(bot,/const visible=rows\?\.filter\(r=>\(r\.strategy==="HELIX"\)===helix\)/);
  assert.match(panel,/Funding covers the account and instrument, not HELIX bot performance/);
  assert.match(panel,/No other provider's data is substituted/);
  assert.match(panel,/snapshot\.funding===null/);
  assert.match(panel,/snapshot\.conditional===null/);
  assert.match(panel,/data-freshness=\{age\}/);
  assert.match(panel,/Exchange reconciliation\. Trade controls remain in HELIX/);
  assert.match(workspace,/<VetoManagedFuturesLedger ru=\{ru\} helix=\{helix\}\/>/);
});

test("Critical Live order protection and old VETO Bots are unaffected",()=>{
  for(const marker of [
    'void act("bot-start",{consent:true,releaseId})',
    'void act("bot-pause")',
    'void act("bot-stop")',
    'void act("bot-emergency",{},true)',
    'void act("bot-reset-emergency",{settlementAcknowledged:true})',
    ':market==="futures"&&<FuturesPosition',
    '<VetoHelixOperatorPassport',
  ]) assert.ok(bot.includes(marker),"Protected runtime missing: "+marker);
  assert.match(bot,/<BotForm key=\{\[accountId,market,current\?\.revision\?\?0,helix\]\.join\(":"\)\}/);
  assert.match(bot,/<VetoHelixExecutionEvidence/);
  assert.match(bot,/account=\{activeAccount\}/);
  assert.match(bot,/!activeAccount\?<p role="status"/);
});

test("Responsive exchange evidence retains keyboard and freshness semantics",()=>{
  for(const token of ["vhx-evidence-scope","vhx-evidence-positions","vhx-evidence-details","vhx-evidence-receipt"])
    assert.ok(css.includes(token));
  for(const breakpoint of ["1050px","620px","360px"])assert.ok(css.includes(breakpoint));
  assert.match(css,/focus-visible/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(panel,/dateTime=\{new Date\(snapshot\.observedAt\)\.toISOString\(\)\}/);
  assert.match(panel,/aria-labelledby="vhx-evidence-title"/);
  assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
});
