import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const taxonomy=read("src/lib/veto-community-research-tags.ts");
const sql=read("supabase/charts-migrations/20261112142000_veto_community_research_tags.sql");
const data=read("src/lib/veto-charts-community-data.ts");
const ui=read("src/components/charts/veto-charts-community.tsx");
const css=read("src/components/charts/veto-community-resonance.css");

test("Research tags persist in public ideas and immutable original snapshot",()=>{
  assert.match(sql,/alter table public\.vc_community_ideas\s+add column if not exists research_tags text\[\]/);
  assert.match(sql,/alter table public\.vc_community_idea_originals\s+add column if not exists research_tags text\[\]/);
  assert.match(sql,/cardinality\(research_tags\) <= 3/g);
  assert.match(sql,/grant insert\(research_tags\) on public\.vc_community_ideas to authenticated/);
  assert.match(sql,/new\.research_tags/);
  assert.match(sql,/revoke all on function vc_community_internal\.capture_idea_original/);
  assert.doesNotMatch(sql,/grant update|grant delete|drop table|truncate table/i);
});
test("Six curated bilingual tags with exact backend allowlist",()=>{
  for(const tag of ["structure","breakout","liquidity","risk","macro","validation"]){
    assert.match(sql,new RegExp("'"+tag+"'"));
    assert.match(taxonomy,new RegExp('id:"'+tag+'"'));
  }
  assert.match(taxonomy,/MAX_COMMUNITY_TAGS=3/);
  assert.match(taxonomy,/new Set\(input\.filter/);
  assert.match(taxonomy,/Структура/);
  assert.match(taxonomy,/Ликвидность/);
  assert.match(taxonomy,/Проверка/);
});
test("Charts data API writes tags as unmodifiable research labels",()=>{
  assert.match(data,/research_tags:CommunityResearchTag\[\]/);
  assert.match(data,/researchTags:CommunityResearchTag\[\]/);
  assert.match(data,/normalizeCommunityTags\(fields\.researchTags\)/);
  assert.match(data,/thesis,invalidation,research_tags,status,created_at/);
});
test("Tags filter real feed, render on samples and real posts, persist in private draft",()=>{
  assert.match(ui,/researchTags:row\.research_tags\|\|\[\]/);
  assert.match(ui,/activeTag==="all"\|\|item\.researchTags\.includes\(activeTag\)/);
  assert.match(ui,/aria-pressed=\{activeTag===item\.id\}/);
  assert.match(ui,/aria-pressed=\{form\.researchTags\.includes\(item\.id\)\}/);
  assert.match(ui,/MAX_COMMUNITY_TAGS/);
  assert.match(ui,/researchTags:form\.researchTags/);
  assert.match(ui,/researchTags:normalizeCommunityTags\(Array\.isArray\(draft\.researchTags\)/);
  assert.match(ui,/data-tag=\{tag\}/);
});
test("Practice challenges are interactive and not represented as fake tournaments",()=>{
  assert.match(ui,/practiceTitle:"Тренировка мышления"/);
  assert.match(ui,/practiceTitle:"Train your reasoning"/);
  assert.match(ui,/setStudioOpen\(true\);setStudioStep\(tag==="risk"\?1:0\)/);
  assert.match(ui,/onClick=\{\(\)=>startPractice\(tag\)\}/);
  assert.doesNotMatch(ui,/Math\.random\(\).*leaderboard|fakeParticipants|simulatedLikes/);
});
test("Wine glow is restrained, mobile friendly and motion-accessible",()=>{
  assert.match(ui,/import "\.\/veto-community-resonance\.css"/);
  assert.match(css,/\.vcom-hero::after/);
  assert.match(css,/@keyframes vcom-aurora/);
  assert.match(css,/\.vcom-research-filter/);
  assert.match(css,/\.vcom-practice-panel/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/@media\(max-width:560px\)/);
  assert.match(css,/focus-visible/);
});

test("Research exercises are reachable on phone and keep a selected topic when the draft is full",()=>{
  assert.match(ui,/className="vcom-practice-mobile"/);
  assert.match(ui,/className="vcom-practice-mobile-scroll"/);
  assert.match(ui,/onClick=\{\(\)=>startPractice\(tag\)\}/);
  assert.match(ui,/normalizeCommunityTags\(\[tag,\.\.\.previous\.researchTags\.filter/);
  assert.match(css,/@media\(max-width:1000px\)/);
  assert.match(css,/scroll-snap-type:x proximity/);
});

test("Arena presents real opposing public ideas, not fake votes or rankings",()=>{
  assert.match(ui,/const arenaIdeas=dbIdeas\.filter/);
  assert.match(ui,/idea\.symbol===arenaMarket/);
  assert.match(ui,/idea\.direction==="long"\|\|idea\.direction==="short"/);
  assert.match(ui,/className="vcom-arena-real"/);
  assert.match(ui,/className="vcom-arena-market"/);
  assert.match(ui,/arenaIdeas\.map\(idea=><button/);
  assert.match(ui,/onClick=\{\(\)=>openIdea\(idea,true\)\}/);
  assert.match(ui,/arenaEmpty:"По этому рынку пока нет опубликованных/);
  assert.match(ui,/arenaEmpty:"No published directional hypotheses/);
  assert.match(css,/\.vcom-arena-ideas/);
  assert.match(css,/\.vcom-arena-empty/);
  assert.doesNotMatch(ui,/fakeVotes|fakeScore|simulatedWinRate|leaderboardRank/);
});
