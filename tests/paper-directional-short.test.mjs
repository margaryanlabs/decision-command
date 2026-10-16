import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildPaperPosition } from "../src/domain/paper-position-view.ts";
import { buildReplayTrades } from "../src/domain/paper-trade-replay.ts";
import { simulatePaperAlternative } from "../src/domain/paper-strategy-simulator.ts";

const sql = readFileSync(new URL("../db/migrations/20261016_veto_paper_directional_short_v1.sql", import.meta.url), "utf8");
const worker = readFileSync(new URL("../supabase/functions/veto-paper-lab-worker/index.ts", import.meta.url), "utf8");

test("short has inverse profit and inverse stop / target", () => {
  const now = Date.parse("2026-10-16T10:00:00Z");
  const input = {symbol:"BTC",status:"RUNNING",position_side:"SHORT",qty:0.1,
    basis:10000,initial:100000,equity:100100,
    last_price:99000,last_tick:new Date(now-10000).toISOString()};
  const p = buildPaperPosition(input, now);
  assert.ok(p);
  assert.equal(p.positionSide, "SHORT");
  assert.equal(p.grossUnrealizedUsd, 100);
  assert.equal(p.stopTrigger, 100750);
  assert.equal(p.targetTrigger, 98750);
  assert.equal(buildPaperPosition({...input,last_price:101000},now)?.grossUnrealizedUsd,-100);
});
test("new paper mode cannot rewrite already observed studies", () => {
  assert.match(sql,/PAPER_DIRECTION_LOCKED/);
  assert.match(sql,/MAX_DRAWDOWN_EXIT/);
  assert.match(sql,/SELL_SHORT/);
  assert.match(sql,/BUY_TO_COVER/);
  assert.match(sql,/owner_user_id=v_uid/);
});

test("SHORT paper replay keeps direction and models adverse BUY-to-cover execution", () => {
  const base=Date.parse("2026-10-16T09:00:00Z");
  const entry={id:"s1",side:"SELL_SHORT",created_at:new Date(base+30000).toISOString(),
    modeled_price:100,qty:2,notional_usd:200,fee_usd:.2,realized_pnl_delta:0,reason:"SHORT_MOMENTUM_4_12"};
  const cover={id:"s2",side:"BUY_TO_COVER",created_at:new Date(base+240000).toISOString(),
    modeled_price:98.1,qty:2,notional_usd:196.2,fee_usd:.1962,realized_pnl_delta:3.4,reason:"TAKE_PROFIT"};
  const trades=buildReplayTrades([cover,entry],base+300000);
  assert.equal(trades.length,1);
  assert.equal(trades[0].entry.side,"SELL_SHORT");
  assert.equal(trades[0].exit?.side,"BUY_TO_COVER");
  const span=60000;
  const bar=(i,change={})=>({openTime:base+i*span,closeTime:base+(i+1)*span-1,
    open:100,high:100.5,low:99.5,close:100,volume:1,trades:1,...change});
  const hit=simulatePaperAlternative(trades[0],[bar(0),bar(1,{open:99,high:99.5,low:98,close:98.5})],
    {stopPct:.75,targetPct:1.25,maxBars:10},span);
  assert.ok(hit);
  assert.equal(hit.reason,"TAKE_PROFIT");
  assert.ok(hit.modeledNetPnlUsd>0);
  assert.ok(hit.simulatedExitPrice>98.75);
  const stop=simulatePaperAlternative(trades[0],[bar(0),bar(1,{open:101,high:102,low:100.5,close:101})],
    {stopPct:.75,targetPct:1.25,maxBars:10},span);
  assert.ok(stop);
  assert.equal(stop.reason,"STOP");
  assert.ok(stop.modeledNetPnlUsd<0);
  assert.ok(stop.simulatedExitPrice>100.75);
});

test("existing accounts retain the legacy worker and do not inherit experimental short execution",()=>{
  assert.match(sql,/default 'LEGACY'/);
  assert.match(sql,/veto_paper_lab_worker_tick_directional/);
  assert.doesNotMatch(sql,/create or replace function public\.veto_paper_lab_worker_tick\(/);
  assert.match(sql,/ENGINE_VERSION_MISMATCH/);
  assert.match(sql,/paper_lab_legacy_side_metadata/);
  assert.match(worker,/run\.engine_version === "DIRECTIONAL_V2"/);
  assert.match(worker,/: "veto_paper_lab_worker_tick";/);
});
test("directional paper cannot claim legacy short-free forward proof",()=>{
  assert.match(sql,/FORWARD_SHORT_NOT_YET_VALIDATED/);
  assert.match(sql,/direction_mode='LONG_ONLY'/);
  assert.match(sql,/veto_paper_lab_governance_status/);
  assert.match(sql,/parity_executable',false/);
  assert.match(sql,/p.owner_user_id=v_uid/);
});

test("directional SQL migration has valid PL/pgSQL dollar-quoted bodies",()=>{
  const declarations=[...sql.matchAll(/\bas \$\$\n/g)];
  const endings=[...sql.matchAll(/\bend \$\$;/g)];
  assert.equal(declarations.length,endings.length);
  assert.equal(declarations.length,8);
  assert.doesNotMatch(sql,/\bas \$(?!\$)\n|\bend \$(?!\$);/);
});
test("SHORT preflight is fail-closed on wrong side and existing position",()=>{
  assert.match(sql,/PAPER_L2_DIRECTION_MISMATCH/);
  assert.match(sql,/r\.engine_version<>'DIRECTIONAL_V2' or r\.qty<>0/);
  assert.match(sql,/r\.position_side<>'FLAT'/);
  assert.match(sql,/r\.direction_mode='LONG_ONLY' and p_entry_side<>'BUY'/);
  assert.match(sql,/r\.direction_mode='SHORT_ONLY' and p_entry_side<>'SELL_SHORT'/);
  assert.match(sql,/r\.direction_mode='AUTO' and p_entry_side<>'BOTH'/);
});
