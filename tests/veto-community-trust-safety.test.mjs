import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const sql=read("supabase/charts-migrations/20261112110000_veto_community_trust_safety.sql");
const data=read("src/lib/veto-charts-community-moderation.ts");
const ui=read("src/components/charts/veto-community-moderation.tsx");
const community=read("src/components/charts/veto-charts-community.tsx");
const route=read("src/routes/community.moderation.tsx");
const review=read("review/charts/main.tsx");

test("Comment reports have owner-only RLS and no browser UPDATE",()=>{
  assert.match(sql,/alter table public\.vc_community_comment_reports enable row level security/);
  assert.match(sql,/revoke all on public\.vc_community_comment_reports from anon,authenticated/);
  assert.match(sql,/grant insert\(reporter_id,comment_id,reason\)/);
  assert.match(sql,/reporter_id=\(select auth\.uid\(\)\)/);
  assert.match(sql,/exists\(select 1 from public\.vc_community_comments c/);
  assert.doesNotMatch(sql,/grant update.*vc_community_comment_reports/i);
});

test("Moderator RPC always checks active private roster and writes append-only audit",()=>{
  assert.match(sql,/create table if not exists vc_community_internal\.moderators/);
  assert.match(sql,/create table if not exists vc_community_internal\.moderation_actions/);
  assert.match(sql,/v_caller uuid:=auth\.uid\(\)/g);
  assert.match(sql,/COMMUNITY_MODERATION_FORBIDDEN/g);
  assert.match(sql,/moderator_id,action,target_type,target_id,reason/);
  assert.match(sql,/revoke all on function public\.vc_community_moderate/);
  assert.match(sql,/revoke all on function public\.vc_community_moderation_queue/);
  assert.match(sql,/grant execute on function public\.vc_community_moderate.*to authenticated/);
  assert.match(sql,/grant execute on function public\.vc_community_moderation_queue.*to authenticated/);
  assert.doesNotMatch(sql.replace(/--[^\\n]*/g,""),/user_metadata|auth\\.jwt\\(\\)/i);
});

test("Moderation does not touch immutable evidence or unrelated systems",()=>{
  assert.match(sql,/update public\.vc_community_ideas/);
  assert.match(sql,/update public\.vc_community_comments/);
  assert.doesNotMatch(sql,/update public\.vc_community_idea_originals/);
  assert.doesNotMatch(sql,/intelligence|veto_chart_paper_agents|veto_chart_prospective_memory/i);
  assert.doesNotMatch(data,/service_role|sb_secret_|createClient\(/);
  assert.match(data,/client\.rpc\("vc_community_moderate"/);
  assert.match(data,/client\.rpc\("vc_community_moderation_queue"/);
  assert.match(data,/vc_community_comment_reports/);
});

test("RU/EN private console is mounted but is not advertised in ordinary Community",()=>{
  assert.match(route,/createFileRoute\("\/community\/moderation"\)/);
  assert.match(route,/noindex,nofollow,noarchive/);
  assert.match(review,/path: "\/community\/moderation"/);
  assert.match(ui,/MODERATION_FORBIDDEN/);
  assert.match(ui,/Центр модерации/);
  assert.match(ui,/Moderation Center/);
  assert.match(community,/reportCommunityComment/);
  assert.match(community,/t\.commentReport/);
});
