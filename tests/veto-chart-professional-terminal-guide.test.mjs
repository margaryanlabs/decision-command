import test from "node:test";
import assert from "node:assert/strict";
import {CHART_GUIDE_STEPS,readChartGuideProgress,markChartGuideStep} from "../src/domain/chart-terminal-guide.ts";
test("guide progress accepts only known unique step ids in canonical order",()=>{
 assert.deepEqual(readChartGuideProgress(null),[]);
 assert.deepEqual(readChartGuideProgress({market:true}),[]);
 assert.deepEqual(readChartGuideProgress(["decision","market","market","unknown"]),["market","decision"]);
 assert.deepEqual(markChartGuideStep(["market"],"interval"),["market","interval"]);
 assert.deepEqual(markChartGuideStep(["market"],"market"),["market"]);
 assert.deepEqual(markChartGuideStep(["market"],"unknown"),["market"]);
});
test("six bilingual guide steps target distinct existing controls",()=>{
 assert.equal(CHART_GUIDE_STEPS.length,6);
 assert.equal(new Set(CHART_GUIDE_STEPS.map(s=>s.id)).size,6);
 assert.equal(new Set(CHART_GUIDE_STEPS.map(s=>s.target)).size,6);
 assert.ok(CHART_GUIDE_STEPS.every(s=>s.ru.length===2&&s.en.length===2&&s.ru.every(Boolean)&&s.en.every(Boolean)));
});
