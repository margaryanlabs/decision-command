import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {intelligenceDisplayLabel as label} from "../src/domain/veto-intelligence-display.mjs";
test("signature labels cover decisions, session states, assumptions, revision comparisons and blind findings",()=>{
 const codes=["UP","DOWN","RANGE","NEUTRAL","WAIT","CONTINUE_RESEARCH","NO_TRADE","FINISHED","EXPIRED","CONTEXT_CHANGED","CAPACITY","ACTIVE","NO_DIRECTIONAL_HYPOTHESIS","INCONCLUSIVE_RANGE","DIRECTION_CONSISTENT","DIRECTION_CONFLICT","NOT_NEW_EVIDENCE","NO_PRIOR_DIRECTIONAL_HYPOTHESIS","UNCHANGED_DIRECTIONAL_RELATION","NEW_DIRECTIONAL_CONFLICT","NEW_DIRECTIONAL_CONSISTENCY","BECAME_INCONCLUSIVE","RANGE_NOT_DIRECTION","REPLAY_ONLY","VIEW_BEHIND_ANALYSIS","BROKEN_OBJECT","UNCONFIRMED_OBJECT","OPPOSING_BOS","SHIFT_CANDIDATE"];
 for(const code of codes){
  assert.notEqual(label(code,false),code);
  assert.match(label(code,true),/[А-Яа-яЁё]/);
 }
 for(const v of [null,undefined,""]){assert.equal(label(v,true),"—");assert.equal(label(v,false),"—");}
 assert.equal(label("FUTURE_RECEIPT_STATE",true),"FUTURE_RECEIPT_STATE");
 assert.equal(label("constructor",false),"constructor");
 assert.equal(label("NEW_DIRECTIONAL_CONFLICT",true),"Новое противоречие направления");
});
test("signature stays presentation-only, reports actual coverage and respects reduced motion",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const fusion=read("src/components/charts/veto-copilot-eye-context.tsx"),report=read("src/components/charts/veto-copilot-decision-report.tsx"),panel=read("src/components/charts/veto-charts-context-panel.tsx"),css=read("src/components/charts/veto-intelligence-signature.css");
 assert.ok(fusion.includes('src="/veto-mark.svg"'));
 assert.ok(fusion.includes('fusion.ma.sections.filter(s=>s.state==="OBSERVED").length+"/3":"—"'));
 assert.ok(fusion.includes('busy&&<p role="status"'));
 assert.ok(fusion.includes('disabled={staticReview||!key||busy}'));
 assert.ok(fusion.includes('MA is not a causal explanation or trade signal'));
 assert.ok(report.includes('JSON.stringify(current,null,2)'));
 assert.ok(report.includes('label(revision.comparison)'));
 assert.ok(report.includes('Directional consistency is not forecast validation'));
 assert.ok(panel.includes('import "./veto-intelligence-signature.css";'));
 assert.ok(css.includes('var(--v19-text'));
 assert.ok(css.includes('data-theme="light"'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
 assert.ok(css.includes('min-height:44px'));
 assert.ok(css.includes('160ms'));
 assert.ok(css.includes('focus-visible'));
});
