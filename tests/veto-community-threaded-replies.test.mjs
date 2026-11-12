import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const sql=read("supabase/charts-migrations/20261112132000_veto_community_threaded_replies.sql");
const data=read("src/lib/veto-charts-community-data.ts");
const ui=read("src/components/charts/veto-charts-community.tsx");
const css=read("src/components/charts/veto-community-obsidian.css");

test("Only additive comment reply schema changes are made in Charts",()=>{
  assert.match(sql,/alter table public\.vc_community_comments\s+add column if not exists parent_id uuid/i);
  assert.match(sql,/on delete set null/);
  assert.match(sql,/vc_community_comments_parent_idx/);
  assert.match(sql,/grant insert\(parent_id\).*to authenticated/);
  assert.doesNotMatch(sql,/drop table|truncate|update public\.vc_community_ideas/i);
});
test("Server rejects crossed ideas, hidden parents and deep nesting",()=>{
  assert.match(sql,/v_idea_id<>new\.idea_id/);
  assert.match(sql,/v_status<>'published'/);
  assert.match(sql,/v_ancestor is not null/);
  assert.match(sql,/new\.parent_id = new\.id/);
  assert.match(sql,/COMMUNITY_REPLY_PARENT_INVALID/);
  assert.match(sql,/security definer set search_path=pg_catalog/);
  assert.match(sql,/revoke all on function vc_community_internal\.validate_comment_reply\(\)/);
});
test("Typed queries and writes include parent_id with no privileged keys",()=>{
  assert.match(data,/parent_id: string \| null/);
  assert.match(data,/id,idea_id,author_id,body,parent_id,created_at/);
  assert.match(data,/\.\.\.\(parentId \? \{parent_id:parentId\} : \{\}\)/);
  assert.doesNotMatch(data,/service_role|sb_secret_|createClient\(/);
});
test("RU EN threaded responses preserve comment moderation and explicit reply target",()=>{
  assert.match(ui,/reply:"Ответить"/);
  assert.match(ui,/reply:"Reply"/);
  assert.match(ui,/cancelReply:"Отменить ответ"/);
  assert.match(ui,/cancelReply:"Cancel reply"/);
  assert.match(ui,/const rootComments=displayedComments\.filter/);
  assert.match(ui,/className="vcom-thread-children"/);
  assert.match(ui,/replyTarget\?\.id\?\?null/);
  assert.match(ui,/reportCommunityComment/);
});
test("Nested replies are legible on cover-screen width and keyboard focus",()=>{
  assert.match(css,/\.vcom-thread-children/);
  assert.match(css,/\.vcom-reply-target/);
  assert.match(css,/@media\(max-width:560px\)/);
  assert.match(css,/\.vcom-comment-actions button:hover/);
});

test("Review step prevents incomplete research publication and shows RU/EN requirements",()=>{
  assert.match(ui,/studioReadiness:"Готовность к публикации"/);
  assert.match(ui,/studioReadiness:"Publication readiness"/);
  assert.match(ui,/studioTitleCheck:"Название/);
  assert.match(ui,/studioTitleCheck:"Title/);
  assert.match(ui,/studioChecks\.every\(check=>check\.ok\)/);
  assert.match(ui,/disabled=\{busy\|\|!studioReady\}/);
  assert.match(ui,/studioChecks\.filter\(check=>check\.ok\)\.length/);
  assert.match(css,/\.vcom-studio-readiness/);
});
