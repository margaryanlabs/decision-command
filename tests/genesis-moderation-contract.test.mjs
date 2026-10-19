import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const migration=readFileSync(new URL("../supabase/migrations/20261019031000_veto_genesis_moderation_and_opt_in_public_gallery.sql",import.meta.url),"utf8");
const gallery=readFileSync(new URL("../src/components/public/genesis-public-gallery.tsx",import.meta.url),"utf8");
const intake=readFileSync(new URL("../src/components/public/genesis-intake.tsx",import.meta.url),"utf8");
const operator=readFileSync(new URL("../src/routes/_shell.operator-genesis.tsx",import.meta.url),"utf8");

test("Genesis public gallery has two independent authorization gates and a safe projection",()=>{
 assert.match(migration,/where s\.public_opt_in and s\.published_at is not null/);
 assert.match(migration,/s\.status in \('reviewing','investigating','planned','shipped'\)/);
 assert.match(migration,/select s\.id,s\.kind,s\.problem,s\.suggestion,s\.author_alias,s\.status,s\.published_at/);
 assert.doesNotMatch(migration,/grant select .*veto_genesis_idea_submissions to anon/i);
 assert.match(gallery,/veto_genesis_public_gallery/);
 assert.match(gallery,/ideas\.length===0/);
 assert.match(gallery,/not automatically|only|разрешения автора/i);
});
test("review is restricted to established VETO enterprise operators and audit logged",()=>{
 assert.match(migration,/from veto\.enterprise_operator_users u/);
 assert.match(migration,/u\.enabled=true and u\.disabled_at is null/);
 assert.match(migration,/operator access required/);
 assert.match(migration,/cannot publish without author consent and review/);
 assert.match(migration,/insert into public\.veto_genesis_review_events/);
 assert.match(migration,/revoke all on public\.veto_genesis_review_events from public, anon, authenticated/);
 assert.match(operator,/veto_genesis_operator_queue/);
 assert.match(operator,/veto_genesis_operator_review/);
 assert.doesNotMatch(operator,/service_role|SUPABASE_SERVICE_ROLE_KEY/);
});
test("authors can revoke consent, and revoked ideas are unlisted immediately",()=>{
 assert.match(migration,/public_opt_in=p_allow,published_at=null/);
 assert.match(migration,/where id=p_idea_id and user_id=v_uid for update/);
 assert.match(intake,/veto_genesis_set_public_consent/);
 assert.match(intake,/Withdraw permission|Отозвать разрешение/);
 assert.match(intake,/published_at:null/);
});
