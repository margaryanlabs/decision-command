import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
function checkPoint(host,canvas,panel,ui,check){
check(canvas.includes('onCandleAsk?: (closeTime: number) => void;'),"optional SVG callback");
check(canvas.includes('onClick={()=>onCandleAsk(candle.closeTime)}'),"explicit selected timestamp");
check(canvas.includes('disabled={result.status!=="READY"||waiting||sourceFailed}'),"stale source guard");
check(host.includes('currentCopilotPoint(pointAsk,copilotPointAvailable,activeChartSliceKey,context.selectedObjectId,displayedWindow.rows)'),"point identity, availability and viewport guard");
check(host.includes('pointAsk&&!activePoint?{status:"INVALID_SELECTION" as const}')&&host.includes('setPointAsk({...pointAsk,retired:true})'),"retired point does not become generic reference");
check(host.includes('!panelOpen||tab!=="ask"||space!=="charts"||!copilotReview'),"point retirement on navigation");
check(host.includes('if(!copilotReview)return;')&&host.includes('const valid=!liveSourceUntrusted&&(!nativePrimaryActive||!!rangeScope&&(!!replay||!current.pending&&!current.failed)&&drawingTool==="cursor")&&displayedWindow.rows.some(row=>row.closeTime===closeTime)'),"review-only, scoped native cursor or SVG, trusted visible candle");
check(host.includes('retired:!valid')&&host.includes('copilotPointNonce:pointAsk?.nonce??0'),"expired click has explicit non-reviving point state");
check(host.includes('projectCopilotContext(context,selectedVerifiedMarket??null,candleSource,null,activeChartSliceKey).status==="READY_LOCAL"')&&
  host.includes('copilotPointAvailable?{onCandleAsk:askSelectedCandle}'),"point action waits for verified market context");
check(host.includes('projection.status==="READY_LOCAL"&&projection.focus?.kind==="CANDLE"'),"validate exact point before analysis");
check(host.includes('activePoint?{kind:"CANDLE",closeTime:activePoint.closeTime}'),"point context projection");
check(/\{!recoveryLayout&&<button\s+type="button"\s+className="v12-sheet-handle"/.test(panel),"legacy handle not mounted in recovery inspector");
check(panel.includes('{recoveryLayout&&mobile?<div className="vcd-intelligence-sizes"'),"explicit recovery mobile size controls");
check(panel.includes('copilotPointNonce?: number;')&&panel.includes('+":"+copilotPointNonce}'),"explicit point resets mode");
check(ui.includes('snapshot.focus?.kind!=="CANDLE"'),"no remote action on point");
check(ui.includes('["open","high","low","close","volume"]'),"OHLCV display");
check(ui.includes('Only this candle is used; no later bars'),"point scope disclosure");
}
test("COP-005A point wiring source contracts",()=>{const [host,canvas,panel,ui]=["src/components/charts/veto-charts-experience.tsx","src/components/charts/veto-charts-canvas.tsx","src/components/charts/veto-charts-context-panel.tsx","src/components/charts/veto-copilot-reference.tsx"].map(p=>readFileSync(new URL("../"+p,import.meta.url),"utf8"));checkPoint(host,canvas,panel,ui,(ok,label)=>assert.ok(ok,label));});
