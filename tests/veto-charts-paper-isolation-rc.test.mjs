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
  assert.match(chart,/designActive&&<details className="vcd-paper-workspace"/);
  assert.match(chart,/\{memberExperienceEnabled&&<button type="button" className="vcd-section-action" onClick=\{\(\)=>\{setPaperReview\(null\);setFocusedPaperRunId\(null\);setAutoTradeOpen\(true\);\}\}>Paper Bot/);
  assert.match(chart,/\{memberExperienceEnabled && autoTradeOpen && !researchOnlySelected && <div id="v74-auto-trade-native" data-v74-native-host>/);
  assert.match(paper,/<h1 id="v75-title">PAPER BOT/);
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
  assert.match(paper,/без реальных ордеров/);
  assert.match(paper,/no live orders/);
  assert.match(paper,/isPaperRunsEnvelope\(result.data,"private"\)/);
  assert.match(paper,/valid\(v\)&&v.public_observer===false/);
  assert.match(paper,/valid\(v\)&&v.public_observer===true/);
  assert.match(paper,/if\(verifiedUser.error\|\|verifiedUser.data.user\?\.id!==userId\)/);
  assert.match(paper,/if\(formerOwner.current!==commandOwner\)return/);
});

test("Email OTP cannot be submitted twice by pressing Enter through disabled UI",()=>{
  assert.match(account,/const otpInFlight=useRef\(false\)/);
  assert.match(account,/if\(!client\|\|busy\|\|otpInFlight\.current\)return/);
  assert.match(account,/otpInFlight\.current=true/);
  assert.match(account,/finally\{otpInFlight\.current=false;setBusy\(false\);\}/);
  assert.match(account,/e\.preventDefault\(\)/);
});


test("Paper terminal host is member-only and excludes research-only instruments",()=>{
  const gate=chart.match(/\{(memberExperienceEnabled && autoTradeOpen && !researchOnlySelected) && <div id="v74-auto-trade-native"/)?.[1];
  assert.ok(gate);
  const mounted=new Function("memberExperienceEnabled","autoTradeOpen","researchOnlySelected","return "+gate);
  for(const member of [false,true])for(const open of [false,true])for(const research of [false,true]){
    assert.equal(mounted(member,open,research),member&&open&&!research);
  }
});
