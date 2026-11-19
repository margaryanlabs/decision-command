import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const bin = process.env.VETO_QA_POSTGRES_BIN;
assert.ok(bin, "Set VETO_QA_POSTGRES_BIN to the directory containing initdb and postgres");
const require = createRequire(import.meta.url);
const { Client } = require(process.env.VETO_QA_PG_DRIVER ?? "pg");
const sql = (name) => readFile(new URL(`../review/helix/${name}`, import.meta.url), "utf8");
const root = await mkdtemp(path.join(tmpdir(), "veto-helix-portfolio-"));
const database = path.join(root, "data");
const password = randomBytes(32).toString("hex");
const port = randomInt(49152, 65536);
const clients = [];
let processExit;
let server;
let log = "";

const connect = async () => {
  const client = new Client({ host: "127.0.0.1", port, database: "postgres", user: "veto_qa", password,
    statement_timeout: 10_000, connectionTimeoutMillis: 2000 });
  await client.connect();
  clients.push(client);
  return client;
};
const read = async (db, query, args = []) => (await db.query(query, args)).rows[0];
const positions = (db, owner) => read(db, `select count(*)::int as count
  from public.vc_helix_paper_runs where owner_user_id=$1 and jsonb_typeof(state_jsonb->'open')='object'`, [owner]);
const revision = async (db, owner) => (await read(db, `select ledger_revision::int as revision
  from vc_helix_private.paper_portfolio_budgets where owner_user_id=$1`, [owner])).revision;
const assertDenied = (promise, code, message) => assert.rejects(promise, { code, message });

async function lockReached(observer, blocked, holder) {
  for (let retry = 0; retry < 100; retry++) {
    const wait = await read(observer, "select $2 = any(pg_blocking_pids($1)) as blocked",
      [blocked.processID, holder.processID]);
    if (wait.blocked) return;
    await delay(20);
  }
  assert.fail("Second entry did not wait on the first entry's budget row");
}

async function seedRun(admin, owner, symbol, status = "RUNNING") {
  const run = randomUUID();
  await admin.query(`insert into public.vc_helix_paper_runs (id,owner_user_id,symbol,status,state_jsonb,created_at)
    values ($1,$2,$3,$4,jsonb_build_object('runId',$1::uuid,'ownerId',$2::uuid,'symbol',$3::text,
      'status',$4::text,'open',null,'sequence',0,'lastTickAt',0,
      'lastFundingAt',0,'lastEntryEvidenceAt',0,'source','BINANCE_USDM_CAPTURED_BOOK',
      'balanceUsd',10000,'initialUsd',10000,'dayStartEquityUsd',10000,'highWaterUsd',10000,
      'dayUtc',floor(extract(epoch from now())/86400)::bigint),now()-interval '2 seconds')`, [run, owner, symbol, status]);
  if (status !== "RUNNING") return run;
  await admin.query(`insert into public.vc_helix_paper_risk_snapshots
    (run_id,owner_user_id,mode,risk_per_trade_pct,daily_stop_pct,gross_exposure_pct,symbols,direction,
     source_draft_edited_at,peak_drawdown_pct,max_trades_per_day,maximum_holding_hours,maximum_spread_bps,minimum_book_depth_usd)
    values ($1,$2,'BALANCED',0.1,1,12,array[$3]::text[],'LONG_ONLY',now(),4,2,48,9,200000)`, [run, owner, symbol]);
  return run;
}

