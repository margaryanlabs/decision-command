import {useState} from "react";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {computeDecisionDelta} from "@/domain/veto-charts-decision-delta";
import {historicalPrefix,projectHistoricalDelta,type HistoricalComparison} from "@/domain/veto-copilot-historical.mjs";
export function VetoCopilotHistorical({context,projection,ru}:{context:ChartContext;projection:CopilotProjection;ru:boolean}){
 const [bars,setBars]=useState(12);
 const [result,setResult]=useState<HistoricalComparison|null>(null);
 const [failed,setFailed]=useState(false);
 const tr=(en:string,r:string)=>ru?r:en;
 const enabled=context.replaying&&projection.status==="READY_LOCAL"&&projection.remote==="REPLAY_BLOCKED";
 const current=result&&enabled&&result.sliceKey===projection.sliceKey&&result.currentClose+1===context.asOf&&result.barsBack===bars?result:null;
 const number=(n:number|null)=>n===null?"—":new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:10}).format(n);
 function compare(){
  setResult(null);setFailed(false);
  const prefix=historicalPrefix(context,projection,bars);
  if(prefix.status!=="READY_PREFIX"){setFailed(true);return;}
  const report=projectHistoricalDelta(prefix,computeDecisionDelta(prefix.rows,context.interval,prefix.asOf,bars));
  if(report.status!=="HISTORICAL_RECONSTRUCTION"){setFailed(true);return;}
  setResult(report);
 }
 if(!enabled)return null;
 return <section className="vcp-action-preview" data-veto-historical-intelligence>
  <strong>{tr("Historical intelligence","Исторический интеллект")}</strong>
  <small>{tr("Compare two reconstructed closed-candle prefixes ending no later than the Replay cursor. Not a recorded forecast.","Сравнение двух реконструированных префиксов закрытых свечей не позднее курсора Replay. Не ранее записанный прогноз.")}</small>
  <label>{tr("Earlier checkpoint","Ранее на")}<select value={bars} onChange={e=>{setBars(Number(e.target.value));setResult(null);setFailed(false);}}>{[1,5,12,24].map(n=><option key={n} value={n}>{n} {tr("bars","свечей")}</option>)}</select></label>
  <button type="button" onClick={compare}>{tr("Compare historical states","Сравнить исторические состояния")}</button>
  {failed&&<p role="status">{tr("Exact contiguous prefix or canonical comparison unavailable. No result substituted.","Точный непрерывный префикс или каноническое сравнение недоступны. Подставных результатов нет.")}</p>}
  {current&&<>
   <small>{current.source} · {context.symbol} · {context.interval}</small>
   <small>{new Date(current.earlierClose).toISOString()} → {new Date(current.currentClose).toISOString()}</small>
   <strong>{current.change.directionBefore} → {current.change.directionAfter}</strong>
   <small>{tr("Close change","Изменение закрытия")}: {number(current.change.pricePct)}%</small>
   <small>ATR: {number(current.change.atrPct)}% · RSI: {number(current.change.rsiPoints)} {tr("points","пунктов")}</small>
   <details><summary>{tr("Reconstructed level changes","Изменения расчётных уровней")} ({current.levels.length})</summary>{current.levels.map((l,i)=><small key={i}>{l.kind} · {l.side} · {number(l.before)} → {number(l.after)}</small>)}</details>
   <small>{tr("A level no longer detected is not proof of a breach.","Отсутствие ранее найденного уровня не доказывает его пробой.")}</small>
  </>}
  <small>{tr("Current server archive, EYE and future candles are excluded. Original historical data vintage is not verified. No execution authority.","Текущий серверный архив, EYE и будущие свечи исключены. Исходная историческая версия данных не подтверждена. Нет полномочий на исполнение.")}</small>
 </section>;
}
