import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("src/components/charts/veto-charts-community.tsx");
const css=read("src/components/charts/veto-charts-community.css");
test("compact disclosed preview still identifies fake candles and RU/EN examples",()=>{
  assert.match(page,/<details className="vcom-preview-alert">/);
  assert.match(page,/<summary>/);
  assert.match(page,/previewCompact:/);
  assert.match(page,/не реальные рыночные данные/);
  assert.match(page,/not live market data/);
  assert.match(page,/DEMO EXAMPLE/);
  assert.match(page,/СХЕМАТИЧНЫЙ ГРАФИК/);
});
test("mobile Idea Studio is staged and labels switch with global RU/EN",()=>{
  assert.match(page,/studioStepMarket:"Сценарий"/);
  assert.match(page,/studioStepMarket:"Scenario"/);
  assert.match(page,/studioStepEvidence:"Аргументы"/);
  assert.match(page,/studioStepEvidence:"Reasoning"/);
  assert.match(page,/studioStepReview:"Предпросмотр"/);
  assert.match(page,/studioStepReview:"Review"/);
  for(const step of [0,1,2]) assert.match(page,new RegExp("studioStep==="+step));
  assert.match(page,/aria-current=\{studioStep===index\?"step":undefined\}/);
  assert.match(page,/disabled=\{busy\|\|!studioReady\} type="button" onClick=\{\(\)=>void submitIdea\(\)\}/);
  assert.match(page,/className="vcom-auth-prompt"/);
});
test("draft is browser-tab private and never persisted to Supabase before publish",()=>{
  assert.match(page,/window\.sessionStorage\.getItem\("veto-community-idea-draft-v1"\)/);
  assert.match(page,/window\.sessionStorage\.setItem\("veto-community-idea-draft-v1"/);
  assert.match(page,/window\.sessionStorage\.removeItem\("veto-community-idea-draft-v1"/);
  assert.doesNotMatch(page,/window\.localStorage\.setItem\("veto-community-idea-draft-v1"/);
  assert.match(page,/await createCommunityIdea\(/);
});
test("Discussions genuinely open published ideas and never invent a live chat",()=>{
  assert.match(page,/dbIdeas\.length>0\?<div className="vcom-live-threads"/);
  assert.match(page,/dbIdeas\.map\(idea=><button className="vcom-live-thread"/);
  assert.match(page,/onClick=\{\(\)=>openIdea\(idea\)\}/);
  assert.match(page,/discussionExamples:/);
  assert.match(page,/t\.roomNote/);
  assert.doesNotMatch(page,/socket\.io|new WebSocket\(/);
});
test("glass limited to navigational chrome and mobile UX respects motion settings",()=>{
  assert.match(css,/\.vcom-header\{[\s\S]*?position:sticky;top:0/);
  assert.match(css,/backdrop-filter:blur\(15px\)/);
  assert.match(css,/\.vcom-preview-alert summary/);
  assert.match(css,/\.vcom-studio-steps/);
  assert.match(css,/\.vcom-studio-actions/);
  assert.match(css,/@media\(max-width:1024px\)/);
  assert.match(css,/@media\(max-width:560px\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
