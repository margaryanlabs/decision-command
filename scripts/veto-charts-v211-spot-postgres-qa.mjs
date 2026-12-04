#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {runPerpetualWorkerTick} from "../src/lib/veto-charts-perpetual-worker.server.ts";
import {binance} from "../tests/helpers/veto-perpetual-venue-fixture.mjs";

const bin = process.env.VETO_QA_POSTGRES_BIN;
assert.ok(bin, "Set VETO_QA_POSTGRES_BIN to the directory containing initdb and postgres");
const require = createRequire(import.meta.url);
const { Client } = require(process.env.VETO_QA_PG_DRIVER ?? "pg");
const scratch = await mkdtemp(path.join(tmpdir(), "veto-spot-"));
const read = source => readFile(new URL("../" + source, import.meta.url), "utf8");
const migration = "supabase/charts-migrations/20261118164500_vc_spot_atomic_reservation_and_credential_rotation.sql";
const pilotMigration = "supabase/charts-migrations/20261118190000_vc_spot_mainnet_pilot_preparation.sql";
const serviceAcl = "supabase/charts-migrations/20261119140600_vc_spot_exchange_service_acl.sql";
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
const liveB = "55555555-5555-4555-8555-555555555555";
const ownerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const decision = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const oldFingerprint = "a".repeat(64);
const newFingerprint = "b".repeat(64);
const changedCiphertext = "synthetic-rotation-" + "x".repeat(80);
const timestamp = "2026-11-15T20:00:00Z";
const reserveQuery = "select public.vc_live_reserve_spot_order_v202($1,$2,$3,$4,$5,$6,$7,$8,$9) as result";
const rotateQuery = "select public.vc_live_rotate_exchange_credentials($1,$2,$3,$4,$5,$6,$7) as result";
const prepareQuery = "select public.vc_live_prepare_spot_pilot_order($1,$2,$3) as result";
const legacyReserveQuery = "select public.vc_live_reserve_spot_order($1,$2,$3,$4,$5,$6,$7,$8,$9) as result";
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

