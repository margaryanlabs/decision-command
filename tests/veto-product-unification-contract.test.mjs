import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const file=path=>readFileSync(path,"utf8");
const context=file("src/lib/active-asset-context.tsx");
const root=file("src/routes/__root.tsx");
const shell=file("src/routes/_shell.tsx");
const live=file("src/routes/live.tsx");
const mr02=file("src/components/research/cross-asset-research-mr02.tsx");
const intent=file("src/components/command/decision-entry.tsx");
const scope=file("src/components/system/unified-asset-scope.tsx");
const badge=file("src/components/system/plan-access-badge.tsx");
const home=file("src/routes/index.tsx");
const pulse=file("src/components/public/public-intelligence.tsx");

test("one global active-asset context spans public pages, research and private workspace",()=>{
  assert.match(root,/<ActiveAssetProvider>/);
  assert.match(root,/<Outlet\s*\/>/);
  assert.doesNotMatch(shell,/<ActiveAssetProvider>/);
  assert.match(context,/window.addEventListener\("storage", onStorage\)/);
  assert.match(context,/useState\(DEFAULT_SYMBOL\)/);
  assert.match(context,/symbolFromPath\(pathname\)/);
});
test("shared asset drives public Live, science dossier and draft trade review",()=>{
  assert.match(live,/useActiveAsset\(\)/);
  assert.doesNotMatch(live,/useState\("BTC"\)/);
  assert.match(mr02,/useActiveAsset\(\)/);
  assert.match(mr02,/MR02_ASSETS.includes\(globalSymbol/);
  assert.match(intent,/useActiveAsset\(\)/);
  assert.match(pulse,/useActiveAsset\(\)/);
  assert.match(pulse,/setActiveSymbol = \(next: \(typeof HERO_SYMBOLS\)\[number\]\) => setSymbol\(next\)/);
  assert.match(pulse,/onClick=\{\(\) => setActiveSymbol\(symbol\)\}/);
});
test("selected asset lens never equates scientific evidence with trading permission",()=>{
  assert.match(scope,/useMarketState\(\)/);
  assert.match(scope,/trustedBySymbol\[symbol\]/);
  assert.match(scope,/research=\{false\}|research=false/);
  assert.match(scope,/MR-02–MR-05 cover BTC, ETH and SOL only/);
  assert.match(scope,/cannot authorize orders/);
  assert.match(scope,/aria-label=/);
});
test("real PRO tier status must come from server; errors cannot silently make access paid",()=>{
  assert.match(badge,/api\/entitlements/);
  assert.match(badge,/status.isError/);
  assert.match(badge,/level:"UNKNOWN"/);
  assert.match(badge,/plan_id==="pro_monthly"/);
  assert.match(badge,/Date.parse\(e.expires_at\)>Date.now\(\)/);
  assert.doesNotMatch(badge,/localStorage\.getItem\("pro"/);
});
test("user gets free markets, personal workspace and research rather than six competing homepage CTAs",()=>{
  assert.match(home,/Смотреть рынок бесплатно/);
  assert.match(home,/Мой VETO/);
  assert.match(home,/Открытые исследования/);
  assert.match(home,/PRO — персональные функции/);
  assert.match(home,/<UnifiedAssetScope compact\s*\/>/);
});

test("owner-only subscription reads, never public write grants or client-key tier claims",()=>{
  const rls=file("db/migrations/20261011_veto_entitlements_self_read.sql");
  const route=file("src/routes/api.entitlements.ts");
  assert.match(rls,/to authenticated/);
  assert.match(rls,/user_id = \(select auth.uid\(\)\)/);
  assert.doesNotMatch(rls,/grant (update|delete|insert)|to anon/i);
  assert.match(route,/verifySupabaseUser\(request\)/);
  assert.match(route,/authorization:token/);
  assert.match(route,/veto_entitlements/);
  assert.match(route,/cache-control/);
  assert.doesNotMatch(route,/request\.url\.searchParams\.get\("userId"/);
});
test("checkout fails closed until signed payment notification and order persistence are ready",()=>{
  const api=file("src/routes/api.payments.now.create.ts");
  const checkout=file("src/routes/checkout.tsx");
  assert.match(api,/nowPaymentsIpnConfigured\(\)/);
  assert.match(api,/commercePersistenceConfigured\(\)/);
  assert.match(api,/!persistence.persisted/);
  assert.match(checkout,/disabled=\{loading\|\|!checkoutReady\|\|alreadyPro\}/);
  assert.match(checkout,/Your PRO subscription is already verified/);
});
