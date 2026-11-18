#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { randomBytes, randomInt } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const bin = process.env.VETO_QA_POSTGRES_BIN;
assert.ok(bin, "Set VETO_QA_POSTGRES_BIN to the directory containing initdb and postgres");
const require = createRequire(import.meta.url);
const { Client } = require(process.env.VETO_QA_PG_DRIVER ?? "pg");
const scratch = await mkdtemp(path.join(tmpdir(), "veto-spot-"));
const read = source => readFile(new URL("../" + source, import.meta.url), "utf8");
const migration = "supabase/charts-migrations/20261118164500_vc_spot_atomic_reservation_and_credential_rotation.sql";
const baseline = [
  "V192_REAL_SPOT_VAULT_AND_LEDGER_REVIEW_ONLY.sql",
  "V194_SPOT_RECONCILIATION_ATOMIC.sql",
  "V195_ATOMIC_SPOT_DISPATCH_CLAIM.sql",
  "V196_EXPIRE_UNSENT_RESERVATIONS.sql",
  "V197_EXCHANGE_INCIDENT_CIRCUIT_BREAKER.sql",
  "V199_ATOMIC_EXCHANGE_KEY_REVOCATION.sql",
];
const accountA = "11111111-1111-4111-8111-111111111111";
const secondA = "33333333-3333-4333-8333-333333333333";
const accountB = "22222222-2222-4222-8222-222222222222";
const liveA = "44444444-4444-4444-8444-444444444444";
const ownerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const decision = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const oldFingerprint = "a".repeat(64);
const newFingerprint = "b".repeat(64);
const changedCiphertext = "synthetic-rotation-" + "x".repeat(80);
const timestamp = "2026-11-15T20:00:00Z";
const reserveQuery = "select public.vc_live_reserve_spot_order_v202($1,$2,$3,$4,$5,$6,$7,$8,$9) as result";
const rotateQuery = "select public.vc_live_rotate_exchange_credentials($1,$2,$3,$4,$5,$6,$7) as result";
const clients = [];
const port = randomInt(49152, 65536);
const password = randomBytes(32).toString("hex");
let server;
let serverExit;
let serverLog = "";
let checks = 0;

function check(label, actual, expected) {
  assert.equal(actual, expected, label);
  console.log("PASS", label);
  checks++;
}

async function connect() {
  const client = new Client({
    host: "127.0.0.1", port, user: "veto_qa", password, database: "postgres",
    connectionTimeoutMillis: 1500, statement_timeout: 8000,
  });
  await client.connect();
  clients.push(client);
  return client;
}

async function applied(client, sql, args) {
  return (await client.query(sql, args)).rows[0].result;
}

const reserveArgs = (owner, account, id, quantity = "0.001", price = "10000", notional = "10") =>
  [owner, account, id, decision, "BTCUSDT", "BUY", quantity, price, notional];
const rotateArgs = (owner, account) =>
  [owner, account, "TESTNET_ACTIVE", timestamp, oldFingerprint, changedCiphertext, newFingerprint];

async function waitUntilBlocked(observer, client, holder) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const { rows: [status] } = await observer.query(
      "select $2 = any(pg_blocking_pids($1)) as waiting", [client.processID, holder.processID]);
    if (status.waiting) return;
    await delay(20);
  }
  assert.fail("Expected a second PostgreSQL session to wait for the row or owner lock");
}

