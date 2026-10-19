import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const sql = readFileSync(new URL("../supabase/migrations/20261019011609_veto_genesis_private_idea_intake.sql", import.meta.url), "utf8");
const intake = readFileSync(new URL("../src/components/public/genesis-intake.tsx", import.meta.url), "utf8");
const creator = readFileSync(new URL("../src/components/public/genesis-co-create.tsx", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/routes/genesis.tsx", import.meta.url), "utf8");

test("Genesis intake requires RLS and author-owned selects and inserts", () => {
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /for select to authenticated\s+using \(user_id = \(select auth\.uid\(\)\)\)/i);
  assert.match(sql, /for insert to authenticated\s+with check \(user_id = \(select auth\.uid\(\)\) and status = 'received'\)/i);
  assert.doesNotMatch(sql, /grant\s+update\s+.*authenticated/i);
  assert.doesNotMatch(sql, /grant\s+delete\s+.*authenticated/i);
});
test("Clients can only insert contribution columns and may not assign published status", () => {
  assert.match(sql, /grant insert \(user_id, kind, problem, suggestion, author_alias\)/i);
  assert.match(sql, /create unique index if not exists veto_genesis_idea_user_day_uq/i);
  assert.match(intake, /supabase\.auth\.getUser\(\)/);
  assert.match(intake, /\.from\(TABLE\)\.insert/);
  assert.match(intake, /if \(!data \|\| typeof data\.id !== "string"\)/);
  assert.doesNotMatch(intake, /\.update\(/);
});
test("Explicit consent and verified acknowledgement, no paid treatment or public queue", () => {
  assert.match(intake, /type="checkbox" checked=\{consent\}/);
  assert.match(intake, /!draft \|\| !consent \|\| sending/);
  assert.match(intake, /setSendState\("sent"\)/);
  assert.match(intake, /Your idea was NOT sent/);
  assert.match(creator, /GenesisIntake ru=\{ru\} draft=\{draft\}/);
  assert.match(route, /GenesisCoCreate ru=\{ru\}/);
  assert.match(route, /"advice"/);
});
