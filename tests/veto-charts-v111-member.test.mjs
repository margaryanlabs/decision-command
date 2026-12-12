import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("V111 member shell provides real navigation and conditional user data",()=>{
  const page=read("src/components/charts/veto-charts-account.tsx");
  assert.match(page,/data-v111-member-shell/);
  assert.match(page,/aria-label=\{shell.sectionsLabel\}/);
  assert.match(read("src/lib/veto-account-shell-copy.ts"),/sectionsLabel: "Разделы кабинета"/);
  assert.match(page,/id:"cloud"/);
  assert.match(page,/data-v111-cloud-settings/);
  assert.match(page,/favoriteSymbols=\{favoriteItems\}/);
  const overview=read("src/components/charts/veto-charts-member-command.tsx");
  assert.match(overview,/const favoriteCount = favoriteSymbols\.length/);
  assert.match(page,/const todayResume=useTodayResume\(member\?\.user.id\?\?null\)/);
  assert.match(page,/lastSymbol=\{todayResume.value\?\.symbol\?\?null\}/);
  assert.match(page,/chartLinkForSavedMarket/);
  assert.match(page,/plan=\{member\?\.membershipVerified\?member.plan:null\}/);
  // ROUTE-01 supersedes the legacy /account reset; each tab is a shareable URL.
  assert.match(page,/const href=localizedPublicHref\(accountHref\(next,null,next==="bots"\?botMode:"paper"\),locale\)/);
  assert.match(page,/window\.history\.pushState\(window\.history\.state,"",href\)/);
  assert.match(page,/window\.addEventListener\("popstate",onPop\)/);
  assert.match(page,/setTabState\(readAccountTab\(window\.location\.search\)\)/);
  assert.doesNotMatch(page,/\$\d+,?\d* profit|mockPnl|fakeTrades/i);
});
test("Cloud remains an explicit owner-scoped preference backup with clear exclusions",()=>{
  const component=read("src/components/charts/veto-charts-v76-cloud-preset.tsx");
  const model=read("src/domain/veto-charts-v76-cloud-preset.ts");
  assert.match(component,/\.eq\("user_id",userId\)/);
  assert.match(component,/!device/);
  assert.match(component,/Резервная копия настроек/);
  assert.match(component,/Сохраняются только рынок, период, тема и выбранные слои/);
  assert.match(component,/Для рисунков используйте отдельную резервную копию ниже/);
  assert.match(component,/Изменения на втором устройстве применяются только по нажатию кнопки/);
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