try {
  const data = path.join(scratch, "data");
  const passwordFile = path.join(scratch, "password");
  await writeFile(passwordFile, password + "\n", { mode: 0o600 });
  const init = spawnSync(path.join(bin, "initdb"),
    ["-D", data, "-A", "scram-sha-256", "-U", "veto_qa", "--pwfile", passwordFile, "--no-locale"],
    { encoding: "utf8" });
  assert.equal(init.status, 0, init.stderr || init.error?.message);
  // Start and use only this disposable server on loopback, with private credentials.
  server = spawn(path.join(bin, "postgres"),
    ["-D", data, "-h", "127.0.0.1", "-p", String(port), "-k", ""], { stdio: ["ignore", "ignore", "pipe"] });
  serverExit = new Promise(resolve => server.once("close", resolve));
  server.stderr.on("data", chunk => { serverLog = (serverLog + chunk).slice(-5000); });
  for (let attempt = 0; attempt < 150 && !serverLog.includes("ready to accept connections"); attempt++) {
    await delay(20);
  }
  assert.match(serverLog, /ready to accept connections/);
  const admin = await connect();
  const sql = await read(migration);
  await assert.rejects(admin.query(sql), /Charts Exchange Command baseline is missing/);
  await admin.query("rollback");
  check("requires the existing Charts ledger", (await admin.query(
    "select to_regprocedure('public.vc_live_rotate_exchange_credentials(uuid,uuid,text,timestamptz,text,text,text)') is null as result"
  )).rows[0].result, true);
  await admin.query(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
  `);
  for (const file of baseline) {
    await admin.query(await read("docs/charts-release/sql-proposals/" + file));
  }
  await admin.query(sql);
  await admin.query(sql); // the same source can be re-applied without widening ACLs
  await admin.query("insert into auth.users(id) values($1),($2)", [ownerA, ownerB]);
  for (const [id, owner, venue, mode, status] of [
    [accountA, ownerA, "binance", "testnet", "TESTNET_ACTIVE"],
    [secondA, ownerA, "bybit", "testnet", "TESTNET_ACTIVE"],
    [accountB, ownerB, "okx", "testnet", "TESTNET_ACTIVE"],
    [liveA, ownerA, "binance", "live", "LIVE_APPROVED"],
  ]) {
    await admin.query(`
      insert into public.vc_live_exchange_accounts
      (id,owner_id,venue,mode,status,encrypted_credentials,credential_fingerprint,updated_at)
      values($1,$2,$3,$4,$5,$6,$7,$8)
    `, [id, owner, venue, mode, status, "fixture-" + "x".repeat(80), oldFingerprint, timestamp]);
  }
  const first = await connect();
  const second = await connect();
  const independent = await connect();
  for (const client of [first, second, independent]) await client.query("set role service_role");
  for (const role of ["anon", "authenticated"]) {
    const outsider = await connect();
    await outsider.query("set role " + role);
    await assert.rejects(outsider.query(reserveQuery, reserveArgs(ownerA, accountA, "veto_outside0001")), { code: "42501" });
    await assert.rejects(outsider.query(rotateQuery, rotateArgs(ownerA, accountA)), { code: "42501" });
    await assert.rejects(outsider.query("select encrypted_credentials from public.vc_live_exchange_accounts"), { code: "42501" });
    check(role + " denied both RPCs and direct vault access", true, true);
  }
  check("account owner cannot reserve against another owner's account",
    await applied(first, reserveQuery, reserveArgs(ownerA, accountB, "veto_foreign0001")), "ACCOUNT_MISSING");
  check("account owner cannot rotate another owner's key",
    await applied(first, rotateQuery, rotateArgs(ownerA, accountB)), "ACCOUNT_NOT_FOUND");
  check("MAINNET reservation rejected",
    await applied(first, reserveQuery, reserveArgs(ownerA, liveA, "veto_mainnet001")), "ACCOUNT_NOT_APPROVED");
  check("MAINNET credential rotation rejected",
    await applied(first, rotateQuery, rotateArgs(ownerA, liveA)), "MODE_NOT_CERTIFIED");

  check("decimal mismatch rejected",
    await applied(first, reserveQuery, reserveArgs(ownerA, accountA, "veto_mismatch01", "0.33333333", "15.00000016", "5")), "POLICY_DENIED");
  check("special decimal rejected",
    await applied(first, reserveQuery, reserveArgs(ownerA, accountA, "veto_nonfinite1", "NaN")), "POLICY_DENIED");
  check("precision beyond the ledger scale rejected",
    await applied(first, reserveQuery, reserveArgs(ownerA, accountA, "veto_precision1", "0.001000001", "10000", "10.00001")), "POLICY_DENIED");

  await first.query("begin");
  check("reservation persists before dispatch",
    await applied(first, reserveQuery, reserveArgs(ownerA, accountA, "veto_decimal001", "0.33333333", "15.00000016", "5.0000000033333328")), "RESERVED");
  const reserved = await first.query("select reserved_notional_usdt::text as result from public.vc_live_order_intents where client_order_id=$1", ["veto_decimal001"]);
  check("ledger rounds risk reservation up", reserved.rows[0].result, "5.00000001");
  const rotationWait = applied(second, rotateQuery, rotateArgs(ownerA, accountA));
  await waitUntilBlocked(admin, second, first);
  const sameOwnerWait = applied(independent, reserveQuery, reserveArgs(ownerA, secondA, "veto_otheracc01"));
  await waitUntilBlocked(admin, independent, first);
  await first.query("commit");
  check("credential rotation serialized behind reservation",
    await rotationWait, "KEY_ROTATION_BLOCKED_OPEN_ORDERS");
  check("same-owner reservation on second venue is rejected",
    await sameOwnerWait, "PENDING_ORDER_RECONCILIATION_REQUIRED");
  check("independent owner still receives a reservation",
    await applied(independent, reserveQuery, reserveArgs(ownerB, accountB, "veto_otherowner")), "RESERVED");
  check("replayed client ID cannot reserve or dispatch again",
    await applied(first, reserveQuery, reserveArgs(ownerA, accountA, "veto_decimal001")), "DUPLICATE");

  const claim = "select public.vc_live_claim_spot_dispatch($1,$2,$3,$4) as result";
  check("first dispatch claimant wins",
    await applied(first, claim, [ownerA, accountA, "veto_decimal001", oldFingerprint]), "CLAIMED");
  assert.notEqual(await applied(second, claim, [ownerA, accountA, "veto_decimal001", oldFingerprint]), "CLAIMED");
  check("second dispatch claimant denied", true, true);
  const observe = "select public.vc_live_apply_order_observation($1,$2,$3,$4,$5) as result";
  check("lost venue acknowledgement remains UNKNOWN",
    await applied(second, observe, [ownerA, "veto_decimal001", "UNKNOWN", null, null]), "UPDATED");
  check("UNKNOWN blocks a new reservation",
    await applied(independent, reserveQuery, reserveArgs(ownerA, secondA, "veto_unknown001")), "PENDING_ORDER_RECONCILIATION_REQUIRED");
  check("venue-confirmed fill resolves UNKNOWN",
    await applied(second, observe, [ownerA, "veto_decimal001", "FILLED", "fixture-order", "0.33333333"]), "UPDATED");
  check("late acknowledgement cannot regress the fill",
    await applied(first, observe, [ownerA, "veto_decimal001", "ACKNOWLEDGED", "fixture-order", null]), "ALREADY_TERMINAL");

  await second.query("begin");
  check("rotation succeeds after confirmed terminal state",
    await applied(second, rotateQuery, rotateArgs(ownerA, accountA)), "ROTATED");
  await first.query("update public.vc_live_order_intents set created_at=now()-interval '1 minute' where client_order_id=$1", ["veto_decimal001"]);
  const queued = applied(independent, reserveQuery, reserveArgs(ownerA, accountA, "veto_afterrotate"));
  await waitUntilBlocked(admin, independent, second);
  await second.query("commit");
  check("reservation waiting behind rotation succeeds against the updated account", await queued, "RESERVED");
  check("old fingerprint cannot dispatch after rotation",
    await applied(first, claim, [ownerA, accountA, "veto_afterrotate", oldFingerprint]), "EXCHANGE_KEY_CHANGED");
  check("new fingerprint is present on the account",
    (await admin.query("select credential_fingerprint from public.vc_live_exchange_accounts where id=$1", [accountA])).rows[0].credential_fingerprint, newFingerprint);

  await first.query("begin");
  check("second owner reservation can be closed locally before dispatch",
    await applied(first, observe, [ownerB, "veto_otherowner", "REJECTED", null, null]), "UPDATED");
  await first.query("rollback");
  check("transaction rollback restores the previous ledger state",
    (await admin.query("select state from public.vc_live_order_intents where client_order_id=$1", ["veto_otherowner"])).rows[0].state, "RESERVED");
  await second.query("begin");
  await second.query("update public.vc_live_exchange_accounts set status='PAUSED' where id=$1 and owner_id=$2", [accountB, ownerB]);
  const duringPause = applied(independent, claim, [ownerB, accountB, "veto_otherowner", oldFingerprint]);
  await waitUntilBlocked(admin, independent, second);
  await second.query("commit");
  check("pause that wins the row lock blocks a racing dispatch", await duringPause, "ACCOUNT_PAUSED_OR_NOT_APPROVED");

  check("new key can claim only the new reservation",
    await applied(first, claim, [ownerA, accountA, "veto_afterrotate", newFingerprint]), "CLAIMED");
  check("partial execution persists independently from acknowledgement",
    await applied(first, observe, [ownerA, "veto_afterrotate", "PARTIALLY_FILLED", "fixture-partial", "0.0004"]), "UPDATED");
  check("venue-confirmed cancellation preserves partially filled quantity",
    await applied(first, observe, [ownerA, "veto_afterrotate", "PARTIALLY_FILLED_CANCELLED", "fixture-partial", "0.0004"]), "UPDATED");
  check("late fill regression does not change the terminal ledger",
    await applied(first, observe, [ownerA, "veto_afterrotate", "OPEN", "fixture-partial", null]), "ALREADY_TERMINAL");
  await Promise.all(clients.splice(0).map(client => client.end()));
  // Simulate a worker/session restart by discarding all active DB sessions.
  const restarted = await connect();
  const durable = await restarted.query(`
   select state,executed_quantity::text as executed from public.vc_live_order_intents where client_order_id=$1
  `, ["veto_afterrotate"]);
  check("committed cancel-with-fill survives a session restart", durable.rows[0].state, "PARTIALLY_FILLED_CANCELLED");
  check("committed cumulative quantity is retained", durable.rows[0].executed, "0.00040000");
  console.log("PostgreSQL acceptance:", checks, "checks passed");
} finally {
  await Promise.allSettled(clients.map(client => client.end()));
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await serverExit;
  }
  await rm(scratch, { recursive: true, force: true });
}
