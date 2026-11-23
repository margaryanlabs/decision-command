import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { parseEvent } from "../src/lib/telegram/protocol.ts";

const db = new PGlite();
after(() => db.close());
const a = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", b = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const alert = "12345678-1234-4abc-abcd-123456789abc";
const anchor = "v175-" + "a".repeat(64);
const unqualified = "v175-" + "b".repeat(64);
const load = async file => db.exec(await readFile(new URL("../" + file, import.meta.url), "utf8"));
const scalar = async (query, ...params) => Object.values((await db.query(query, params)).rows[0] ?? {})[0];
const owner = async u => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [u]);
  await db.exec("set role authenticated");
};
const privileged = () => db.exec("reset role");
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated, anon, service_role;
insert into auth.users values ('${a}'),('${b}');
create table public.vc_telegram_identities(telegram_id bigint primary key,owner_id uuid,bot_available boolean,preferences jsonb);
create table public.vc_telegram_jobs(dedup_key text unique,kind text,payload jsonb,telegram_id bigint,state text default 'queued',result_code text);
insert into public.vc_telegram_identities values (700001,'${a}',true,'{"enabled":true}');
`);
await load("supabase/migrations/20261108174000_veto_chart_forward_paper_agents.sql");
await load("supabase/migrations/20261108190000_veto_chart_paper_hypothesis_gate.sql");
await load("supabase/migrations/20261122001000_veto_charts_price_alerts.sql");
await load("supabase/migrations/20261122002000_veto_charts_price_alert_management.sql");
await load("supabase/charts-migrations/20261122204500_vc_chart_notification_inbox.sql");
await load("docs/charts-release/sql-proposals/V176_OWNER_DECISION_MEMORY_REVIEW_ONLY.sql");
await load("supabase/charts-migrations/20261122003000_vc_decision_paper_links.sql");
async function decision(id, active) {
  const now = Date.now(), open = Math.floor(now / 14_400_000) * 14_400_000;
  const flag = active ? "RESEARCH_CANDIDATE" : "NO_TRADE";
  await db.query(`insert into public.veto_chart_memory_decisions_v176
    (owner_user_id,anchor_id,instrument_id,decision_as_of_ms,reference_closed_at_ms,reference_close,
      issuer_at_ms,expires_at_ms,adaptive_trend_status,adaptive_trend_reason,confirmed_breakout_status,
      confirmed_breakout_reason,signed_anchor) values
    ($1,$2,'HYPERLIQUID:PERP:BTC',$3,$4,100,$3,$5,$6,'TEST_DATA','NO_TRADE','TEST_DATA',$7::jsonb)`,
    [a, id, now, open, now + 1_209_600_000, flag, JSON.stringify({
      kind: "VETO_CHARTS_SERVER_PROSPECTIVE_ANCHOR_V175", anchorId: id,
      instrumentId: "HYPERLIQUID:PERP:BTC", provenance: "CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED",
      adaptiveTrendStatus: flag, confirmedBreakoutStatus: "NO_TRADE",
      adaptiveTrendReason: "TEST_DATA", confirmedBreakoutReason: "TEST_DATA",
      storedInOwnerLedger: false, hasPaperLink: false, paperRunId: null,
      authorizesPaperOrder: false, authorizesLiveOrder: false, realizedPnlUsd: null,
    })]);
}
test("owner can pause and resume; alerts queue once and delivery reads are scoped", async () => {
  await privileged();
  const close = await scalar("select ((floor(extract(epoch from now())/300)*300)*1000-1)::bigint");
  await db.query(`insert into public.vc_chart_price_alerts(id,user_id,market,timeframe,direction,level,telegram,created_at)
    values ($1,$2,'BTC','5m','ABOVE',100,true,now()-interval '1 hour')`, [alert,a]);
  await owner(b);
  assert.equal(await scalar("select public.vc_chart_alert_pause($1,true)", alert), false);
  await owner(a);
  assert.equal(await scalar("select public.vc_chart_alert_pause($1,true)", alert), true);
  await assert.rejects(db.query("select public.vc_chart_alert_claim()"), /permission denied/);
  await privileged();
  assert.equal(await scalar("select count(*)::int from public.vc_chart_alert_claim()"), 0);
  assert.equal(await scalar("select public.vc_chart_alert_fire($1,$2,99,101)", alert, close), false);
  await owner(a);
  assert.equal(await scalar("select public.vc_chart_alert_pause($1,false)", alert), true);
  await privileged();
  assert.equal(await scalar("select public.vc_chart_alert_fire($1,$2,99,101)", alert, close), false);
  await db.query("update public.vc_chart_price_alerts set resumed_at=now()-interval '15 minutes' where id=$1", [alert]);
  assert.equal(await scalar("select public.vc_chart_alert_fire($1,$2,99,101)", alert, Number(close) - 1), false);
  assert.equal(await scalar("select public.vc_chart_alert_fire($1,$2,99,101)", alert, close), true);
  assert.equal(await scalar("select public.vc_chart_alert_fire($1,$2,99,101)", alert, close), false);
  assert.equal(await scalar("select count(*)::int from public.vc_telegram_jobs"), 1);
  assert.equal(parseEvent(await scalar("select payload->'event' from public.vc_telegram_jobs")).category, "price_alert");
  await owner(a);
  assert.equal(await scalar("select status from public.vc_chart_alert_delivery()"), "PENDING");
  await owner(b);
  assert.equal(await scalar("select count(*)::int from public.vc_chart_alert_delivery()"), 0);
  await privileged();
  await db.exec("update public.vc_telegram_jobs set state='completed',result_code='DELIVERED'");
  await owner(a);
  assert.equal(await scalar("select status from public.vc_chart_alert_delivery()"), "DELIVERED");
});
test("owner inbox preserves alert receipts, applies read filters and never exposes Telegram identities", async () => {
  await owner(b);
  assert.equal(await scalar("select count(*)::int from public.vc_chart_notifications()"), 0);
  assert.equal(await scalar("select public.vc_chart_notification_read($1,true)", alert), false);
  await assert.rejects(db.query("select * from public.vc_chart_notification_inbox"), /permission denied/);
  await owner(a);
  const { rows: [receipt] } = await db.query("select * from public.vc_chart_notifications(true)");
  assert.deepEqual(Object.keys(receipt).sort(), [
    "close_ms", "direction", "id", "level", "market", "price", "read_at", "telegram_status", "timeframe",
  ]);
  assert.equal(receipt.id, alert);
  assert.equal(receipt.telegram_status, "DELIVERED");
  assert.equal(Number(receipt.price), 101);
  assert.equal(await scalar("select public.vc_chart_notification_read($1,true)", alert), true);
  assert.equal(await scalar("select count(*)::int from public.vc_chart_notifications(true)"), 0);
  assert.equal(await scalar("select public.vc_chart_notification_read($1,false)", alert), true);
  assert.equal(await scalar("select count(*)::int from public.vc_chart_notifications(true)"), 1);
  assert.equal(await scalar("select count(*)::int from public.vc_chart_notifications(false,$1,$2)", receipt.close_ms, alert), 0);
  await db.query("delete from public.vc_chart_price_alerts where id=$1", [alert]);
  assert.equal(await scalar("select id from public.vc_chart_notifications()"), alert);
  await privileged();
  await db.exec("alter table public.vc_telegram_jobs rename to vc_test_telegram_jobs");
  await owner(a);
  assert.equal(await scalar("select telegram_status from public.vc_chart_notifications()"), "UNKNOWN");
  await privileged();
  await db.exec("alter table public.vc_test_telegram_jobs rename to vc_telegram_jobs");
});
test("only the owning eligible decision can start one Paper run; retry returns the same outcome", async () => {
  await privileged();
  await decision(anchor, true); await decision(unqualified, false);
  await owner(b);
  await assert.rejects(db.query("select public.vc_chart_start_decision_paper($1,'MOMENTUM','conservative',1000)", [anchor]), /DECISION_UNAVAILABLE/);
  await owner(a);
  await assert.rejects(db.query("select public.vc_chart_start_decision_paper($1,'MOMENTUM','conservative',1000)", [unqualified]), /DECISION_INELIGIBLE/);
  const first = await scalar("select public.vc_chart_start_decision_paper($1,'MOMENTUM','conservative',1000)", anchor);
  const repeated = await scalar("select public.vc_chart_start_decision_paper($1,'MOMENTUM','conservative',1000)", anchor);
  assert.equal(first.mode, "FORWARD_PAPER");
  assert.equal(first.run_id, repeated.run_id);
  assert.equal(first.fills, 0);
  await assert.rejects(db.query("select * from public.vc_decision_paper_links"), /permission denied/);
  await owner(b);
  assert.equal(await scalar("select public.vc_chart_decision_paper_outcome($1)", anchor), null);
  await privileged();
  assert.equal(await scalar("select count(*)::int from public.veto_chart_paper_agents where not public_observer"), 1);
});
