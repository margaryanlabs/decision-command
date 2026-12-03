import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("observation journal is immutable, scoped by JWT owner, and rejects invalid coordinates", async () => {
  const db = new PGlite();
  const alice = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
  const bob = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
  const origin = Date.UTC(2026, 10, 21, 10) - 1;
  const snapshot = {
    version: 1, symbol: "BTC", interval: "15m", origin, scenario: { direction: "ABOVE" },
    checked: [[origin + 900_000, "checked-candle"]], previousCheckedClose: origin,
  };
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${alice}'), ('${bob}');
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated;
    `);
    await db.exec(await readFile(new URL("../supabase/charts-migrations/20261122191000_vc_cockpit_observations.sql", import.meta.url), "utf8"));
    const setOwner = async id => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
      await db.exec("set role authenticated");
    };
    const insert = (owner, value = snapshot, at = origin) => db.query(`
      insert into public.vc_cockpit_observations (owner_user_id,market,timeframe,origin_ms,direction,snapshot)
      values ($1,'BTC','15m',$2,'ABOVE',$3) returning id
    `, [owner, at, JSON.stringify(value)]);
    await setOwner(alice);
    const { rows: [row] } = await insert(alice);
    const { rows: [saved] } = await db.query("select snapshot from public.vc_cockpit_observations where id=$1", [row.id]);
    assert.deepEqual(saved.snapshot, snapshot);
    await assert.rejects(insert(alice), /duplicate key/);
    await assert.rejects(insert(bob), /row-level security/);
    await assert.rejects(insert(alice, { ...snapshot, symbol: "ETH" }), /check constraint/);
    await assert.rejects(insert(alice, { ...snapshot, origin: origin - 1 }, origin - 1), /check constraint/);
    await assert.rejects(db.query("update public.vc_cockpit_observations set market='ETH'"), /permission denied/);
    await assert.rejects(db.query("update public.vc_cockpit_observations set snapshot = snapshot - 'previousCheckedClose'"), /permission denied/);
    await assert.rejects(db.query("insert into public.vc_cockpit_observations(id) values ($1)", [row.id]), /permission denied/);
    await setOwner(bob);
    assert.equal((await db.query("select id from public.vc_cockpit_observations")).rows.length, 0);
    assert.equal((await db.query("delete from public.vc_cockpit_observations where id=$1 returning id", [row.id])).rows.length, 0);
    await setOwner(alice);
    assert.equal((await db.query("delete from public.vc_cockpit_observations where id=$1 returning id", [row.id])).rows.length, 1);
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select id from public.vc_cockpit_observations"), /permission denied/);
  } finally {
    await db.close();
  }
});
