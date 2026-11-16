import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=(name)=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const account=read("src/components/charts/veto-charts-account.tsx");
const terminal=read("src/components/charts/veto-charts-experience.tsx");
const heroCSS=read("src/components/charts/veto-charts-v92-cinematic.css");
const accessCSS=read("src/components/charts/veto-charts-v92-access.css");
const terminalCSS=read("src/components/charts/veto-charts-v92-terminal.css");

test("V92 preview is visually distinct and preserves the real interactive chart",()=>{
  assert.ok(landing.includes('data-v92-release="cinematic-rebuild"'));
  assert.ok(landing.includes("RESEARCH · EVIDENCE FIRST"));
  assert.ok(landing.includes("vc92-visual-shell"));
  assert.ok(landing.includes('<VetoV87MotionChart ru={ru}/>'));
  assert.ok(landing.includes('to="/veto-charts"'));
  assert.ok(landing.includes('const memberLink=(signedIn:boolean)=>signedIn?"/account":existingUserOnly?"/login":"/register"'));
  assert.ok(landing.includes('to={signedIn?"/account":"/login"}'));
  assert.ok(heroCSS.includes(".vc92-cinematic .vc92-visual-shell"));
  assert.ok(heroCSS.includes(".vc92-cinematic .vc92-scene"));
  assert.ok(heroCSS.includes("#ff553d"));
  assert.ok(heroCSS.includes("@media(max-width:550px)"));
  assert.ok(heroCSS.includes("prefers-reduced-motion:reduce"));
  assert.ok(landing.includes("ДЕМО-ДАННЫЕ · НЕ КОТИРОВКИ"));
});

test("V92 puts email input ahead of the test-only SMTP notice",()=>{
  assert.ok(account.includes('data-v92-access="rebuilt"'));
  assert.ok(account.includes("MEMBER SPACE"));
  assert.ok(account.includes("SECURE ACCESS"));
  assert.ok(account.includes("vc92-access-crest"));
  assert.ok(accessCSS.includes(".vc92-auth .vc73-card"));
  assert.ok(accessCSS.includes("@media(max-width:550px)"));
  assert.ok(account.indexOf('id="vc73-email"') < account.indexOf('className="vc86-email-beta-note"'));
  assert.ok(account.includes("Email-доступ проходит финальную проверку."));
  assert.ok(account.includes("signInWithOtp"));
  assert.ok(account.includes("verifyOtp"));
});

test("V92 terminal is a visual-only refinement of real source-backed candles",()=>{
  assert.ok(terminal.includes('data-v92-terminal="visual-refresh"'));
  assert.ok(terminal.includes('className="vc92-terminal-release"'));
  assert.ok(terminal.includes('VetoChartsCanvas'));
  assert.ok(terminalCSS.includes(".v10-workspace[data-theme=\"dark\"][data-v92-terminal]"));
  assert.ok(!terminalCSS.includes("fillPrice") && !terminalCSS.includes("candleSnapshot"));
  assert.ok(terminalCSS.includes("@media(max-width:700px)"));
});
