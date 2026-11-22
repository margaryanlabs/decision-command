import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const { PGlite } = await import(process.env.VETO_SUPPORT_PGLITE_MODULE ?? "@electric-sql/pglite");
const migration = await readFile(new URL("../supabase/charts-migrations/20261120181000_vc_support_desk.sql", import.meta.url), "utf8");

const customer = "10000000-0000-4000-8000-000000000001";
const another = "10000000-0000-4000-8000-000000000002";
const operator = "10000000-0000-4000-8000-000000000003";
const id = n => "20000000-0000-4000-8000-" + n.toString().padStart(12, "0");
const db = new PGlite();

async function actor(uid, role = "authenticated") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
  await db.exec("set role " + role);
}

const open = (request = id(1)) => db.query(
  "select public.vc_support_open($1, 'charts', 'Chart source issue', 'The candle source did not load.')", [request],
);
const reply = (request, message) => db.query(
  "select public.vc_support_reply($1, $2, 'Checked the source and replied.')", [request, message],
);
const close = request => db.query("select public.vc_support_close($1)", [request]);
const requests = () => db.query("select id, status from public.vc_support_requests order by id");
const messages = request => db.query("select author, body from public.vc_support_messages where request_id = $1 order by created_at, id", [request]);

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to authenticated, anon, service_role;
`);
for (const uid of [customer, another, operator]) await db.query("insert into auth.users values ($1)", [uid]);
await db.exec(migration);
await db.query("insert into public.vc_support_operators values ($1)", [operator]);

await test("unauthenticated users cannot read or write support data", async () => {
  await actor("", "anon");
  await assert.rejects(open(), /permission denied/);
  await assert.rejects(requests(), /permission denied/);
});

await test("owner creates an atomic thread, an idempotent retry adds no duplicate", async () => {
  await actor(customer);
  await open();
  await open();
  assert.deepEqual((await requests()).rows, [{ id: id(1), status: "open" }]);
  assert.equal((await messages(id(1))).rows.length, 1);
});

await test("malformed first message rolls back the request", async () => {
  await actor(customer);
  await assert.rejects(db.query("select public.vc_support_open($1, 'charts', 'Valid title', '')", [id(40)]), /check constraint/);
  assert.equal((await requests()).rows.length, 1);
});

await test("another account cannot read, reply, close, impersonate an operator or reuse the owner request ID", async () => {
  await actor(another);
  assert.deepEqual((await requests()).rows, []);
  assert.deepEqual((await messages(id(1))).rows, []);
  await assert.rejects(reply(id(1), id(2)), /REQUEST_UNAVAILABLE/);
  await assert.rejects(close(id(1)), /REQUEST_UNAVAILABLE/);
  await assert.rejects(open(), /REQUEST_UNAVAILABLE/);
  await assert.rejects(db.query("insert into public.vc_support_operators values ($1)", [another]), /permission denied/);
  await assert.rejects(db.query("update public.vc_support_requests set status = 'answered'"), /permission denied/);
});

await test("operator can reply, the owner follows up and the conversation can close", async () => {
  await actor(operator);
  assert.equal((await requests()).rows.length, 1);
  await reply(id(1), id(2));
  await reply(id(1), id(2));
  await actor(customer);
  assert.equal((await requests()).rows[0].status, "answered");
  assert.equal((await messages(id(1))).rows[1].author, "support");
  await reply(id(1), id(3));
  assert.equal((await requests()).rows[0].status, "open");
  await close(id(1));
  await close(id(1));
  assert.equal((await requests()).rows[0].status, "closed");
  await assert.rejects(reply(id(1), id(4)), /REQUEST_CLOSED/);
  assert.equal((await messages(id(1))).rows.length, 3);
  await assert.rejects(db.query("select actor_id from public.vc_support_messages"), /permission denied/);
});

await test("new requests are rate limited without breaking retries", async () => {
  await actor(customer);
  for (let n = 10; n < 15; n++) await open(id(n));
  await assert.rejects(open(id(15)), /SUPPORT_RATE_LIMIT/);
  await open(id(10));
  assert.equal((await requests()).rows.length, 6);
});
await db.close();
