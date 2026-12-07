import test from "node:test";
import assert from "node:assert/strict";
import {chartAiAssetHref,decisionAiAssetHref,decisionAiNavigationAvailable,dialogueAuthReturnPath} from "../src/domain/veto-pcc-ai-handoff.ts";

test("chart handoff retains the exact admitted public asset and locale",()=>{
 for(const symbol of ["BTC","ETH","SOL"])for(const locale of ["en","ru"]){
  const expected="/veto-ai?symbol="+symbol+(locale==="ru"?"&lang=ru":"");
  assert.equal(chartAiAssetHref(symbol,locale),expected);
  assert.equal(decisionAiAssetHref(symbol,locale),expected);
 }
});
test("unknown chart identifiers never leak into the handoff or default to BTC",()=>{
 for(const symbol of [undefined,null,0,{},["BTC"],"BTCUSDT","AAPL","EUR/USD","BINANCE:SPOT:BTCUSDT","BINANCE:USDM:ETHUSDT","BTC&owner=private","//example.invalid","btc"," BTC",""]){
  assert.equal(chartAiAssetHref(symbol,"en"),"/veto-ai?symbol=unsupported");
  assert.equal(chartAiAssetHref(symbol,"ru"),"/veto-ai?symbol=unsupported&lang=ru");
  assert.equal(decisionAiAssetHref(symbol,"en"),null);
 }
});
test("invalid locale, review-only builds and auth return behavior stay restricted",()=>{
 for(const locale of [undefined,null,"hy","ru&owner=private",{}]){
  assert.equal(chartAiAssetHref("BTC",locale),null);
 }
 assert.equal(decisionAiNavigationAvailable(true,"true"),false);
 assert.equal(decisionAiNavigationAvailable(false,"false"),false);
 assert.equal(decisionAiNavigationAvailable(true,"false"),true);
 for(const symbol of ["BTC","ETH","SOL"]){
  assert.equal(dialogueAuthReturnPath(symbol+"USDT","ru"),chartAiAssetHref(symbol,"ru"));
 }
 assert.equal(dialogueAuthReturnPath("AAPL","ru"),"/veto-ai");
});
