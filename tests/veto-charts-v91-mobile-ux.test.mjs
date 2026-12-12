import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V91 mobile signup opens with a Russian-language, accessible card above brand copy",()=>{
  const page=read("src/components/charts/veto-charts-account.tsx");
  const css=read("src/components/charts/veto-charts-v91-intelligence-brand.css");
  const copy=read("src/lib/veto-account-auth-copy.ts");
  assert.match(page,/const auth=ACCOUNT_AUTH_COPY\[locale\]/);
  assert.match(page,/authenticated \? auth\.memberDesc : googleOauthReady \? auth\.oauthDesc : auth\.otpDesc/);
  assert.match(copy,/otpDesc: "Вход по одноразовой ссылке или коду"/);
  assert.match(copy,/oauthDesc: "Быстрый вход с Google или по email"/);
  assert.match(css,/\.vc73-auth \.vc73-card\{order:0\}/);
  assert.match(css,/\.vc73-auth \.vc73-story\{order:1/);
  assert.match(page,/type="email"/);
  assert.match(page,/!normalizeVetoMemberEmail\(email\)/);
  assert.match(page,/isValidVetoEmailOtp\(code\)/);
});

test("narrow landing keeps Genesis and the historical chart explorer on their intended paths",()=>{

  const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
  const css=read("src/components/charts/veto-landing-flagship.css");
  assert.match(landing,/\{showGenesis\s*\?\s*<>\s*<VetoGenesisHero ru=\{ru\} account=\{ru \? account \+ "\?lang=ru" : account\}/);
  const explorer=read("src/components/charts/veto-landing-chart-explorer.tsx");
  assert.match(explorer,/data-landing-chart-source="archive"/);
  assert.match(explorer,/<VetoV87MotionChart ru=\{ru\} snapshot=\{LANDING_BTC_ARCHIVE\}/);
  assert.match(explorer,/Verified historical data is unavailable/);
  assert.match(landing,/<VetoLandingChartExplorer ru=\{ru\}\/>/);
  assert.match(landing,/href="#capabilities"/);
  assert.match(css,/@media \(max-width: 600px\)/);
  assert.match(css,/\.vl-hero \{ grid-template-columns: minmax\(0,1fr\)/);
});

test("V91 preview still keeps all private account routes and research chart",()=>{
  const script=read("scripts/prepare-charts-render-preview.mjs");
  const routes=script.match(/const publicPaths = (\[[^;]+\]);/);
  assert.ok(routes,"public route pre-render list is present");
  const paths=JSON.parse(routes[1]);
  for(const name of ["veto-charts","register","login","account"])
    assert.ok(paths.includes(name),"public preview missing "+name);
  assert.match(script,/copyFile\(index, new URL\("index.html", dir\)\)/);
});
