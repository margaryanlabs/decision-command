import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("V111 member shell provides real navigation and conditional user data",()=>{
  const page=read("src/components/charts/veto-charts-account.tsx");
  assert.match(page,/data-v111-member-shell/);
  assert.match(page,/aria-label="Разделы кабинета"/);
  assert.match(page,/aria-pressed=\{tab==="cloud"\}/);
  assert.match(page,/data-v111-cloud-settings/);
  assert.match(page,/favoriteItems\.slice\(0,5\)/);
  assert.match(page,/recentChart\?recentChart\.symbol/);
  assert.match(page,/chartLinkForSavedMarket/);
  assert.match(page,/member\?\.plan/);
  assert.match(page,/navigate\(\{to:"\/account"\}\)/);
  assert.doesNotMatch(page,/\$\d+,?\d* profit|mockPnl|fakeTrades/i);
});
test("Cloud remains an explicit owner-scoped preference backup with clear exclusions",()=>{
  const component=read("src/components/charts/veto-charts-v76-cloud-preset.tsx");
  const model=read("src/domain/veto-charts-v76-cloud-preset.ts");
  assert.match(component,/\.eq\("user_id",userId\)/);
  assert.match(component,/!device/);
  assert.match(component,/Резервная копия настроек/);
  assert.match(component,/не синхронизируются/);
  assert.match(component,/onClick=\{restore\}/);
  assert.match(model,/VETO_CLOUD_WORKSPACE_KEY/);
  assert.match(model,/Never sync manual drawing history, replay, executions/);
});
test("V111 dashboard is distinct from email access and responsive without fake indicators",()=>{
  const css=read("src/components/charts/veto-charts-v110-account.css");
  assert.match(css,/vc111-mobile-nav/);
  assert.match(css,/vc111-sidebar/);
  assert.match(css,/@media\(max-width:700px\)/);
  assert.match(css,/max\(8px,env\(safe-area-inset-bottom\)\)/);
});