async function approvePilot(admin, clientOrderId, options = {}) {
  const { id = randomUUID(), window = "10 minutes", age = "0 minutes",
    cap = "10.00000000", quantity = "0.001", price = "9999.99999999",
    account = liveA } = options;
  await admin.query(`
    insert into vc_live_internal.spot_pilot_approvals
      (id,owner_id,account_id,venue,credential_fingerprint,account_updated_at,
       decision_id,client_order_id,symbol,side,quantity,limit_price,max_notional_usdt,
       owner_consent_ref,operator_ref,approved_at,expires_at)
    select $1,owner_id,id,venue,credential_fingerprint,updated_at,
           $2,$3,'BTCUSDT','BUY',$4,$5,$6,'qa-consent-fixture','qa-operator-fixture',
           statement_timestamp()-$7::interval,statement_timestamp()-$7::interval+$8::interval
    from public.vc_live_exchange_accounts where id=$9
  `, [id, decision, clientOrderId, quantity, price, cap, age, window, account]);
  return id;
}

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
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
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
    [liveB, ownerB, "okx", "live", "LIVE_APPROVED"],
  ]) {
    await admin.query(`
      insert into public.vc_live_exchange_accounts
      (id,owner_id,venue,mode,status,encrypted_credentials,credential_fingerprint,updated_at)
      values($1,$2,$3,$4,$5,$6,$7,$8)
    `, [id, owner, venue, mode, status, "fixture-" + "x".repeat(80), oldFingerprint, timestamp]);
  }
  // Reproduce the legacy admission gap before installing the ledger guard.
  check("legacy baseline reserves on LIVE_APPROVED alone",
    await applied(admin, legacyReserveQuery, reserveArgs(ownerB, liveB, "veto_legacy_live")), "RESERVED");
  await admin.query("update public.vc_live_order_intents set created_at=now()-interval '1 day' where client_order_id='veto_legacy_live'");
  await admin.query(await read(pilotMigration));
  await admin.query(await read(pilotMigration));
  const verifyAcl = `select and_acl.result from (
    select bool_and(
      has_table_privilege('service_role', table_name, 'SELECT') and
      has_table_privilege('service_role', table_name, 'INSERT') and
      has_table_privilege('service_role', table_name, 'UPDATE') and
      not has_table_privilege('service_role', table_name, 'DELETE,TRUNCATE,TRIGGER,REFERENCES') and
      not has_table_privilege('anon', table_name, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') and
      not has_table_privilege('authenticated', table_name, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
    ) as result from unnest(array['public.vc_live_exchange_accounts','public.vc_live_order_intents',
      'public.vc_live_exchange_incidents','public.vc_live_request_limits']) table_name
  ) and_acl`;
  check("Supabase-style default grants retain broad service table access on the historical baseline",
    await applied(admin, "select has_table_privilege('service_role','public.vc_live_order_intents','DELETE') as result"), true);
  await admin.query(await read(serviceAcl));
  check("exchange tables grant only read, insert and update to the service role", await applied(admin, verifyAcl), true);
  await admin.query(await read(serviceAcl));
  check("reapplying exchange grants preserves restricted access", await applied(admin, verifyAcl), true);
  const first = await connect();
  const second = await connect();
  const independent = await connect();
  for (const client of [first, second, independent]) await client.query("set role service_role");
  check("Data API RPC is SECURITY INVOKER",
    await applied(admin, "select not prosecdef as result from pg_proc where oid=$1::regprocedure",
      ["public.vc_live_prepare_spot_pilot_order(uuid,uuid,uuid)"]), true);
  for (const role of ["anon", "authenticated"]) {
    const outsider = await connect();
    await outsider.query("set role " + role);
    await assert.rejects(outsider.query(reserveQuery, reserveArgs(ownerA, accountA, "veto_outside0001")), { code: "42501" });
    await assert.rejects(outsider.query(rotateQuery, rotateArgs(ownerA, accountA)), { code: "42501" });
    await assert.rejects(outsider.query("select encrypted_credentials from public.vc_live_exchange_accounts"), { code: "42501" });
    check(role + " denied both RPCs and direct vault access", true, true);
    await assert.rejects(outsider.query(prepareQuery, [ownerA, liveA, randomUUID()]), { code: "42501" });
    await assert.rejects(outsider.query("select id from vc_live_internal.spot_pilot_approvals"), { code: "42501" });
    await assert.rejects(outsider.query("select vc_live_internal.prepare_spot_pilot_order($1,$2,$3)",
      [ownerA, liveA, randomUUID()]), { code: "42501" });
    check(role + " denied the pilot RPC and approval records", true, true);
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

  await assert.rejects(first.query(claim, [ownerB, liveB, "veto_legacy_live", oldFingerprint]), /MAINNET_DISPATCH_DISABLED/);
  check("legacy dispatch cannot claim a previously reserved LIVE order", true, true);
  check("historic unclaimed reservation remains recoverable",
    await applied(first, observe, [ownerB, "veto_legacy_live", "REJECTED", null, null]), "UPDATED");
  await admin.query("update public.vc_live_order_intents set created_at=now()-interval '1 day' where client_order_id='veto_otherowner'");
  await assert.rejects(first.query(legacyReserveQuery, reserveArgs(ownerB, liveB, "veto_no_approval")), /SPOT_PILOT_APPROVAL_REQUIRED/);
  check("legacy reserve cannot write a new LIVE row", true, true);
  await assert.rejects(first.query("select id from vc_live_internal.spot_pilot_approvals"), { code: "42501" });
  await assert.rejects(first.query("update vc_live_internal.spot_pilot_approvals set revoked_at=null"), { code: "42501" });
  check("service role cannot read or edit operator records directly", true, true);
  for (const [id, options] of [
    ["veto_wide_scope", { window: "16 minutes" }],
    ["veto_wrong_round", { cap: "9.99999999999999" }],
    ["veto_wrong_scale", { quantity: "0.000900001" }],
  ]) {
    await assert.rejects(approvePilot(admin, id, options), { code: "23514" });
    check(id + " rejected by operator approval constraints", true, true);
  }
  const expired = await approvePilot(admin, "veto_expired_main", { age: "11 minutes" });
  await assert.rejects(first.query(prepareQuery, [ownerA, liveA, expired]), /SPOT_PILOT_APPROVAL_INVALID/);
  check("expired operator approval cannot prepare an order", true, true);
  const future = await approvePilot(admin, "veto_future_main", { age: "-2 minutes" });
  await assert.rejects(first.query(prepareQuery, [ownerA, liveA, future]), /SPOT_PILOT_APPROVAL_INVALID/);
  check("future approval cannot prepare an order early", true, true);

  const pilotA = await approvePilot(admin, "veto_first_pilot");
  const pilotB = await approvePilot(admin, "veto_owner_b_pilot", { account: liveB });
  for (const args of [[ownerB, liveB, pilotA], [ownerA, liveB, pilotA], [ownerA, accountA, pilotA], [ownerA, liveA, randomUUID()]]) {
    check("foreign owner, account, mode or nonexistent approval is denied",
      await applied(first, prepareQuery, args), "SPOT_PILOT_APPROVAL_NOT_AVAILABLE");
  }
  await assert.rejects(first.query(`
    insert into public.vc_live_order_intents
      (owner_id,account_id,venue,mode,client_order_id,decision_id,symbol,side,
       quantity,limit_price,reserved_notional_usdt,spot_pilot_approval_id)
    values($1,$2,'binance','live','veto_first_pilot',$3,'BTCUSDT','SELL',0.001,9999.99999999,10,$4)
  `, [ownerA, liveA, decision, pilotA]), /SPOT_PILOT_APPROVAL_INVALID/);
  check("direct service write cannot change the approved side", true, true);
  await admin.query("update public.vc_live_exchange_accounts set credential_fingerprint=$2 where id=$1", [liveA, newFingerprint]);
  await assert.rejects(first.query(prepareQuery, [ownerA, liveA, pilotA]), /SPOT_PILOT_APPROVAL_INVALID/);
  check("credential fingerprint change invalidates the exact approval", true, true);
  await admin.query("update public.vc_live_exchange_accounts set credential_fingerprint=$2,status='PAUSED' where id=$1", [liveA, oldFingerprint]);
  await assert.rejects(first.query(prepareQuery, [ownerA, liveA, pilotA]), /SPOT_PILOT_ACCOUNT_NOT_APPROVED/);
  check("account pause blocks pilot preparation", true, true);
  await admin.query("update public.vc_live_exchange_accounts set status='LIVE_APPROVED',updated_at=clock_timestamp() where id=$1", [liveA]);
  await assert.rejects(first.query(prepareQuery, [ownerA, liveA, pilotA]), /SPOT_PILOT_APPROVAL_INVALID/);
  check("account version change invalidates approvals even with the same credential", true, true);
  const currentPilotA = await approvePilot(admin, "veto_current_pilot");
  const subsequentPilotA = await approvePilot(admin, "veto_subseq_pilot");
  await admin.query(`
    insert into public.vc_live_exchange_incidents(owner_id,account_id,client_order_id,code)
    values ($1,$2,'veto_afterrotate','LEDGER_OBSERVATION_REJECTED')
  `, [ownerA, accountA]);
  await assert.rejects(first.query(prepareQuery, [ownerA, liveA, currentPilotA]), /UNRESOLVED_EXCHANGE_INCIDENT/);
  check("an unresolved incident on a different account of the same owner blocks preparation", true, true);
  await admin.query("update public.vc_live_exchange_incidents set resolved_at=clock_timestamp() where owner_id=$1", [ownerA]);
  // Hold the revocation lock first and verify admission reads the committed result.
  await admin.query("begin");
  await admin.query("update vc_live_internal.spot_pilot_approvals set revoked_at=clock_timestamp() where id=$1", [pilotB]);
  const revokedWait = assert.rejects(independent.query(prepareQuery, [ownerB, liveB, pilotB]), /SPOT_PILOT_APPROVAL_INVALID/);
  const observer = await connect();
  await waitUntilBlocked(observer, independent, admin);
  await admin.query("commit");
  await revokedWait;
  check("revocation that wins the approval lock blocks a racing reservation", true, true);
  const nextPilotB = await approvePilot(admin, "veto_next_owner_b", { account: liveB });
  await first.query("begin");
  check("exact scoped order is reserved locally", await applied(first, prepareQuery, [ownerA, liveA, currentPilotA]), "RESERVED_FOR_PILOT");
  const replayWait = applied(second, prepareQuery, [ownerA, liveA, currentPilotA]);
  await waitUntilBlocked(observer, second, first);
  check("unrelated owner is not blocked by a concurrent reservation",
    await applied(independent, prepareQuery, [ownerB, liveB, nextPilotB]), "RESERVED_FOR_PILOT");
  await first.query("commit");
  check("concurrent replay cannot reserve twice", await replayWait, "PILOT_ALREADY_RESERVED");
  await assert.rejects(second.query(prepareQuery, [ownerA, liveA, subsequentPilotA]), /PENDING_ORDER_RECONCILIATION_REQUIRED/);
  check("one pending Mainnet reservation blocks another for the owner", true, true);
  const [pilotRow] = (await admin.query(`
    select reserved_notional_usdt::text as notional, state, exchange_order_id
    from public.vc_live_order_intents where spot_pilot_approval_id=$1
  `, [currentPilotA])).rows;
  check("exact product uses the ceiling to the ledger scale", pilotRow.notional, "10.00000000");
  check("prepared order remains reserved", pilotRow.state, "RESERVED");
  check("local preparation has no venue order ID", pilotRow.exchange_order_id, null);
  await admin.query("update public.vc_live_order_intents set created_at=now()-interval '1 day' where client_order_id='veto_afterrotate'");
  check("prepared Mainnet order does not spend the owner's Testnet cooldown",
    await applied(first, reserveQuery, reserveArgs(ownerA, accountA, "veto_fresh_sim")), "RESERVED");
  await assert.rejects(first.query(claim, [ownerA, liveA, "veto_current_pilot", oldFingerprint]), /MAINNET_DISPATCH_DISABLED/);
  await assert.rejects(first.query(observe, [ownerA, "veto_current_pilot", "FILLED", "fake-id", "0.001"]));
  await assert.rejects(first.query("update public.vc_live_order_intents set quantity=0.002 where spot_pilot_approval_id=$1", [currentPilotA]), /SPOT_PILOT_IMMUTABLE_IDENTITY/);
  check("claim, fake fill and intent mutation are rejected", true, true);
  check("trusted service can close the unsubmitted reserve without a venue ID",
    await applied(first, observe, [ownerA, "veto_current_pilot", "REJECTED", null, null]), "UPDATED");
  await assert.rejects(first.query("update public.vc_live_order_intents set state='OPEN' where spot_pilot_approval_id=$1", [currentPilotA]), /MAINNET_DISPATCH_DISABLED/);
  check("terminal local reservation cannot be reported as an open order", true, true);
  check("terminal local reservation still consumes the approval",
    await applied(first, prepareQuery, [ownerA, liveA, currentPilotA]), "PILOT_ALREADY_RESERVED");
  await admin.query("update vc_live_internal.spot_pilot_approvals set revoked_at=clock_timestamp() where id=$1", [currentPilotA]);
  check("lost reservation response remains recoverable after consent is revoked",
    await applied(first, prepareQuery, [ownerA, liveA, currentPilotA]), "PILOT_ALREADY_RESERVED");
  check("revoked approval replay never creates another row",
    (await admin.query("select count(*)::int as total from public.vc_live_order_intents where spot_pilot_approval_id=$1", [currentPilotA])).rows[0].total, 1);
  await first.query("begin");
  check("successor approval can reserve after terminal close",
    await applied(first, prepareQuery, [ownerA, liveA, subsequentPilotA]), "RESERVED_FOR_PILOT");
  await first.query("rollback");
  check("rollback restores the approval and leaves no orphan reservation",
    await applied(first, prepareQuery, [ownerA, liveA, subsequentPilotA]), "RESERVED_FOR_PILOT");
  await assert.rejects(first.query("update public.vc_live_order_intents set mode='live' where client_order_id='veto_afterrotate'"), /SPOT_PILOT_IMMUTABLE_IDENTITY/);
  check("Testnet history cannot be relabelled Mainnet", true, true);

  await Promise.all(clients.splice(0).map(client => client.end()));
  // Simulate a worker/session restart by discarding all active DB sessions.
  const restarted = await connect();
  const durable = await restarted.query(`
   select state,executed_quantity::text as executed from public.vc_live_order_intents where client_order_id=$1
  `, ["veto_afterrotate"]);
  check("committed cancel-with-fill survives a session restart", durable.rows[0].state, "PARTIALLY_FILLED_CANCELLED");
  check("committed cumulative quantity is retained", durable.rows[0].executed, "0.00040000");
  await restarted.query("set role service_role");
  check("approval cannot be replayed after a session restart",
    await applied(restarted, prepareQuery, [ownerA, liveA, subsequentPilotA]), "PILOT_ALREADY_RESERVED");
  const operator = await connect();
  const claimant = await connect();
  await claimant.query("set role service_role");
  await operator.query(await read("supabase/charts-migrations/20261119210000_vc_binance_spot_pilot_claim.sql"));
  await operator.query(await read("supabase/charts-migrations/20261119210000_vc_binance_spot_pilot_claim.sql"));
  const pilotClaim = "select public.vc_live_claim_binance_spot_pilot($1,$2,$3,$4,$5) as result";
  const pilotRead = "select public.vc_live_read_binance_spot_pilot($1,$2,$3) as result";
  await assert.rejects(claimant.query("select * from vc_live_internal.spot_pilot_dispatch_claims"), {code:"42501"});
  const untrusted = await connect();
  await untrusted.query("set role authenticated");
  await assert.rejects(untrusted.query(pilotClaim,[ownerA,liveA,subsequentPilotA,oldFingerprint,{}]), {code:"42501"});
  check("Mainnet claim ticket and RPC are inaccessible to authenticated role",true,true);
  check("existing reserve cannot dispatch on mismatched confirmed terms",
    await applied(claimant,pilotClaim,[ownerA,liveA,subsequentPilotA,oldFingerprint,{}]),"SPOT_PILOT_APPROVAL_INVALID");
  await assert.rejects(claimant.query("update public.vc_live_order_intents set state='DISPATCHING' where spot_pilot_approval_id=$1",[subsequentPilotA]),/MAINNET_DISPATCH_DISABLED/);
  await applied(claimant,observe,[ownerA,"veto_subseq_pilot","REJECTED",null,null]);

  const executionApproval = await approvePilot(operator,"veto_binance_exec");
  const preview = await applied(claimant,pilotRead,[ownerA,liveA,executionApproval]);
  check("pilot preview exposes exact symbol and no encrypted credentials",preview.symbol,"BTCUSDT");
  check("wrong owner cannot read preview",await applied(claimant,pilotRead,[ownerB,liveA,executionApproval]),null);
  const terms={...preview,expiresAt:Date.parse(preview.expiresAt)};
  check("matching consent creates the Mainnet reserve",await applied(claimant,prepareQuery,[ownerA,liveA,executionApproval]),"RESERVED_FOR_PILOT");
  check("claim is bound to exact terms, including price",
    await applied(claimant,pilotClaim,[ownerA,liveA,executionApproval,oldFingerprint,{...terms,limitPrice:"10000"}]),"SPOT_PILOT_APPROVAL_INVALID");
  check("different key cannot claim the approved spot order",
    await applied(claimant,pilotClaim,[ownerA,liveA,executionApproval,newFingerprint,terms]),"EXCHANGE_KEY_CHANGED");

  await claimant.query("begin");
  check("one exact Binance Mainnet order receives durable dispatch authority",
    await applied(claimant,pilotClaim,[ownerA,liveA,executionApproval,oldFingerprint,terms]),"CLAIMED");
  const race=applied(restarted,pilotClaim,[ownerA,liveA,executionApproval,oldFingerprint,terms]);
  await waitUntilBlocked(operator,restarted,claimant);
  await claimant.query("commit");
  check("concurrent claim cannot authorize a second send",await race,"ORDER_ALREADY_DISPATCHED_OR_TERMINAL");
  check("claim permits immutable venue ACK",
    await applied(claimant,observe,[ownerA,"veto_binance_exec","ACKNOWLEDGED","venue-order-1",null]),"UPDATED");
  check("claim permits actual partial fill receipt",
    await applied(claimant,observe,[ownerA,"veto_binance_exec","PARTIALLY_FILLED_CANCELLED","venue-order-1","0.0004"]),"UPDATED");
  check("terminal state cannot be overwritten",
    await applied(claimant,observe,[ownerA,"veto_binance_exec","UNKNOWN",null,null]),"ALREADY_TERMINAL");

  const revoked = await approvePilot(operator,"veto_revoked_claim");
  const revTerms=await applied(claimant,pilotRead,[ownerA,liveA,revoked]);
  await applied(claimant,prepareQuery,[ownerA,liveA,revoked]);
  await operator.query("begin");
  await operator.query("update vc_live_internal.spot_pilot_approvals set revoked_at=clock_timestamp() where id=$1",[revoked]);
  const revokedClaim=applied(claimant,pilotClaim,[ownerA,liveA,revoked,oldFingerprint,{...revTerms,expiresAt:Date.parse(revTerms.expiresAt)}]);
  await waitUntilBlocked(restarted,claimant,operator);
  await operator.query("commit");
  check("revocation that commits before claim blocks dispatch",await revokedClaim,"SPOT_PILOT_APPROVAL_INVALID");
  const automationMigration = await read("supabase/charts-migrations/20261119220000_vc_binance_spot_automation.sql");
  await operator.query(automationMigration);
  await operator.query(automationMigration);
  const enroll = "select public.vc_live_enroll_binance_spot_automation($1,$2,$3,$4,$5,$6,$7) as result";
  const authorize = "select public.vc_live_authorize_binance_spot_automation($1,$2,$3,$4,$5,$6,$7,$8) as result";
  const stop = "select public.vc_live_stop_binance_spot_automation($1,$2) as result";
  const readMandate = "select public.vc_live_read_binance_spot_automation($1) as result";
  const ownerC = randomUUID();
  await operator.query("insert into auth.users(id) values ($1)",[ownerC]);
  const enrollment = [ownerC,changedCiphertext,newFingerprint,"veto","BTCUSDT",15,15];
  await assert.rejects(untrusted.query(enroll,enrollment), {code:"42501"});
  await assert.rejects(claimant.query("select * from vc_live_internal.spot_automation_mandates"), {code:"42501"});
  check("invalid owner budget is rejected", (await applied(claimant,enroll,[...enrollment.slice(0,5),20,10])).code,"INVALID_AUTOMATION_TERMS");
  const mandate = await applied(claimant,enroll,enrollment);
  check("owner consent records a durable mandate",mandate.code,"CONSENT_RECORDED");
  check("enrollment cannot replace a connected account", (await applied(claimant,enroll,enrollment)).code,"MAINNET_CONNECTION_EXISTS");
  check("another owner cannot see or stop the mandate",await applied(restarted,stop,[ownerA,mandate.accountId]),false);
  check("another owner cannot list the mandate",await applied(restarted,readMandate,[ownerA]),null);
  const signal = (version="quant-1", id=randomUUID(), date=new Date(),symbol="BTCUSDT",size="0.001")=>
   [mandate.accountId,version,id,date,symbol,"BUY",size,"10000"];
  await assert.rejects(untrusted.query(authorize,signal()), {code:"42501"});
  check("consent alone cannot authorize a trade",await applied(claimant,authorize,signal()),null);
  await operator.query("update public.vc_live_exchange_accounts set status='LIVE_APPROVED' where id=$1",[mandate.accountId]);
  check("approved account without an approved strategy cannot send",await applied(claimant,authorize,signal()),null);
  await operator.query(`insert into vc_live_internal.spot_automation_releases
   (mandate_id,strategy_version,account_updated_at,operator_ref,expires_at)
   select $1,'quant-1',updated_at,'qa only',clock_timestamp()+interval '10 minutes'
    from public.vc_live_exchange_accounts where id=$2`,[mandate.mandateId,mandate.accountId]);
  check("wrong strategy release is rejected",await applied(claimant,authorize,signal("old")),null);
  check("stale signal is rejected",await applied(claimant,authorize,signal("quant-1",randomUUID(),new Date(Date.now()-120000))),null);
  check("wrong market is rejected",await applied(claimant,authorize,signal("quant-1",randomUUID(),new Date(),"ETHUSDT")),null);
  check("wrong order sizing is rejected",await applied(claimant,authorize,signal("quant-1",randomUUID(),new Date(),"BTCUSDT","0.002")),null);
  const event=signal();
  const automatic = await applied(claimant,authorize,event);
  check("released strategy obtains a unique approval without manual confirmation",automatic.ownerId,ownerC);
  check("same strategy event cannot mint a second approval",await applied(restarted,authorize,event),null);
  const autoRead=async approval=>{
    const {automationMandateId,...autoTerms}=await applied(claimant,pilotRead,[ownerC,mandate.accountId,approval.approvalId]);
    assert.equal(automationMandateId,mandate.mandateId);
    return {...autoTerms,expiresAt:Date.parse(autoTerms.expiresAt)};
  };
  const sellFirst = signal();
  sellFirst[5] = "SELL";
  const sellApproval = await applied(claimant,authorize,sellFirst);
  const sellTerms = await autoRead(sellApproval);
  await applied(claimant,prepareQuery,[ownerC,mandate.accountId,sellApproval.approvalId]);
  await assert.rejects(claimant.query(pilotClaim,[ownerC,mandate.accountId,sellApproval.approvalId,newFingerprint,sellTerms]),/AUTOMATION_POSITION_LIMIT/);
  await applied(claimant,observe,[ownerC,sellTerms.clientOrderId,"REJECTED",null,null]);
  check("automation cannot sell pre-existing exchange inventory",true,true);
  const autoTerms=await autoRead(automatic);
  const claimArgs=approval=>[ownerC,mandate.accountId,approval.approvalId];
  check("automation reservation commits before dispatch",
    await applied(claimant,prepareQuery,claimArgs(automatic)),"RESERVED_FOR_PILOT");
  check("automation can claim after authorization",
    await applied(claimant,pilotClaim,[...claimArgs(automatic),newFingerprint,autoTerms]),"CLAIMED");
  await applied(claimant,observe,[ownerC,autoTerms.clientOrderId,"REJECTED",null,null]);
  const overBudget = await applied(claimant,authorize,signal());
  const overBudgetTerms=await autoRead(overBudget);
  await applied(claimant,prepareQuery,claimArgs(overBudget));
  await assert.rejects(claimant.query(pilotClaim,[...claimArgs(overBudget),newFingerprint,overBudgetTerms]),/AUTOMATION_DAILY_LIMIT/);
  await applied(claimant,observe,[ownerC,overBudgetTerms.clientOrderId,"REJECTED",null,null]);
  check("daily budget blocks dispatch at the transaction boundary",true,true);
  const afterStop=await applied(claimant,authorize,signal());
  const afterStopTerms=await autoRead(afterStop);
  await applied(claimant,prepareQuery,claimArgs(afterStop));
  await restarted.query("begin");
  check("owner stops automation without touching private strategy release",await applied(restarted,stop,[ownerC,mandate.accountId]),true);
  const stopRace=assert.rejects(claimant.query(pilotClaim,[...claimArgs(afterStop),newFingerprint,afterStopTerms]),/AUTOMATION_NOT_AUTHORIZED/);
  await waitUntilBlocked(operator,claimant,restarted);
  await restarted.query("commit");
  await stopRace;
  check("committed stop wins against an in-flight dispatch claim",true,true);
  check("revoked consent survives a different database session",(await applied(claimant,readMandate,[ownerC])).status,"STOPPED");
  check("stopped mandate rejects new strategy signals",await applied(claimant,authorize,signal()),null);
  await operator.query(await read("supabase/charts-migrations/20261120110000_vc_helix_spot_reconciliation_target.sql"));
  const helixTarget = "select public.vc_helix_spot_reconciliation_target($1,$2) as result";
  await assert.rejects(untrusted.query(helixTarget,[mandate.accountId,event[2]]),{code:"42501"});
  check("HELIX recovery target is unavailable to authenticated clients",true,true);
  check("HELIX recovery cannot cross into standard VETO bot orders",await applied(claimant,helixTarget,[mandate.accountId,event[2]]),null);
  const ownerD=randomUUID();
  await operator.query("insert into auth.users(id) values ($1)",[ownerD]);
  const helix=await applied(claimant,enroll,[ownerD,changedCiphertext,newFingerprint,"helix","BTCUSDT",15,15]);
  await operator.query("update public.vc_live_exchange_accounts set status='LIVE_APPROVED' where id=$1",[helix.accountId]);
  await operator.query(`insert into vc_live_internal.spot_automation_releases
   (mandate_id,strategy_version,account_updated_at,operator_ref,expires_at)
   select $1,'quant-1',updated_at,'qa only',clock_timestamp()+interval '10 minutes'
    from public.vc_live_exchange_accounts where id=$2`,[helix.mandateId,helix.accountId]);
  const draft=signal();
  draft[0]=helix.accountId;
  const decisionApproval=await applied(claimant,authorize,draft);
  check("a HELIX decision has no reconciliation target before a ledger row exists",
    await applied(claimant,helixTarget,[helix.accountId,draft[2]]),null);
  const helixPreview=await applied(claimant,pilotRead,[ownerD,helix.accountId,decisionApproval.approvalId]);
  check("HELIX approval reserves through the existing live ledger",
    await applied(claimant,prepareQuery,[ownerD,helix.accountId,decisionApproval.approvalId]),"RESERVED_FOR_PILOT");
  const target=await applied(claimant,helixTarget,[helix.accountId,draft[2]]);
  check("recovery resolves the exact durable client order",target.clientOrderId,helixPreview.clientOrderId);
  check("recovery rejects a different account",await applied(claimant,helixTarget,[mandate.accountId,draft[2]]),null);
  await applied(restarted,stop,[ownerD,helix.accountId]);
  const revokedTarget=await applied(claimant,helixTarget,[helix.accountId,draft[2]]);
  check("recovery still observes the original order after owner stop",revokedTarget.clientOrderId,target.clientOrderId);
  await operator.query(await read("supabase/charts-migrations/20261120120000_vc_helix_spot_outcome_recovery.sql"));
  const recover = "select public.vc_helix_spot_recover_decision($1,$2,$3) as result";
  const old = new Date(Date.now()-120000);
  await assert.rejects(untrusted.query(recover,[helix.accountId,draft[2],old]),{code:"42501"});
  await assert.rejects(claimant.query("select * from vc_live_internal.helix_spot_closed_decisions"),{code:"42501"});
  check("worker recovery cannot release a fresh decision",
    await applied(claimant,recover,[helix.accountId,randomUUID(),new Date()]),null);
  check("worker recovery cannot release another product's decision",
    await applied(claimant,recover,[mandate.accountId,event[2],old]),null);
  check("a durable HELIX order takes precedence after owner stop",
    (await applied(claimant,recover,[helix.accountId,draft[2],old])).clientOrderId,target.clientOrderId);
  const restoreHelixConsent="update vc_live_internal.spot_automation_mandates set revoked_at=null where id=$1";
  await operator.query(restoreHelixConsent,[helix.mandateId]);
  const expiredDecision=[helix.accountId,"quant-1",randomUUID(),new Date(),"BTCUSDT","BUY","0.001","10000"];
  const outstanding=await applied(claimant,authorize,expiredDecision);
  check("recovery cannot close an unexpired approval without a reservation",
    await applied(claimant,recover,[helix.accountId,expiredDecision[2],old]),null);
  await operator.query(`update vc_live_internal.spot_pilot_approvals
    set approved_at=now()-interval '2 minutes',expires_at=now()-interval '1 minute' where id=$1`,
    [outstanding.approvalId]);
  check("expired approval without a ledger row is proven unsent",
    (await applied(claimant,recover,[helix.accountId,expiredDecision[2],old])).outcome,"NEVER_RESERVED");
  const missing=[...expiredDecision];
  missing[2]=randomUUID();
  await restarted.query("begin");
  check("a lost request with no reservation can be fenced",
    (await applied(restarted,recover,[helix.accountId,missing[2],old])).outcome,"NEVER_RESERVED");
  missing[3]=new Date();
  const fencedReplay=applied(claimant,authorize,missing);
  await waitUntilBlocked(operator,claimant,restarted);
  await restarted.query("commit");
  check("a concurrent late request cannot authorize a fenced decision",await fencedReplay,null);
  check("the fence stays idempotent after the process restarts",
    (await applied(claimant,recover,[helix.accountId,missing[2],old])).outcome,"NEVER_RESERVED");
  const futuresMigration=await read("supabase/charts-migrations/20261119230000_vc_perpetual_worker_ledger.sql");
  await operator.query(futuresMigration);
  await operator.query(futuresMigration);
  const takePerp="select public.vc_perp_take_job() as result";
  const updatePerp="select public.vc_perp_update_job($1,$2,$3,$4) as result";
  await assert.rejects(untrusted.query(takePerp),{code:"42501"});
  await assert.rejects(claimant.query("select 1 from vc_live_internal.perpetual_jobs"),{code:"42501"});
  check("perpetual jobs are private",true,true);
  const enqueuePerp=async(approved,id=randomUUID())=>{
   await operator.query(`insert into vc_live_internal.perpetual_jobs
    (id,owner_id,account_id,venue,base,decision_id,credential_fingerprint,account_version,side,action,
     quantity,limit_price,stop_price,leverage,max_notional,max_loss,expires_at,dispatch_authorized)
    select $1,owner_id,id,venue,'BTC',$1,credential_fingerprint,updated_at,'BUY','OPEN',
     0.003,50000,49800,5,200,2,clock_timestamp()+interval '1 minute',$2
    from public.vc_live_exchange_accounts where id=$3`,[id,approved,liveA]);
   return id;
  };
  const perpetualStep=(client,job,step,body)=>applied(client,updatePerp,[job.id,job.leaseToken,step,body]);
  const validWindow=()=>({validUntil:Date.now()+4000});
  const shadowId=await enqueuePerp(false);
  const shadow=await applied(claimant,takePerp,[]);
  check("queue binds a stable client order identity",shadow.intent.clientId,shadowId.replaceAll("-",""));
  check("shadow job cannot dispatch",await perpetualStep(claimant,shadow,"dispatch",validWindow()),false);
  check("shadow risk receipt persists",await perpetualStep(claimant,shadow,"prepare",{state:"CHECKED",reason:"SHADOW_PREFLIGHT_PASSED"}),true);
  await assert.rejects(enqueuePerp(false,shadowId),{code:"23505"});
  check("duplicate decision id cannot re-enter",true,true);

  await enqueuePerp(true);
  const [leaseA,leaseB]=await Promise.all([applied(claimant,takePerp,[]),applied(restarted,takePerp,[])]);
  const leased=leaseA??leaseB;
  check("two workers receive only one lease",Number(Boolean(leaseA))+Number(Boolean(leaseB)),1);
  check("expired evidence blocks dispatch",await perpetualStep(claimant,leased,"dispatch",{validUntil:Date.now()-1}),false);
  check("dispatch is persisted before exchange request",await perpetualStep(claimant,leased,"dispatch",validWindow()),true);
  check("same lease cannot claim a second send",await perpetualStep(claimant,leased,"dispatch",validWindow()),false);
  await assert.rejects(enqueuePerp(true),{code:"23505"});
  await assert.rejects(operator.query("update public.vc_live_exchange_accounts set encrypted_credentials='fixture-changed' where id=$1",[liveA]),/PERPETUAL_RECONCILIATION_REQUIRED/);
  check("unsettled futures order blocks a new job and preserves the reconciliation key",true,true);
  await operator.query("update vc_live_internal.perpetual_jobs set lease_until=clock_timestamp()-interval '1 second' where id=$1",[leased.id]);
  const recovery=await applied(restarted,takePerp,[]);
  check("a restarted process claims reconciliation only",recovery.state,"DISPATCHING");
  check("the prior worker loses its lease",await perpetualStep(claimant,leased,"defer",{}),false);
  check("the replacement worker cannot send again",await perpetualStep(restarted,recovery,"dispatch",validWindow()),false);
  check("partial execution is durable",await perpetualStep(restarted,recovery,"observe",
    {state:"PARTIAL",exchangeOrderId:"123",filled:"0.002"}),true);
  await operator.query("update vc_live_internal.perpetual_jobs set next_poll=clock_timestamp() where id=$1",[leased.id]);
  const secondRead=await applied(claimant,takePerp,[]);
  check("a smaller fill is rejected",await perpetualStep(claimant,secondRead,"observe",
    {state:"PARTIAL",exchangeOrderId:"123",filled:"0.001"}),false);
  check("an order id mismatch is rejected",await perpetualStep(claimant,secondRead,"observe",
    {state:"FILLED",exchangeOrderId:"124",filled:"0.003"}),false);
  check("final partial close is persisted",await perpetualStep(claimant,secondRead,"observe",
    {state:"PARTIAL_CANCELLED",exchangeOrderId:"123",filled:"0.002"}),true);
  check("settled job is not eligible for a new lease",await applied(restarted,takePerp,[]),null);
  // Execute the real worker against PostgreSQL and a simulated signed venue.
  const jobId=await enqueuePerp(true);
  let dispatchAttempts=0;
  const workerTick=client=>runPerpetualWorkerTick({
   enabled:true,
   queue:{
    take:()=>applied(client,takePerp,[]),
    update:(job,step,payload)=>perpetualStep(client,job,step,payload),
   },
   async account(job){
    assert.equal(job.ownerId,ownerA);
    return {venue:"binance",credentials:{apiKey:"isolated-fixture-key",apiSecret:"isolated-fixture-secret"}};
   },
   async fetcher(url,init){
    if(init.method==="POST"){
     dispatchAttempts++;
     const state=await applied(operator,"select state as result from vc_live_internal.perpetual_jobs where id=$1",[jobId]);
     assert.equal(state,"DISPATCHING");
     throw Error("simulated ambiguous venue response");
    }
    return binance(url,jobId.replaceAll("-",""));
   },
  });
  check("worker persists unknown after the venue takes a request",await workerTick(claimant),"RECONCILIATION_PENDING");
  await operator.query("update vc_live_internal.perpetual_jobs set next_poll=clock_timestamp() where id=$1",[jobId]);
  check("a replacement worker resolves the original order after losing the ACK",await workerTick(restarted),"FILLED");
  check("exactly one exchange POST across both worker sessions",dispatchAttempts,1);
  {
  await operator.query(await read("supabase/charts-migrations/20261120140000_vc_live_bot_controls.sql"));
  await operator.query(await read("supabase/charts-migrations/20261120150000_vc_binance_futures_fill_receipts.sql"));
  await operator.query(await read("supabase/charts-migrations/20261120160000_vc_binance_futures_protection.sql"));
  await operator.query(await read("supabase/charts-migrations/20261120161000_vc_binance_futures_strategy_queue.sql"));
  const control="select public.vc_live_control_bot($1,$2,$3,$4,$5,$6) as result";
  const readRuns="select public.vc_live_read_bot_runs($1) as result";
  const proof="select public.vc_live_issue_bot_trade_receipt($1,$2,$3,$4,$5) as result";
  const storeFutures="select public.vc_live_store_binance_futures_key($1,$2,$3,$4) as result";
  const managedPerp="select public.vc_perp_update_managed_job($1,$2,$3,$4) as result";
  const managedSpot="select public.vc_live_claim_managed_spot($1,$2,$3,$4,$5) as result";
  const trader=randomUUID(),other=randomUUID(),identity="f".repeat(64);
  await operator.query("insert into auth.users(id) values($1),($2)",[trader,other]);
  await assert.rejects(untrusted.query(readRuns,[trader]),{code:"42501"});
  await assert.rejects(claimant.query("select * from vc_live_internal.bot_market_releases"),{code:"42501"});
  const fut=await applied(claimant,storeFutures,[trader,changedCiphertext,newFingerprint,identity]);
  check("futures key registration starts pending",fut.code,"BOT_TRADE_KEY_VERIFIED");
  check("another VETO account cannot reuse the same venue identity",
    (await applied(claimant,storeFutures,[other,changedCiphertext,oldFingerprint,identity])).code,"BOT_TRADE_IDENTITY_IN_USE");
  check("duplicated venue identity rolls back the vault insert",await applied(operator,
    "select count(*)::int as result from public.vc_live_exchange_accounts where owner_id=$1",[other]),0);
  const terms={base:"BTC",strategy:"VELOCITY",capital:"100",maxNotional:"250",maxRisk:"5",
   maxDailyLoss:"10",maxDrawdown:"20",leverage:5,stopBps:100,takeProfitBps:200};
  const act=(c,who,account,market,op,rev,terms={})=>applied(c,control,[who,account,market,op,rev,terms]);
  check("cross-owner bot configuration is rejected",
   (await act(claimant,other,fut.accountId,"futures","configure",0,terms)).code,"BOT_ACCOUNT_NOT_FOUND");
  check("misordered drawdown limits are rejected",
   (await act(claimant,trader,fut.accountId,"futures","configure",0,{...terms,maxDrawdown:"1"})).code,"INVALID_BOT_TERMS");
  check("HELIX configuration requires a verified entitlement",
   (await act(claimant,trader,fut.accountId,"futures","configure",0,{...terms,strategy:"HELIX"})).code,"HELIX_ACCESS_REQUIRED");
  const configured=await act(claimant,trader,fut.accountId,"futures","configure",0,terms);
  check("customer can save Futures capital, strategy and risk",configured.run.state,"DRAFT");
  check("second customer sees zero private runs",(await applied(claimant,readRuns,[other])).length,0);
  const releaseId=randomUUID();
  check("no platform release means no Start",(await act(claimant,trader,fut.accountId,"futures","start",1,
   {consent:true,releaseId})).code,"BOT_PLATFORM_RELEASE_REQUIRED");
  const releaseSQL=`insert into vc_live_internal.bot_market_releases
    (id,venue,market,strategy,strategy_version,evidence_sha,evidence_checks,expires_at,max_notional,max_risk,max_leverage)
    values($1,'binance',$2,'VELOCITY',$3,$4,array['mainnet_account','mainnet_lifecycle','native_protection',
           'position_accounting','worker_recovery','tenant_isolation','render_egress'],now()+interval '1 hour',$5,$6,$7)`;
  await operator.query(releaseSQL,[releaseId,"futures","velocity-fut-v1","a".repeat(64),250,5,5]);
  check("platform approval cannot substitute for client consent",
    (await act(claimant,trader,fut.accountId,"futures","start",1,{consent:false,releaseId})).code,"BOT_CONSENT_REQUIRED");
  const started=await act(claimant,trader,fut.accountId,"futures","start",1,{consent:true,releaseId});
  check("independent approvals arm the customer Futures run",started.run.state,"RUNNING");
  check("started key cannot be deleted while needed for recovery",await (async()=>{
   try{await operator.query("update public.vc_live_exchange_accounts set status='REVOKED' where id=$1",[fut.accountId]);return false;}
   catch(error){return error.message==="BOT_SETTLEMENT_REQUIRED";}
  })(),true);
  const futureManagedId=randomUUID();
  await operator.query(`insert into vc_live_internal.perpetual_jobs
    (id,owner_id,account_id,venue,base,decision_id,credential_fingerprint,account_version,side,action,
     quantity,limit_price,stop_price,leverage,max_notional,max_loss,expires_at,dispatch_authorized,
     bot_run_id,bot_revision,bot_strategy_version)
    select $1,owner_id,id,venue,'BTC',$1,credential_fingerprint,updated_at,'BUY','OPEN',
     0.003,50000,49800,5,200,2,clock_timestamp()+interval '1 minute',true,$2,$3,'velocity-fut-v1'
    from public.vc_live_exchange_accounts where id=$4`,[futureManagedId,started.run.id,started.run.revision,fut.accountId]);
  const managedLease=await applied(claimant,takePerp,[]);
  const managedArgs=[futureManagedId,managedLease.leaseToken,"dispatch",validWindow()];
  await assert.rejects(claimant.query(managedPerp,managedArgs),/BOT_RISK_EVIDENCE_REQUIRED/);
  check("Futures dispatch fails closed without signed risk evidence",true,true);
  const receipt=`insert into vc_live_internal.live_bot_risk_receipts
    values($1,$2,clock_timestamp(),(clock_timestamp() at time zone 'UTC')::date,100,100,$3,0,0)
    on conflict(run_id) do update set observed_at=clock_timestamp(),day_loss=excluded.day_loss`;
  await operator.query(receipt,[started.run.id,started.run.revision,10]);
  await assert.rejects(claimant.query(managedPerp,[...managedArgs.slice(0,3),validWindow()]),/BOT_RISK_LIMIT_EXCEEDED/);
  check("daily loss ceiling blocks Futures order in transaction",true,true);
  await operator.query(receipt,[started.run.id,started.run.revision,0]);
  check("fresh account risk and current revision permit durable Futures claim",
    await applied(claimant,managedPerp,[...managedArgs.slice(0,3),validWindow()]),true);
  await operator.query("update vc_live_internal.perpetual_jobs set lease_until=clock_timestamp()-interval '1 second' where id=$1",[futureManagedId]);
  const postRestart=await applied(restarted,takePerp,[]);
  check("managed Futures restart retains original order identity",postRestart.intent.clientId,managedLease.intent.clientId);
  check("post-restart managed Futures can only reconcile",
    await applied(restarted,managedPerp,[futureManagedId,postRestart.leaseToken,"dispatch",validWindow()]),false);
  check("replacement worker cannot mark an ambiguous Futures order unsent",
    await applied(restarted,managedPerp,[futureManagedId,postRestart.leaseToken,"unsent",{}]),false);
  await perpetualStep(restarted,postRestart,"observe",{state:"PARTIAL_CANCELLED",exchangeOrderId:"99",filled:"0.002"});
  const protectTake="select public.vc_live_take_futures_protection() as result";
  const protectUpdate="select public.vc_live_update_futures_protection($1,$2,$3,$4) as result";
  const protectionStep=(client,job,step,data)=>applied(client,protectUpdate,[job.id,job.lease,step,data]);
  const nextProtection=async(client)=>{
   await operator.query("update vc_live_internal.binance_futures_positions set next_poll=clock_timestamp() where entry_id=$1",[futureManagedId]);
   return applied(client,protectTake,[]);
  };
  await assert.rejects(untrusted.query(protectTake),{code:"42501"});
  await assert.rejects(claimant.query("select * from vc_live_internal.binance_futures_protection"),{code:"42501"});
  const firstProtection=await nextProtection(claimant);
  check("partial IOC gets protection proportional to the verified fill",firstProtection.quantity,"0.002");
  const stopLeg=firstProtection.legs.find(x=>x.kind==="STOP");
  const takeLeg=firstProtection.legs.find(x=>x.kind==="TAKE");
  check("protection lease is exclusive",await applied(restarted,protectTake,[]),null);
  check("take profit cannot be sent before the stop",await protectionStep(claimant,firstProtection,"send",
   {...validWindow(),leg:takeLeg.id,trigger:"51000"}),false);
  check("stop cannot expand the admitted trigger",await protectionStep(claimant,firstProtection,"send",
   {...validWindow(),leg:stopLeg.id,trigger:"49799"}),false);
  check("Pause blocks new entries and leaves the protection queue intact",
   (await act(restarted,trader,fut.accountId,"futures","pause",started.run.revision)).run.state,"PAUSED");
  check("paused account can register a protective stop",await protectionStep(claimant,firstProtection,"send",
   {...validWindow(),leg:stopLeg.id,trigger:"49800"}),true);
  await operator.query("update vc_live_internal.binance_futures_positions set lease_until=clock_timestamp() where entry_id=$1",[futureManagedId]);
  const resumedProtection=await nextProtection(restarted);
  check("restart retains the original stop order identifier",
   resumedProtection.legs.find(x=>x.kind==="STOP").clientId,stopLeg.clientId);
  check("replacement cannot resend an uncertain stop",await protectionStep(restarted,resumedProtection,"send",
   {...validWindow(),leg:stopLeg.id,trigger:"49800"}),false);
  check("replacement cannot declare an uncertain stop unsent",await protectionStep(restarted,resumedProtection,"defer",
   {leg:stopLeg.id,unsent:"send",reason:"PROTECTION_POSITION_STALE"}),false);
  check("replacement can reconcile the original exchange stop",await protectionStep(restarted,resumedProtection,"observe",
   {leg:stopLeg.id,venueId:"1000",status:"NEW",childId:null}),true);
  check("Stop preserves existing protection",
   (await act(restarted,trader,fut.accountId,"futures","stop",started.run.revision+1)).run.state,"STOPPED");
  check("Emergency Stop latches with an existing managed position",
   (await act(restarted,trader,fut.accountId,"futures","emergency",0)).run.state,"EMERGENCY");
  await assert.rejects(operator.query("update public.vc_live_exchange_accounts set status='REVOKED' where id=$1",[fut.accountId]),
   /FUTURES_POSITION_SETTLEMENT_REQUIRED|BOT_SETTLEMENT_REQUIRED|FUTURES_FILL_RECONCILIATION_REQUIRED/);
  check("unsettled protection retains the account's key",true,true);
  const fillTake="select public.vc_live_take_binance_futures_fills() as result";
  const fillSave="select public.vc_live_save_binance_futures_fills($1,$2,$3) as result";
  const fillRead="select public.vc_live_read_managed_futures_ledger($1) as result";
  await assert.rejects(untrusted.query(fillRead,[trader]),{code:"42501"});
  const fillJob=await applied(claimant,fillTake,[]);
  check("filled Futures job leases signed accounting evidence",fillJob.orderId,"99");
  check("another instance cannot lease the same accounting job",await applied(restarted,fillTake,[]),null);
  const rows=[
   {id:"91",stamp:Date.now(),quantity:"0.001",price:"50000",quote:"50",pnl:"0.25",fee:"0.01",feeAsset:"USDT"},
   {id:"92",stamp:Date.now(),quantity:"0.001",price:"50000",quote:"50",pnl:"-0.10",fee:"0.0001",feeAsset:"BNB"},
  ];
  check("wrong accounting lease is rejected",
   await applied(claimant,fillSave,[fillJob.id,randomUUID(),JSON.stringify(rows)]),false);
  check("partial evidence cannot settle the job",
   await applied(claimant,fillSave,[fillJob.id,fillJob.lease,JSON.stringify(rows.slice(0,1))]),false);
  check("all signed fills settle the known quantity",
   await applied(claimant,fillSave,[fillJob.id,fillJob.lease,JSON.stringify(rows)]),true);
  check("a verified accounting lease cannot be replayed",
   await applied(claimant,fillSave,[fillJob.id,fillJob.lease,JSON.stringify(rows)]),false);
  const ledger=(await applied(claimant,fillRead,[trader]))[0];
  check("Futures ledger stores exact exchange realized PnL",ledger.realizedPnl,"0.15");
  assert.deepEqual(ledger.fees,{USDT:"0.01",BNB:"0.0001"});
  check("Futures fees are grouped without a cross-currency estimate",true,true);
  check("another customer cannot see the Futures ledger",(await applied(claimant,fillRead,[other])).length,0);
  const protectionWithEntry=await nextProtection(restarted);
  check("TP uses the signed fill price after accounting verification",protectionWithEntry.entryPrice,"50000");
  check("native take profit can be installed after Emergency Stop without reopening",
   await protectionStep(restarted,protectionWithEntry,"send",{...validWindow(),leg:takeLeg.id,trigger:"51000"}),true);
  check("take profit identity is persisted",await protectionStep(restarted,protectionWithEntry,"observe",
   {leg:takeLeg.id,venueId:"1001",status:"NEW",childId:null}),true);
  const triggered=await nextProtection(restarted);
  check("terminal conditional state captures the executable child order",
   await protectionStep(restarted,triggered,"observe",{leg:takeLeg.id,venueId:"1001",status:"FINISHED",childId:"1002"}),true);
  const settling=await nextProtection(restarted);
  check("cross-leg child identity cannot update accounting",await protectionStep(restarted,settling,"child",
   {leg:stopLeg.id,childId:"1002",filled:"0.002"}),false);
  check("partially filled native exit feeds the existing signed accounting queue",
   await protectionStep(restarted,settling,"child",{leg:takeLeg.id,childId:"1002",filled:"0.001"}),true);
  const cleanup=await nextProtection(restarted);
  check("sibling stop cancel is scoped to the exact managed leg",await protectionStep(restarted,cleanup,"cancel",
   {...validWindow(),leg:stopLeg.id,remaining:"0.001"}),true);
  check("sibling cleanup reconciles the same exchange stop",await protectionStep(restarted,cleanup,"observe",
   {leg:stopLeg.id,venueId:"1000",status:"CANCELED",childId:null}),true);
  const afterCleanup=await nextProtection(restarted);
  check("partially exited position cannot complete",
   await protectionStep(restarted,afterCleanup,"complete",{observedAt:Date.now()}),false);
  check("partial exit must have signed accounting before replacement",
   await protectionStep(restarted,afterCleanup,"rearm",{observedAt:Date.now(),remaining:"0.001"}),false);
  const exitAccounting=await applied(claimant,fillTake,[]);
  check("signed accounting looks up the native exit order",exitAccounting.orderId,"1002");
  check("exit accounting stores the exact fills",
   await applied(claimant,fillSave,[exitAccounting.id,exitAccounting.lease,JSON.stringify([
    {id:"93",stamp:Date.now(),quantity:"0.001",price:"51000",quote:"51",pnl:"2",fee:"0.02",feeAsset:"USDT"}
   ])]),true);
  check("replacement cannot exceed the remaining confirmed position",
   await protectionStep(restarted,afterCleanup,"rearm",{observedAt:Date.now(),remaining:"0.002"}),false);
  check("partial exit creates fresh protection only for the remainder",
   await protectionStep(restarted,afterCleanup,"rearm",{observedAt:Date.now(),remaining:"0.001"}),true);
  const residual=await nextProtection(restarted);
  const residualStop=residual.legs.find(x=>x.kind==="STOP");
  check("residual Stop has a fresh native exchange ID",residualStop.clientId===stopLeg.clientId,false);
  check("residual Stop preserves the original trigger and exact remainder",residualStop.quantity,"0.001");
  check("residual Stop can still be armed while Emergency is latched",
   await protectionStep(restarted,residual,"send",{...validWindow(),leg:residualStop.id,trigger:"49800"}),true);
  check("second native exit links to a distinct executable child",await protectionStep(restarted,residual,"observe",
   {leg:residualStop.id,status:"FINISHED",venueId:"1003",childId:"1004"}),true);
  const residualSettle=await nextProtection(restarted);
  check("residual exit fills complete the owned quantity",await protectionStep(restarted,residualSettle,"child",
   {leg:residualStop.id,childId:"1004",filled:"0.001"}),true);
  const residualFlat=await nextProtection(restarted);
  check("flat position waits for the final exit's signed fills",
   await protectionStep(restarted,residualFlat,"complete",{observedAt:Date.now()}),false);
  const residualFill=await applied(claimant,fillTake,[]);
  check("subsequent exit accounting uses the new native order ID",residualFill.orderId,"1004");
  check("signed residual exit also contributes to realized PnL",await applied(claimant,fillSave,
   [residualFill.id,residualFill.lease,JSON.stringify([
    {id:"94",stamp:Date.now(),quantity:"0.001",price:"49800",quote:"49.8",pnl:"-0.2",fee:"0.02",feeAsset:"USDT"}
   ])]),true);
  check("verified flat and fully accounted position completes",
   await protectionStep(restarted,residualFlat,"complete",{observedAt:Date.now()}),true);
  check("completed protection is not processed again",await applied(restarted,protectTake,[]),null);

  const signalOwner=randomUUID();
  await operator.query("insert into auth.users(id) values($1)",[signalOwner]);
  const signalAccount=await applied(claimant,storeFutures,[signalOwner,changedCiphertext,oldFingerprint,"d".repeat(64)]);
  const signalRelease=randomUUID();
  await operator.query(releaseSQL,[signalRelease,"futures","VETO_CATALOG_USDM_V1","d".repeat(64),250,5,5]);
  await act(claimant,signalOwner,signalAccount.accountId,"futures","configure",0,terms);
  const signalRun=(await act(claimant,signalOwner,signalAccount.accountId,"futures","start",1,
   {consent:true,releaseId:signalRelease})).run;
  const takeSignal="select public.vc_live_take_futures_strategy() as result";
  const saveSignal="select public.vc_live_save_futures_strategy($1,$2,$3,$4) as result";
  const saveDecision=(c,w,d)=>applied(c,saveSignal,[w.runId,w.lease,w.revision,d]);
  const signalAgain=()=>operator.query("update vc_live_internal.live_bot_runs set signal_after=clock_timestamp() where id=$1",[signalRun.id]);
  await assert.rejects(untrusted.query(takeSignal),{code:"42501"});
  await assert.rejects(claimant.query("select * from vc_live_internal.binance_futures_strategy_decisions"),{code:"42501"});
  check("strategy scheduler waits for tenant risk evidence",await applied(claimant,takeSignal,[]),null);
  await operator.query(receipt,[signalRun.id,signalRun.revision,0]);
  let work=await applied(claimant,takeSignal,[]);
  check("strategy scheduler binds work to the exact owner",work.ownerId,signalOwner);
  check("only one worker evaluates the client's strategy slot",await applied(restarted,takeSignal,[]),null);
  const barClosedAt=Math.floor(Date.now()/60000)*60000;
  const proposal=()=>({barClosedAt,reason:"VETO CATALOG TEST SIGNAL",order:{
   instrument:"BTCUSDT",action:"OPEN",side:"BUY",quantity:"0.003",limitPrice:"50000",stopPrice:"49800",
   leverage:5,maxNotional:"200",maxLoss:"2",expiresAt:Date.now()+14000,
  }});
  check("a valid lease cannot act for another run",await saveDecision(claimant,{...work,runId:started.run.id},proposal()),"STRATEGY_LEASE_LOST");
  check("unapproved instrument cannot enter the strategy queue",
   await saveDecision(claimant,work,{...proposal(),order:{...proposal().order,instrument:"ETHUSDT"}}),"STRATEGY_ORDER_INVALID");
  await signalAgain();
  work=await applied(restarted,takeSignal,[]);
  check("closed-bar strategy decision creates a managed order",
   await saveDecision(restarted,work,proposal()),"STRATEGY_QUEUED");
  const generated=await applied(claimant,takePerp,[]);
  check("queued signal preserves the right account",generated.accountId,signalAccount.accountId);
  check("queued signal keeps normal preflight and fails on another revision",
   (await act(restarted,signalOwner,signalAccount.accountId,"futures","pause",signalRun.revision)).run.state,"PAUSED");
  await assert.rejects(claimant.query(managedPerp,[generated.id,generated.leaseToken,"dispatch",validWindow()]),
   /BOT_CLIENT_CONSENT_REQUIRED/);
  check("in-flight strategy intent cannot send after Pause",true,true);
  await perpetualStep(claimant,generated,"prepare",{state:"BLOCKED",reason:"BOT_CLIENT_CONSENT_REQUIRED"});
  const signalRestart=(await act(restarted,signalOwner,signalAccount.accountId,"futures","start",signalRun.revision+1,
   {consent:true,releaseId:signalRelease})).run;
  await operator.query("delete from vc_live_internal.live_bot_risk_receipts where run_id=$1",[signalRun.id]);
  await operator.query(receipt,[signalRestart.id,signalRestart.revision,0]);
  await signalAgain();
  work=await applied(claimant,takeSignal,[]);
  check("deduplication survives a change of client revision and a worker restart",
   await saveDecision(claimant,work,proposal()),"STRATEGY_BAR_ALREADY_EVALUATED");

  const s=await applied(claimant,enroll,[other,changedCiphertext,oldFingerprint,"veto","BTCUSDT",15,15]);
  const spotTerms={...terms,capital:"30",leverage:1,maxNotional:"15",maxRisk:"12",maxDailyLoss:"15",maxDrawdown:"20"};
  const spotConfig=await act(claimant,other,s.accountId,"spot","configure",0,spotTerms);
  check("separate client can create a Spot bot while Futures is armed",spotConfig.run.state,"DRAFT");
  const spotReleaseId=randomUUID();
  await operator.query(releaseSQL,[spotReleaseId,"spot","velocity-spot-v1","b".repeat(64),15,12,1]);
  check("read-only account cannot start an approved Spot strategy",
    (await act(claimant,other,s.accountId,"spot","start",1,{consent:true,releaseId:spotReleaseId})).code,"BOT_TRADE_PERMISSION_REQUIRED");
  check("trade receipt is attached to exact owner and key",
    await applied(claimant,proof,[other,s.accountId,"spot",oldFingerprint,"c".repeat(64)]),true);
  const spotRun=(await act(claimant,other,s.accountId,"spot","start",1,{consent:true,releaseId:spotReleaseId})).run;
  check("client arms Spot without individual operator SQL",spotRun.state,"RUNNING");
  const signalForSpot=[s.accountId,"velocity-spot-v1",randomUUID(),new Date(),"BTCUSDT","BUY","0.001","10000"];
  const newApproval=await applied(claimant,authorize,signalForSpot);
  check("existing Spot authorization binds the client-managed run",newApproval.ownerId,other);
  const {automationMandateId:ignored,...spotIntent}=await applied(claimant,pilotRead,[other,s.accountId,newApproval.approvalId]);
  await applied(claimant,prepareQuery,[other,s.accountId,newApproval.approvalId]);
  const spotClaim=[other,s.accountId,newApproval.approvalId,oldFingerprint,{...spotIntent,expiresAt:Date.parse(spotIntent.expiresAt)}];
  await operator.query(receipt,[spotRun.id,spotRun.revision,0]);
  await restarted.query("begin");
  check("client pauses only their Spot bot",(await act(restarted,other,s.accountId,"spot","pause",2)).run.state,"PAUSED");
  const pausedRace=assert.rejects(claimant.query(managedSpot,spotClaim),/BOT_CLIENT_CONSENT_REQUIRED/);
  await waitUntilBlocked(operator,claimant,restarted);
  await restarted.query("commit");
  await pausedRace;
  check("pause wins before Spot dispatch claim",true,true);
  await applied(claimant,observe,[other,spotIntent.clientOrderId,"REJECTED",null,null]);
  check("old browser revision cannot resume Spot",
    (await act(claimant,other,s.accountId,"spot","start",2,{consent:true,releaseId:spotReleaseId})).code,"BOT_REVISION_CHANGED");
  const spotEmergency=await act(restarted,other,s.accountId,"spot","emergency",0);
  check("Emergency Stop is available with a stale UI revision",spotEmergency.run.state,"EMERGENCY");
  check("emergency cannot be resumed with normal Start",
    (await act(claimant,other,s.accountId,"spot","start",spotEmergency.run.revision,{consent:true,releaseId:spotReleaseId})).code,"BOT_CONSENT_REQUIRED");
  check("Spot emergency leaves other customer's Futures bot alone",
    (await applied(claimant,readRuns,[trader]))[0].state,"EMERGENCY");
  check("emergency reset requires explicit settlement acknowledgement",
    (await act(claimant,other,s.accountId,"spot","reset-emergency",spotEmergency.run.revision)).code,"BOT_SETTLEMENT_REQUIRED");
  check("customer can reset a settled emergency without starting the bot",
    (await act(claimant,other,s.accountId,"spot","reset-emergency",spotEmergency.run.revision,
     {settlementAcknowledged:true})).run.state,"STOPPED");
  }
  console.log("PostgreSQL acceptance:", checks, "checks passed");
} finally {
  await Promise.allSettled(clients.map(client => client.end()));
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await serverExit;
  }
  await rm(scratch, { recursive: true, force: true });
}
