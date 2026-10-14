import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const engine=readFileSync(new URL("../services/veto_intelligence/veto_intelligence/engine.py",import.meta.url),"utf8");

test("market scoring has a bounded operation deadline, independent of book ACK",()=>{
  assert.match(engine,/SCORE_OPERATION_TIMEOUT_SECONDS = 30\.0/);
  assert.match(engine,/async with self\._score_slots:[\s\S]*?async with asyncio\.timeout\(SCORE_OPERATION_TIMEOUT_SECONDS\)/);
  assert.match(engine,/await self\._maybe_score\(symbol\)/);
  assert.match(engine,/except Exception as exc:[\s\S]*?market-score error/);
  assert.match(engine,/await self\.store\.write_books\(prepared\)/);
});
