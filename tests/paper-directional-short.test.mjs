import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildPaperPosition } from "../src/domain/paper-position-view.ts";

const sql = readFileSync(new URL("../db/migrations/20261016_veto_paper_directional_short_v1.sql", import.meta.url), "utf8");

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
