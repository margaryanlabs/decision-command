import { useState } from "react";
import { Clock3, Fingerprint, Info } from "lucide-react";
import type { ChartInterval, TechnicalReadout } from "@/domain/veto-auto-chart-analysis";
import "./veto-auto-chart-evidence.css";

const words=(ru:boolean,a:string,b:string)=>ru?a:b;
const number=(value:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:value<1?7:value<100?4:2}).format(value);
const time=(at:number,ru:boolean)=>new Date(at).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",
});

/** Evidence companion for the ORIGINAL deterministic chart analysis.
 * No generative claims: every explanation points to observed candle times
 * at or before the selected point-in-time analysis.
 */
export function VetoAutoChartEvidence({analysis,interval,ru}:{
  analysis:TechnicalReadout;interval:ChartInterval;ru:boolean;
}){
  const hasFib=Boolean(analysis.fibonacci);
  const [chosen,setChosen]=useState<string>(()=>analysis.bands.length?"zone:0":analysis.lines.length?"line:0":hasFib?"fib":"");
  const zone=chosen.startsWith("zone:")?analysis.bands[Number(chosen.slice(5))]:undefined;
  const line=chosen.startsWith("line:")?analysis.lines[Number(chosen.slice(5))]:undefined;
  const fib=chosen==="fib"?analysis.fibonacci:null;
  const empty=!analysis.bands.length&&!analysis.lines.length&&!hasFib;
  return <section className="vc-chart-proof" aria-label={words(ru,"Обоснование линий VETO","Why VETO drew these lines")}>
    <div className="vc-chart-proof__top"><div><Fingerprint size={19}/><span>
      <b>{words(ru,"Почему VETO нарисовал эту линию?","Why did VETO draw this line?")}</b>
      <small>{words(ru,"Конкретные свечи и формулы","Observed candles and calculation rules")}</small>
    </span></div><span className="vc-chart-proof__meta">{interval.toUpperCase()} · {time(analysis.at,ru)} UTC</span></div>
    {empty?<p className="vc-chart-proof__empty">{words(ru,
      "В этом историческом окне не найдено достаточно подтверждённых точек для разметки.",
      "This observed window has insufficient confirmed points to draw evidence-backed levels.")}</p>:<>
      <div className="vc-chart-proof__choices" role="group" aria-label={words(ru,"Выбери линию","Choose a line")}>
        {analysis.bands.map((item,i)=><button type="button" aria-pressed={chosen==="zone:"+i} key={"zone:"+i}
          onClick={()=>setChosen("zone:"+i)}>{item.kind==="support"?words(ru,"Поддержка","Support"):words(ru,"Сопротивление","Resistance")} · {number(item.price)}</button>)}
        {analysis.lines.map((item,i)=><button type="button" aria-pressed={chosen==="line:"+i} key={"line:"+i}
          onClick={()=>setChosen("line:"+i)}>{item.kind==="support"?words(ru,"Линия минимумов","Low trendline"):words(ru,"Линия максимумов","High trendline")}</button>)}
        {hasFib?<button type="button" aria-pressed={chosen==="fib"} onClick={()=>setChosen("fib")}>Fibonacci · 55</button>:null}
      </div>
      <div className="vc-chart-proof__detail" role="status">
        {zone?<><p>{words(ru,
          `Зона вычислена по ${zone.touches} подтверждённым локальным экстремумам. Центр: ${number(zone.price)}. Диапазон: ${number(zone.lower)} – ${number(zone.upper)}.`,
          `Zone from ${zone.touches} confirmed local pivots. Center: ${number(zone.price)}. Range: ${number(zone.lower)} – ${number(zone.upper)}.`)}</p>
          <div className="vc-chart-proof__points">{zone.proof.map((item,i)=><div key={item.at+"-"+i}>
            <Clock3 size={12}/><span>{time(item.at,ru)} UTC</span><b>{number(item.price)}</b>
          </div>)}</div>
          <small>{words(ru,"Каждый экстремум подтверждается двумя следующими закрытыми свечами; близкие уровни объединяются с допуском, зависящим от ATR.",
            "Each pivot requires two subsequent completed bars; nearby pivots are grouped within an ATR-based tolerance.")}</small>
        </>:line?<><p>{words(ru,
          `Линия проходит через два последних подтверждённых ${line.kind==="support"?"минимума":"максимума"} по ценам ${number(line.startPrice)} и ${number(line.endPrice)}.`,
          `Trendline connects the last two confirmed ${line.kind==="support"?"lows":"highs"} at ${number(line.startPrice)} and ${number(line.endPrice)}.`)}</p>
          <div className="vc-chart-proof__points">
            <div><Clock3 size={12}/><span>{time(line.startAt,ru)} UTC</span><b>{number(line.startPrice)}</b></div>
            <div><Clock3 size={12}/><span>{time(line.endAt,ru)} UTC</span><b>{number(line.endPrice)}</b></div>
          </div>
          <small>{words(ru,"Прямая продлевается геометрически. Это не прогноз движения цены и не вход по стратегии.",
            "Straight-line extension is geometric, not a directional forecast or trade entry.")}</small>
        </>:fib?<><p>{words(ru,
          `Fibonacci рассчитан по фактическому диапазону ${number(fib.low)}–${number(fib.high)} за последние 55 закрытых свечей, направление: ${fib.direction}.`,
          `Fibonacci uses the observed ${number(fib.low)}–${number(fib.high)} range over the last 55 completed candles; direction: ${fib.direction}.`)}</p>
          <div className="vc-chart-proof__points">
            <div><Clock3 size={12}/><span>{words(ru,"Минимум","Low")} · {time(fib.lowAt,ru)} UTC</span><b>{number(fib.low)}</b></div>
            <div><Clock3 size={12}/><span>{words(ru,"Максимум","High")} · {time(fib.highAt,ru)} UTC</span><b>{number(fib.high)}</b></div>
          </div>
          <div className="vc-chart-proof__levels">{fib.levels.map(x=><span key={x.ratio}>{x.ratio} · <b>{number(x.price)}</b></span>)}</div>
          <small>{words(ru,"Коэффициенты Fibonacci — арифметические уровни, а не статистическая вероятность реакции цены.",
            "Fibonacci ratios are arithmetic levels, not probabilities of future price reactions.")}</small>
        </>:<p>{words(ru,"Выбери уровень выше.","Select a level above.")}</p>}
      </div>
    </>}
    <p className="vc-chart-proof__foot"><Info size={14}/>{words(ru,
      "Доказательства относятся только к выбранному времени графика. Будущие свечи и последующие экстремумы исключены.",
      "Evidence is calculated only up to the selected candle. Future bars and later pivots are excluded.")}</p>
  </section>;
}
