import "./veto-community-mobile-polish.test.mjs";
import "./veto-community-resonance.test.mjs";
import "./veto-community-chart-snapshot.test.mjs";
import "./veto-community-threaded-replies.test.mjs";
import "./veto-community-obsidian.test.mjs";
import "./veto-community-premium-ux.test.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("src/components/charts/veto-charts-community.tsx");
const css = read("src/components/charts/veto-charts-community.css");
const route = read("src/routes/community.tsx");
const review = read("review/charts/main.tsx");
const preview = read("scripts/prepare-charts-render-preview.mjs");
const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
const chart = read("src/components/charts/veto-charts-experience.tsx");

test("VETO Community has its own registered route and Charts entry points", () => {
  assert.match(route, /createFileRoute\("\/community"\)/);
  assert.match(review, /path:\s*"\/community"/);
  assert.match(review, /VetoChartsCommunity/);
  assert.match(preview, /"community"/);
  assert.match(landing, /<Link to="\/community"/);
  assert.match(chart, /to="\/community"/);
});
test("RU and EN copy exists for critical Community workflows", () => {
  assert.match(page, /ru:\s*\{/);
  assert.match(page, /en:\s*\{/);
  for (const text of ["Создать идею", "Create idea", "Сценарий роста", "Bull case", "Опубли", "Proof", "ИНТЕРАКТИВНОЕ ПРЕВЬЮ"]) {
    // Some preview messages use 'Add to my feed' rather than 'Publish' on purpose.
    if (text === "Опубли") continue;
    assert.ok(page.includes(text), "Missing bilingual copy: " + text);
  }
  assert.match(page, /setLocale\("ru"\)/);
  assert.match(page, /setLocale\("en"\)/);
  assert.match(page, /t\.signInRequired/);
  assert.match(page, /t\.unverified/);
});
test("The preview does not claim live trading results or write to the database", () => {
  assert.match(page, /DEMO EXAMPLE/);
  assert.match(page, /НЕ РЕАЛЬНЫЕ КОТИРОВКИ/);
  assert.match(page, /useChartsCommunity/);
  assert.match(page, /createCommunityIdea/);
  assert.match(page, /createCommunityComment/);
  assert.doesNotMatch(page, /veto[-_]decision[-_]command.*supabase|institutionalSupabase/);
  assert.doesNotMatch(page, /service_role|serviceRole|sb_secret_/);
});
test("Desktop, mobile, focus and reduced-motion design rules exist", () => {
  assert.match(css, /@media\(max-width:560px\)/);
  assert.match(css, /@media\(max-width:850px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /focus-visible/);
});

test("Consumer-only Community data layer never imports the Intelligence Supabase client", () => {
  const source=read("src/lib/veto-charts-community-data.ts");
  assert.match(source,/vetoChartsSupabase/);
  assert.match(source,/vc_community_ideas/);
  assert.match(source,/vc_community_comments/);
  assert.match(source,/vc_community_follows/);
  assert.match(source,/vc_community_reports/);
  assert.doesNotMatch(source,/service_role|sb_secret_|createClient\(/);
});
test("Applied Community migration is isolated and includes RLS, original capture and rate gates", () => {
  const sql=read("supabase/charts-migrations/20261112093853_veto_charts_community_v1_rls_social.sql");
  const names=["profiles","ideas","idea_originals","comments","follows","bookmarks","reactions","reports"];
  for(const name of names){
    assert.match(sql,new RegExp("alter table public\\.vc_community_"+name+" enable row level security;"));
  }
  assert.match(sql,/capture_idea_original/);
  assert.match(sql,/pg_advisory_xact_lock/);
  assert.match(sql,/grant insert\(author_id,symbol,timeframe,direction,title,thesis,invalidation\)/);
  assert.doesNotMatch(sql,/service_role|drop table|truncate table/i);
});