function receipt(run, action, previous, { quantity = 2, entry = 100, stop = 99 } = {}) {
  const capture = Math.max(Date.now(), previous.lastTickAt + 2);
  const at = new Date(capture).toISOString();
  const next = { ...previous, sequence: previous.sequence + 1, lastTickAt: capture };
  let modeledFill = null;
  const decisionId = `helix_qa_${run.replaceAll("-", "")}_${next.sequence}`;
  if (action === "OPEN") {
    const fee = quantity * entry * 0.0007;
    modeledFill = { kind: "OPEN", side: "LONG", decisionId, quantity, modeledPrice: entry,
      notionalUsd: quantity * entry, feeUsd: fee };
    next.open = { decisionId, side: "LONG", openedAt: capture, entry, quantity, stop, entryFeeUsd: fee, fundingUsd: 0 };
    next.balanceUsd -= fee;
    next.lastEntryEvidenceAt = capture - 14_400_000;
  }
  if (action === "CLOSE") {
    const { decisionId, quantity, entry, entryFeeUsd } = previous.open;
    const price = entry + 1;
    const fee = price * quantity * 0.0007;
    const gross = quantity * (price - entry);
    modeledFill = { kind: "CLOSE", side: "LONG", decisionId, quantity, modeledPrice: price, feeUsd: fee,
      grossPnlUsd: gross, netPnlUsd: gross - entryFeeUsd - fee };
    next.open = null;
    next.balanceUsd += gross - fee;
    next.highWaterUsd = Math.max(next.highWaterUsd, next.balanceUsd);
  }
  const event = { protocol: "HELIX_PAPER_V1", mode: "FORWARD_PAPER_ONLY", action, modeledFill,
    decision: { id: decisionId, state: action === "OPEN" ? "CANDIDATE_LONG" : "WAIT" } };
  return [run, previous.sequence, at, new Date(capture - 1).toISOString(), next, event, "a".repeat(64)];
}

const runState = async (db, run) =>
  (await read(db, "select state_jsonb from public.vc_helix_paper_runs where id=$1", [run])).state_jsonb;
const commit = async (db, args) => (await read(db, "select public.vc_helix_paper_commit($1,$2,$3,$4,$5,$6,$7) as outcome", args)).outcome.state;
const ticks = async (db, run) => (await read(db, "select count(*)::int as count from public.vc_helix_paper_ticks where run_id=$1", [run])).count;

