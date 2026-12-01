import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
function contract(ui,panel,host,check){
check(ui.includes("isCurrentChartAction(candidate,context)"),"canonical validation");
check(ui.includes("gate.propose(action,key,validate)")&&ui.includes("gate.accept(ticket,key,validate)"),"two phase");
check(ui.includes("return()=>gate.cancel()")&&ui.includes("[gate,key,identity]"),"context cleanup");
check(ui.includes("if(!accepted){setNotice"),"reject no dispatch");
check(ui.includes("onAction(accepted)"),"explicit owner dispatch");
check(ui.includes("object.source!==chartCandleSourceForSymbol(context.symbol)"),"source check");
check(ui.includes("object.confirmedAt>context.result.lastCloseTime"),"causal cutoff");
check(ui.includes("buildChartEventStudy(object,context.result.rows)"),"event reuse");
check(panel.includes("turn.answer.action && (copilotProjection ?"),"review-only action UI");
check(panel.includes('selected.kind==="structure_event"')&&panel.includes('phase:"at"'),"event focus");
check(host.includes("if (!isCurrentChartAction(action, context)) return;"),"owner guard preserved");
check(!ui.includes("fetch(")&&!ui.includes("localStorage"),"no network or persistence");
}
test("COP-006A action UI source contracts",()=>{const [ui,panel,host]=["src/components/charts/veto-copilot-action.tsx","src/components/charts/veto-charts-context-panel.tsx","src/components/charts/veto-charts-experience.tsx"].map(p=>readFileSync(new URL("../"+p,import.meta.url),"utf8"));contract(ui,panel,host,(ok,label)=>assert.ok(ok,label));});
