import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {chartCommand} from "../src/domain/veto-chart-command.ts"
import {archiveContext,closedSeries,confirmedObjects} from "../src/domain/veto-chart-evidence.ts"
import {btcReplayArchive} from "../src/domain/veto-btc-history.ts"
import {calculateChartStudy} from "../src/domain/chart-studies.ts"
const source="Hyperliquid/candleSnapshot"
const rows=btcReplayArchive().rows.slice(0,-2)
const context=archiveContext(rows)
test("BTC perpetual replay matches source bytes and EMA seed through cutoff",()=>{
 const fixture=JSON.parse(readFileSync(new URL("fixtures/charts-hyperliquid-btc-4h.json",import.meta.url)))
 assert.equal(rows.length,207)
 assert.deepEqual(rows,fixture.slice(0,207).map(b=>({openTime:b.t,closeTime:b.T,open:+b.o,high:+b.h,low:+b.l,close:+b.c,volume:+b.v,trades:b.n})))
 const values=calculateChartStudy(rows,14400000,{id:"ema",period:200})[0]
 assert.equal(values[198],null)
 let ema=rows.slice(0,200).reduce((sum,b)=>sum+b.close,0)/200
 for(let i=200;i<207;i++)ema+=(rows[i].close-ema)*2/201
 assert.ok(Math.abs(ema-values.at(-1))<1e-8)
 for(const bad of [rows.slice(1).reverse(),[rows[0],...rows],rows.filter((_,i)=>i!==2),[...rows.slice(0,-1),{...rows.at(-1),low:1e9}]]){
 assert.equal(closedSeries(bad,14400000,context.asOf),false)
 }
})
test("explicit EN/RU commands only",()=>{
 for(const [kind,phrases] of Object.entries({
 highlight_support:["Покажи мне зону поддержки непосредственно на графике","Покажи мне ближайшую зону поддержки","Could you please highlight the nearest support zone on my chart?","Show support zones"],
 highlight_resistance:["Теперь сопротивление","Покажи сопротивление","Show resistance levels"],
 draw_trendline:["Draw a trendline","Нарисуй трендовую линию"],draw_fibonacci:["Нанеси Fibonacci","Show Fibonacci"],
 add_indicator:["Добавь EMA 200","Add EMA 200","Покажи RSI"],set_timeframe:["Переключи на 8H","Switch to 8h"],
 set_chart_layout:["Открой второй график ETH","Open Ethereum alongside Bitcoin"],hide_ai_objects:["Убери свои рисунки","Hide AI drawings"]
 }))for(const q of phrases)assert.equal(chartCommand(q)?.kind,kind,q)
 for(const q of ["Покажи поддержку и купи BTC","Draw support at 2000","if it breaks, show support","show support; alert(1)","Add EMA 999","switch to 1M monthly","покажи вероятность","hide all drawings"])assert.equal(chartCommand(q),null,q)
})
test("exact S/R bands, confirmed lines and swings require matching candle witnesses",()=>{
 for(const kind of ["highlight_support","highlight_resistance","draw_fibonacci","draw_trendline"]){
 const first=confirmedObjects(context,source,kind)[0]
 assert.ok(first,kind)
 assert.ok(first.anchors.every(a=>a.confirmedAt<context.asOf))
 for(const bad of [{source:"Binance/klines"},{confirmedAt:context.asOf},{evidenceRefs:[]},{anchors:first.anchors.map(a=>({...a,price:1}))}]){
 assert.deepEqual(confirmedObjects({...context,objects:[{...first,...bad}]},source,kind),[])
 }
 }
 assert.deepEqual(confirmedObjects(context,source,"highlight_support")[0].band,[80766,81171])
})