try {
  const pwfile = path.join(root, "password");
  await writeFile(pwfile, password + "\n", { mode: 0o600 });
  const init = spawnSync(path.join(bin, "initdb"),
    ["-D", database, "-A", "scram-sha-256", "-U", "veto_qa", "--pwfile", pwfile, "--no-locale"], { encoding: "utf8" });
  assert.equal(init.status, 0, init.stderr || init.error?.message);
  server = spawn(path.join(bin, "postgres"), ["-D", database, "-h", "127.0.0.1",
    "-p", String(port), "-k", ""], { stdio: ["ignore", "ignore", "pipe"] });
  processExit = new Promise((resolve) => server.once("close", resolve));
  server.stderr.on("data", (chunk) => { log = (log + chunk).slice(-8000); });
  for (let retry = 0; retry < 150 && !log.includes("ready to accept connections"); retry++) await delay(20);
  assert.match(log, /ready to accept connections/);
  const admin = await connect();
  await admin.query(`create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, aud text, role text, email_confirmed_at timestamptz,
      is_anonymous boolean not null default false);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated, service_role;
    grant select on auth.users to service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  for (const file of [
    "qa-migration-20261115115126.sql",
    "qa-financial-invariants-v2-20261115124105.sql",
    "qa-operator-pilot-v3.sql", "qa-worker-admission-v4.sql", "qa-funding-ledger-v5.sql",
    "qa-funding-idempotence-v6.sql", "qa-chain-integrity-v7.sql", "qa-chain-run-head-v8.sql",
    "qa-risk-drafts-v9.sql", "qa-bound-risk-mandate-v10.sql", "qa-risk-draft-stamp-v11.sql",
    "qa-risk-accounting-head-v12.sql", "qa-null-safe-protocol-v12.sql", "qa-risk-accounting-open-equity-v13.sql",
    "qa-independent-tick-protocol-trigger-v14.sql", "qa-exact-paper-idempotence-v14.sql",
  ]) {
    try {
      await admin.query(await sql(file));
    } catch (error) {
      throw new Error(`Baseline ${file}: ${error.message}`, { cause: error });
    }
  }
  const ownerA = randomUUID();
  const ownerB = randomUUID();
  await admin.query("insert into auth.users(id) values ($1),($2)", [ownerA, ownerB]);
  const btc = await seedRun(admin, ownerA, "BTC");
  const sol = await seedRun(admin, ownerB, "SOL");
  await assert.rejects(seedRun(admin, ownerA, "ETH"), { code: "23505" });
  const migration = await sql("qa-portfolio-entry-budget-v15.sql");
  await admin.query(migration);
  await admin.query(migration);
  await assert.rejects(seedRun(admin, ownerA, "ETH"), { code: "23505" });
  console.log("PASS existing pilot cap and repeatable installation");

  // Only the disposable fixture permits two running strategies under one owner.
  // This exercises forward-compatibility without changing the shipped pilot limit.
  await admin.query("drop index public.vc_helix_one_pilot_per_owner");
  const eth = await seedRun(admin, ownerA, "ETH");
  await admin.query("update public.vc_helix_qa_pilot_gate set enabled=true where id=true");
  for (const [id, run] of [[ownerA, btc], [ownerB, sol]]) {
    await admin.query(`insert into public.vc_helix_qa_pilot_invites
      (owner_user_id, operator_label, expires_at, status, consumed_at, run_id)
      values ($1,'isolated test',now()+interval '1 hour','CONSUMED',now(),$2)`, [id, run]);
  }
  const first = await connect();
  const second = await connect();
  await first.query("set role service_role");
  await second.query("set role service_role");
  const independent = await connect();
  await independent.query("set role service_role");
  const deniedOpen = receipt(btc, "OPEN", await runState(first, btc));
  await assertDenied(commit(first, deniedOpen), "23514", "HELIX_PORTFOLIO_BUDGET_NOT_ENABLED");
  assert.equal(await ticks(first, btc), 0);
  assert.equal(await runState(first, btc).then((state) => state.sequence), 0);
  const wait = receipt(btc, "WAIT", await runState(first, btc));
  assert.equal(await commit(first, wait), "RECORDED");
  assert.equal(await commit(first, wait), "DUPLICATE");
  console.log("PASS missing budget rolls back entry and permits WAIT and exact retry");

  await admin.query(`insert into vc_helix_private.paper_portfolio_budgets
    (owner_user_id,entries_enabled,max_open_positions,max_allocated_usd,max_modeled_stop_risk_usd)
    values ($1,true,2,300,4),($2,true,1,200,2.4)`, [ownerA, ownerB]);
  await assert.rejects(first.query("update vc_helix_private.paper_portfolio_budgets set max_allocated_usd=900"), { code: "42501" });
  await assert.rejects(first.query("delete from public.vc_helix_paper_runs where id=$1", [eth]), { code: "42501" });
  await assert.rejects(first.query("update public.vc_helix_paper_ticks set event_jsonb='{}'"), { code: "42501" });
  const user = await connect();
  await user.query("set role authenticated");
  await assert.rejects(user.query("select * from vc_helix_private.paper_portfolio_budgets"), { code: "42501" });
  await assert.rejects(user.query("update public.vc_helix_paper_runs set state_jsonb='{}' where id=$1", [btc]), { code: "42501" });
  console.log("PASS application roles cannot raise caps or rewrite receipts");

  const btcOpening = receipt(btc, "OPEN", await runState(first, btc));
  await assertDenied(first.query("update public.vc_helix_paper_runs set state_jsonb=$2 where id=$1", [btc, btcOpening[4]]),
    "23514", "HELIX_PORTFOLIO_RECEIPT_REQUIRED");
  await first.query("begin");
  assert.equal(await commit(first, btcOpening), "RECORDED");
  // The single invite in the existing pilot contract remains scoped to
  // its run. Transfer it to the second run in the fixture before its OPEN.
  await admin.query("update public.vc_helix_qa_pilot_invites set run_id=$2 where owner_user_id=$1", [ownerA, eth]);
  const ethOpening = receipt(eth, "OPEN", await runState(second, eth));
  const secondEntry = commit(second, ethOpening).then((value) => ({ value }), (error) => ({ error }));
  await lockReached(admin, second, first);
  assert.equal(await commit(independent, receipt(sol, "OPEN", await runState(independent, sol))), "RECORDED");
  await first.query("commit");
  assert.equal((await secondEntry).error?.message, "HELIX_PORTFOLIO_BUDGET_EXCEEDED");
  assert.deepEqual(await positions(admin, ownerA), { count: 1 });
  assert.equal(await ticks(admin, eth), 0);
  assert.equal(await revision(admin, ownerA), 1);
  assert.deepEqual(await positions(admin, ownerB), { count: 1 });
  console.log("PASS concurrent same-owner opens serialize; different owner remains independent");

  // Isolate the three caps so a failure on one cannot conceal a regression in another.
  for (const [positionCap, grossCap, riskCap] of [[3, 300, 40], [3, 1000, 4], [1, 1000, 40]]) {
    await admin.query(`update vc_helix_private.paper_portfolio_budgets
      set max_open_positions=$2, max_allocated_usd=$3, max_modeled_stop_risk_usd=$4 where owner_user_id=$1`,
      [ownerA, positionCap, grossCap, riskCap]);
    await assertDenied(commit(second, receipt(eth, "OPEN", await runState(second, eth))),
      "23514", "HELIX_PORTFOLIO_BUDGET_EXCEEDED");
  }
  assert.equal(await revision(admin, ownerA), 1);
  console.log("PASS count, gross allocation and modeled stop risk veto independently");
  await first.query("select public.vc_helix_paper_qa_operator_halt($1,$2)", [btc, "QA_PORTFOLIO_PAUSE"]);
  await assertDenied(commit(second, receipt(eth, "OPEN", await runState(second, eth))),
    "23514", "HELIX_PORTFOLIO_BUDGET_EXCEEDED");
  await assertDenied(first.query("update public.vc_helix_paper_runs set state_jsonb=jsonb_set(state_jsonb,'{open,quantity}','1') where id=$1", [btc]),
    "23514", "HELIX_PORTFOLIO_POSITION_IMMUTABLE");

  await admin.query("update vc_helix_private.paper_portfolio_budgets set entries_enabled=false where owner_user_id=$1", [ownerA]);
  assert.equal(await commit(first, receipt(btc, "CLOSE", await runState(first, btc))), "RECORDED");
  assert.deepEqual(await positions(admin, ownerA), { count: 0 });
  assert.equal(await revision(admin, ownerA), 2);
  await assertDenied(commit(second, receipt(eth, "OPEN", await runState(second, eth))),
    "23514", "HELIX_PORTFOLIO_BUDGET_NOT_ENABLED");
  await admin.query("update vc_helix_private.paper_portfolio_budgets set entries_enabled=true where owner_user_id=$1", [ownerA]);
  assert.equal(await commit(second, receipt(eth, "OPEN", await runState(second, eth))), "RECORDED");
  assert.deepEqual(await positions(admin, ownerA), { count: 1 });
  console.log("PASS halted run retains exposure, protective CLOSE works with disabled budget and releases it");

  await admin.query("delete from vc_helix_private.paper_portfolio_budgets where owner_user_id=$1", [ownerB]);
  assert.equal(await commit(first, receipt(sol, "CLOSE", await runState(first, sol))), "RECORDED");
  assert.deepEqual(await positions(admin, ownerB), { count: 0 });
  console.log("PASS protective CLOSE also works with a missing budget");

  const ownerC = randomUUID();
  await admin.query("insert into auth.users(id) values ($1)", [ownerC]);
  const c1 = await seedRun(admin, ownerC, "BTC");
  const c2 = await seedRun(admin, ownerC, "SOL");
  await admin.query(`insert into public.vc_helix_qa_pilot_invites
    (owner_user_id,operator_label,expires_at,status,consumed_at,run_id)
    values ($1,'repeatable read',now()+interval '1 hour','CONSUMED',now(),$2)`, [ownerC, c1]);
  await admin.query(`insert into vc_helix_private.paper_portfolio_budgets
    (owner_user_id,entries_enabled,max_open_positions,max_allocated_usd,max_modeled_stop_risk_usd)
    values ($1,true,1,1000,40)`, [ownerC]);
  await first.query("begin");
  assert.equal(await commit(first, receipt(c1, "OPEN", await runState(first, c1))), "RECORDED");
  await admin.query("update public.vc_helix_qa_pilot_invites set run_id=$2 where owner_user_id=$1", [ownerC, c2]);
  await second.query("begin isolation level repeatable read");
  const staleEntry = receipt(c2, "OPEN", await runState(second, c2));
  const staleWrite = commit(second, staleEntry).then(() => null, (error) => error);
  await lockReached(admin, second, first);
  await first.query("commit");
  assert.equal((await staleWrite)?.code, "40001");
  await second.query("rollback");
  await assertDenied(commit(second, staleEntry), "23514", "HELIX_PORTFOLIO_BUDGET_EXCEEDED");
  console.log("PASS repeatable-read snapshot aborts instead of admitting stale exposure");
} finally {
  await Promise.allSettled(clients.map((client) => client.end()));
  if (server) {
    server.kill("SIGTERM");
    await processExit;
  }
  await rm(root, { recursive: true, force: true });
}
