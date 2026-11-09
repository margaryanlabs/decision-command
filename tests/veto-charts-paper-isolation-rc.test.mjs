import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const chart=read("src/components/charts/veto-charts-experience.tsx");
const paper=read("src/components/charts/veto-auto-paper-live.tsx");
const identity=read("src/lib/veto-charts-identity.ts");
const account=read("src/components/charts/veto-charts-account.tsx");

test("V109 lazily opens the real forward Paper observer, not a backfilled demo",()=>{
  assert.match(chart,/import\("\.\/veto-auto-paper-live"\)/);
  assert.match(chart,/VetoPrivateAutoTrade ru=\{ru\}/);
  assert.match(chart,/data-v74-auto-trade-entry/);
  assert.match(chart,/PAPER BOT/);
  assert.match(chart,/Suspense fallback=/);
  assert.doesNotMatch(chart,/import\("\.\/veto-autotrade-experience"\)/);
});

test("Paper Bot uses consumer identity, never institutional Decision Command session",()=>{
  assert.match(paper,/@\/lib\/veto-charts-identity/);
  assert.match(paper,/const supabase=vetoChartsSupabase\(\)/);
  assert.doesNotMatch(paper,/@\/lib\/supabase["']/);
  assert.match(paper,/if\(!supabase\)throw Error\("PAPER_SERVER_NOT_CONFIGURED"\)/);
  assert.match(identity,/VITE_VETO_CHARTS_SUPABASE_URL/);
  assert.match(identity,/VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY/);
  assert.doesNotMatch(identity,/service_role|sb_secret_/);
});

test("Public Paper records and personal controls remain separate",()=>{
  assert.match(paper,/rpc\("veto_chart_paper_observer"\)/);
  assert.match(paper,/rpc\("veto_chart_paper_public_runs"\)/);
  assert.match(paper,/rpc\("veto_chart_paper_dashboard"\)/);
  assert.match(paper,/rpc\("veto_chart_paper_control"/);
  assert.match(paper,/if\(!owner\)/);
  assert.match(chart,/no real orders|без реальных сделок/);
});

test("Email OTP cannot be submitted twice by pressing Enter through disabled UI",()=>{
  assert.match(account,/const otpInFlight=useRef\(false\)/);
  assert.match(account,/if\(!client\|\|busy\|\|otpInFlight\.current\)return/);
  assert.match(account,/otpInFlight\.current=true/);
  assert.match(account,/finally\{otpInFlight\.current=false;setBusy\(false\);\}/);
  assert.match(account,/e\.preventDefault\(\)/);
});
