import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pilotHandoff,pilotSymbol} from "../src/domain/veto-ai-workspace.ts";

const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
const route = read("src/routes/_shell.ai.tsx");
const dialogue = read("src/components/ai/veto-ai-dialogue.tsx");

// Source contract only. Auth-event timing and actual account isolation require
// the existing authenticated browser harness and a real QA gateway.
test("commercial AI entry uses the same dialogue and preserves noncommercial fallback",()=>{
 assert.ok(route.includes("if(chartsProductSite) return <VetoAiDialogue"));
 assert.ok(route.indexOf("if(chartsProductSite)") < route.indexOf("if(synapseUiEnabled)"));
 assert.ok(route.includes("return <GroundedAssistant"));
});
test("handoff requires explicit user interaction and authorization",()=>{
 assert.ok(route.includes("handoffQuestion:q"));
 assert.ok(dialogue.includes('access==="authorized"&&!busy&&!draft.trim()&&turns.length===0&&handoffQuestion&&prepareQuestion(handoffQuestion)'));
 assert.ok(dialogue.includes("onClick={()=>{setDraft(handoffQuestion.trim());composerInput.current?.focus();}}"));
 assert.ok(!dialogue.includes("ask(handoffQuestion"));
});
test("identical pending session does not reset access deadline",()=>{
 const guard=dialogue.indexOf("checkingSession?.actor===session.user.id&&checkingSession.token===session.access_token)return");
 const restart=dialogue.indexOf("check?.abort();check=null;checkingSession=null;");
 assert.ok(guard>=0 && restart>guard);
 assert.ok(dialogue.includes('checkingSession=null;controller.abort();token.current=null;clear();setAccess("unavailable");'));
});
test("account change and uncertain persisted writes remain fail closed",()=>{
 assert.ok(dialogue.includes("if(next!==actor.current){clear();actor.current=next;}"));
 assert.ok(dialogue.includes('access!=="authorized"||!token.current)return;'));
 assert.ok(dialogue.includes("setArchiveUncertain(true)"));
 assert.ok(dialogue.includes("if(persistent)setHistoryError(true)"));
});

test("embedded AI preserves only admitted pilot asset handoff",()=>{
 assert.ok(route.includes('symbol: pilotHandoff(search["symbol"])'));
 assert.ok(route.includes('const asset = pilotSymbol(symbol);'));
 assert.ok(route.includes('key={asset} ru={locale==="ru"} initialAsset={asset} embedded'));
 assert.ok(!route.includes('initialAsset="BTCUSDT"'));
});
test("public AI no longer promotes frozen Invest",()=>{
 assert.ok(!dialogue.includes('localizedPublicHref("/invest",locale)'));
 assert.ok(dialogue.includes('localizedPublicHref("/veto-charts",locale)'));
 assert.ok(dialogue.includes('localizedPublicHref("/eye-lite",locale)'));
});

test("unsupported explicit instrument never becomes an automatic BTC research session",()=>{
 const standalone=read("src/routes/veto-ai.tsx");
 assert.ok(route.indexOf('if(chartsProductSite && symbol==="unsupported")')<route.indexOf('if(chartsProductSite) return <VetoAiDialogue'));
 assert.ok(standalone.includes('symbol:pilotHandoff(search["symbol"])'));
 assert.ok(standalone.indexOf('if(symbol==="unsupported")return <UnsupportedPilotHandoff')<standalone.indexOf('const asset=pilotSymbol(symbol)'));
 const notice=dialogue.slice(dialogue.indexOf("export function UnsupportedPilotHandoff"),dialogue.indexOf("export function VetoAiDialogue"));
 assert.ok(notice.includes("dialogueAuthReturnPath(asset,locale)"));
 assert.ok(!notice.includes("handoffQuestion"));
 assert.ok(!notice.includes("fetch("));
});

test("pilot handoff admits only exact public asset aliases",()=>{
 const cases=[[undefined,undefined],["BTC","BTC"],["BTCUSDT","BTC"],["ETH","ETH"],["ETHUSDT","ETH"],["SOL","SOL"],["SOLUSDT","SOL"],["AAPL","unsupported"],["EUR/USD","unsupported"],["","unsupported"],[null,"unsupported"],[123,"unsupported"],[["BTC"],"unsupported"],[{symbol:"BTC"},"unsupported"],["btc","unsupported"],[" BTC","unsupported"],["unsupported","unsupported"]];
 for(const [value,expected] of cases){
  assert.equal(pilotHandoff(value),expected);
  if(expected&&expected!=="unsupported")assert.equal(pilotSymbol(expected),expected+"USDT");
 }
});
