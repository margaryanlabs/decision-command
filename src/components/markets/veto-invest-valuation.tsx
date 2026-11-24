import { useEffect, useId, useRef, useState } from "react";
import {observedDailyClose,type ReportedShares} from "@/domain/veto-invest-observed-inputs";
import {ASSETS} from "@/domain/asset-catalog";
import {researchInstrument} from "@/domain/veto-global-instrument-registry";
import {shareValuation,annualMultiples} from "@/domain/veto-invest-share-value";
import type {AnnualStatement} from "@/domain/veto-invest-filings";
import {dcfScenarios} from "@/domain/veto-invest-dcf-scenarios";
import { dcfMarginToTarget, dcfSensitivity, discountedCashFlow, reverseDcfGrowth } from "@/domain/veto-invest-dcf";
import { useI18n } from "@/lib/i18n";

const fields = [
  { key: "baseFcff", en: "Base unlevered FCF (USD millions)", ru: "Базовый FCFF (млн USD)", initial: "", step: "any" },
  { key: "growth", en: "Annual FCF growth (%)", ru: "Годовой рост FCFF (%)", initial: "5", step: "0.1" },
  { key: "discount", en: "Discount rate (%)", ru: "Ставка дисконтирования (%)", initial: "9", step: "0.1" },
  { key: "terminalGrowth", en: "Perpetual growth (%)", ru: "Рост в постпрогнозном периоде (%)", initial: "2", step: "0.1" },
  { key: "years", en: "Forecast years", ru: "Лет прогноза", initial: "5", step: "1" },
  { key: "netDebt", en: "Net debt (USD millions)", ru: "Чистый долг (млн USD)", initial: "", step: "any" },
  { key: "target", en: "Target enterprise value (USD millions)", ru: "Целевая стоимость бизнеса (млн USD)", initial: "", step: "any" },
] as const;

type Form = Record<(typeof fields)[number]["key"], string>;
const initial = Object.fromEntries(fields.map(field => [field.key, field.initial])) as Form;
const parse = (value: string) => value.trim() ? Number(value) : NaN;

export function VetoInvestValuation({annual=null,symbol="",reportedShares=null}:{annual?:AnnualStatement|null;symbol?:string;reportedShares?:ReportedShares|null}={}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const heading = useId();
  const [form, setForm] = useState(initial);
  const [sensitivityStep, setSensitivityStep] = useState(1);
  const [shares,setShares]=useState("");
  const [referencePrice,setReferencePrice]=useState("");
  const [priceState,setPriceState]=useState<"idle"|"loading"|"ready"|"unavailable">("idle");
  const [observed,setObserved]=useState<ReturnType<typeof observedDailyClose>>(null);
  const priceRequest=useRef<AbortController|null>(null);
  const asset=ASSETS[symbol],instrument=asset?researchInstrument(asset):null;
  useEffect(()=>()=>{const active=priceRequest.current;priceRequest.current=null;active?.abort();},[]);
  async function loadReference(){
    if(!instrument||instrument.kind!=="equity"||instrument.currency!=="USD"||!instrument.mic)return;
    priceRequest.current?.abort();
    const controller=new AbortController();priceRequest.current=controller;setObserved(null);setPriceState("loading");
    const timer=setTimeout(()=>controller.abort(),12000);
    try{
      const response=await fetch("/api/charts-multi-asset?"+new URLSearchParams({symbol,interval:"1day"}),{signal:controller.signal});
      const data:unknown=response.ok?await response.json():null;
      if(priceRequest.current!==controller||controller.signal.aborted)return;
      const value=observedDailyClose(data,{id:instrument.id,symbol:instrument.symbol,mic:instrument.mic,currency:instrument.currency,kind:instrument.kind},Date.now());
      setObserved(value);setPriceState(value?"ready":"unavailable");
    }catch{if(priceRequest.current===controller&&!controller.signal.aborted)setPriceState("unavailable");}
    finally{clearTimeout(timer);if(priceRequest.current===controller&&controller.signal.aborted)setPriceState("unavailable");}
  }
  const [scenarioInputs,setScenarioInputs]=useState({bear:{growth:"",discount:"",terminalGrowth:""},bull:{growth:"",discount:"",terminalGrowth:""}});
  const assumptions = {
    baseFcff: parse(form.baseFcff),
    growth: parse(form.growth) / 100,
    discount: parse(form.discount) / 100,
    terminalGrowth: parse(form.terminalGrowth) / 100,
    years: parse(form.years),
    netDebt: form.netDebt ? parse(form.netDebt) : 0,
  };
  const valuation = discountedCashFlow(assumptions);
  const rates=(id:"bear"|"bull")=>({growth:parse(scenarioInputs[id].growth)/100,discount:parse(scenarioInputs[id].discount)/100,terminalGrowth:parse(scenarioInputs[id].terminalGrowth)/100});
  const scenarios=dcfScenarios(assumptions,rates("bear"),rates("bull"));
  const netDebt=form.netDebt.trim()?parse(form.netDebt):null;
  const shareValue=shareValuation(valuation?.enterpriseValue??null,netDebt,parse(shares),parse(referencePrice));
  const multiples=annualMultiples(parse(referencePrice),parse(shares),netDebt,annual?.values??null);
  const target = parse(form.target);
  const implied = reverseDcfGrowth(assumptions, target);
  const margin = dcfMarginToTarget(valuation, target);
  const sensitivity = dcfSensitivity(assumptions, sensitivityStep / 100);
  const tr = (en: string, translated: string) => ru ? translated : en;
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });
  const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const priceFmt=new Intl.NumberFormat(locale,{style:"currency",currency:"USD",maximumFractionDigits:4});
  const sharePrice=(n:number|null|undefined)=>n==null?"—":priceFmt.format(n);
  const multiple=(n:number|null|undefined)=>n==null?"—":n.toFixed(2)+"×";
  const amount = (value: number | undefined) => value === undefined || !Number.isFinite(value * 1e6) ? "—" : money.format(value * 1e6);

  return <section className="veto-invest-filings__valuation" aria-labelledby={heading}>
    <h2 id={heading}>{tr("Valuation lab", "Оценка стоимости")}</h2>
    <p>{tr("Enter your own assumptions. DCF adjusts enterprise value as you change inputs. Reverse DCF estimates the constant growth rate implied by your target enterprise value.", "Введите свои допущения. DCF пересчитывает стоимость бизнеса при изменении параметров. Обратный DCF показывает темп роста, соответствующий заданной стоимости.")}</p>
    <div className="veto-invest-filings__inputs">
      {fields.map(field => <label key={field.key}>{ru ? field.ru : field.en}
        <input type="number" inputMode={field.key === "years" ? "numeric" : "decimal"} step={field.step}
          value={form[field.key]} onChange={event => setForm({ ...form, [field.key]: event.target.value })}
          placeholder={field.key === "netDebt" || field.key === "target" ? tr("Optional", "Необязательно") : undefined}/>
      </label>)}
    </div>
    {form.baseFcff && !valuation ? <p role="status">{tr("Use a positive base FCFF, a 3–10 year horizon and a discount rate above perpetual growth.", "Укажите положительный FCFF, горизонт 3–10 лет и ставку дисконтирования выше постпрогнозного роста.")}</p> : null}
    <dl className="veto-invest-filings__valuation-output" aria-live="polite">
      <div><dt>{tr("Enterprise value", "Стоимость бизнеса")}</dt><dd>{amount(valuation?.enterpriseValue)}</dd></div>
      <div><dt>{tr("Equity value", "Стоимость собственного капитала")}</dt><dd>{amount(form.netDebt ? valuation?.equityValue : undefined)}</dd></div>
      <div><dt>{tr("Present value of terminal cash flows", "Текущая стоимость постпрогнозного потока")}</dt><dd>{amount(valuation?.presentValueOfTerminal)}</dd></div>
      <div><dt>{tr("Implied annual FCF growth", "Подразумеваемый годовой рост FCFF")}</dt><dd>{implied === null ? "—" : pct.format(implied)}</dd></div>
      {margin !== null && <div>
        <dt>{tr("Margin of safety vs. your target", "Запас прочности к вашей целевой оценке")}</dt><dd>{pct.format(margin)}</dd>
      </div>}
    </dl>
    {form.target && implied === null ? <p role="status">{tr("The target needs valid assumptions and an implied growth rate between −90% and 150%.", "Для цели нужны корректные допущения и подразумеваемый рост от −90% до 150%.")}</p> : null}
    <p className="veto-invest-filings__method">{tr("Discounted annual unlevered cash flows plus perpetuity terminal value. Equity value also requires net debt. Reported operating cash flow less capital expenditure is shown separately in the filings view.", "Дисконтированные годовые FCFF плюс стоимость бессрочного постпрогнозного потока. Для оценки собственного капитала нужен чистый долг. Отчётный операционный поток за вычетом капзатрат показан отдельно.")}</p>
    <div className="veto-invest-scenario">
      <h3>{tr("Bear / Base / Bull","Негативный / базовый / позитивный")}</h3>
      <p>{tr("Set separate growth and discount assumptions. All three cases share your base FCFF, forecast horizon and net debt. No probabilities are assigned.","Укажите отдельные допущения роста и дисконтирования. Все три сценария используют общий базовый FCFF, горизонт и чистый долг. Вероятности не назначаются.")}</p>
      <div className="veto-invest-scenario__grid">{scenarios.rows.map(row=><article key={row.id} data-case={row.id}>
        <h4>{row.id==="bear"?tr("Bear case","Негативный сценарий"):row.id==="bull"?tr("Bull case","Позитивный сценарий"):tr("Base case","Базовый сценарий")}</h4>
        {row.id==="base"?<p>{tr("Uses the main assumptions above.","Используются основные допущения выше.")}</p>:<div className="veto-invest-scenario__fields">{([{id:"growth",label:tr("FCFF growth (%)","Рост FCFF (%)")},{id:"discount",label:tr("Discount rate (%)","Дисконт (%)")},{id:"terminalGrowth",label:tr("Perpetual growth (%)","Бессрочный рост (%)")}] as const).map(field=><label key={field.id}>{field.label}<input type="number" inputMode="decimal" step="0.1" value={scenarioInputs[row.id as "bear"|"bull"][field.id]} onChange={event=>setScenarioInputs(previous=>({...previous,[row.id]:{...previous[row.id as "bear"|"bull"],[field.id]:event.target.value}}))}/></label>)}</div>}
        <dl><div><dt>{tr("Enterprise value","Стоимость бизнеса")}</dt><dd>{amount(row.value?.enterpriseValue)}</dd></div><div><dt>{tr("Equity value","Стоимость капитала")}</dt><dd>{amount(form.netDebt?row.value?.equityValue:undefined)}</dd></div><div><dt>{tr("Terminal value share","Доля постпрогнозной стоимости")}</dt><dd>{row.terminalShare===null?"—":pct.format(row.terminalShare)}</dd></div></dl>
      </article>)}</div>
      <div aria-live="polite" className="veto-invest-scenario__summary">{scenarios.range?<><strong>{tr("Scenario enterprise value range","Сценарный диапазон стоимости бизнеса")}: {amount(scenarios.range.low)} – {amount(scenarios.range.high)}</strong><p>{tr("This is an assumption-dependent range, not a confidence interval or market price target.","Диапазон зависит от допущений и не является доверительным интервалом или целевой рыночной ценой.")}</p></>:<p role="status">{scenarios.status==="UNORDERED"?tr("Scenario values are not ordered Bear ≤ Base ≤ Bull. Review assumptions.","Оценки не упорядочены: негативный ≤ базовый ≤ позитивный. Проверьте допущения."):tr("Enter valid assumptions for all three cases to compare the range.","Введите корректные допущения для всех трёх сценариев.")}</p>}</div>
    </div>
    <div className="veto-invest-scenario" aria-label={tr("Per-share value and multiples","Стоимость акции и мультипликаторы")}>
      <h3>{tr("Per-share value & market multiples","Стоимость акции и рыночные мультипликаторы")}</h3>
      <p>{tr("Enter an assumed USD share price and total equivalent common shares outstanding in millions, on the same share basis. Adjust for share classes, splits and ADR ratios yourself. These are manual inputs, not live market data.","Введите предполагаемую цену акции в USD и общее число эквивалентных обыкновенных акций в миллионах на одинаковой базе. Самостоятельно учтите классы акций, сплиты и коэффициенты ADR. Это ручные данные, а не текущие котировки.")}</p>
      <div className="veto-invest-filings__inputs"><label>{tr("Common shares outstanding (millions)","Обыкновенные акции в обращении (млн)")}<input type="number" inputMode="decimal" min="0" step="any" value={shares} onChange={e=>setShares(e.target.value)}/></label><label>{tr("Assumed reference price (USD)","Предполагаемая цена акции (USD)")}<input type="number" inputMode="decimal" min="0" step="any" value={referencePrice} onChange={e=>setReferencePrice(e.target.value)}/></label></div>
      <div className="veto-invest-scenario__grid">
        <article><h4>{tr("SEC reported shares","Акции по отчётности SEC")}</h4>{reportedShares?<><strong>{new Intl.NumberFormat(locale).format(reportedShares.shares)}</strong><p>{reportedShares.date} · <a href={reportedShares.filingUrl} target="_blank" rel="noreferrer">SEC · {reportedShares.filed}</a></p><p>{tr("Issuer-reported fact; confirm all share classes, ADR ratios and subsequent splits before use.","Факт из отчётности эмитента: проверьте классы акций, коэффициенты ADR и последующие сплиты.")}</p><button type="button" onClick={()=>setShares(String(reportedShares.shares/1e6))}>{tr("Use as assumption","Использовать как допущение")}</button></>:<p>{tr("No recent unambiguous SEC share fact.","Нет свежего однозначного значения SEC.")}</p>}</article>
        <article><h4>{tr("Observed daily close","Подтверждённое дневное закрытие")}</h4>{instrument?.kind==="equity"&&instrument.mic&&instrument.currency==="USD"?<><button type="button" disabled={priceState==="loading"} onClick={()=>void loadReference()}>{priceState==="loading"?tr("Loading…","Загрузка…"):tr("Check daily close","Проверить закрытие")}</button>{observed&&<><strong>{sharePrice(observed.close)}</strong><p>{observed.date} · <a href={observed.sourceUrl} target="_blank" rel="noreferrer">Twelve Data</a></p><small>{tr("Retrieved UTC","Получено UTC")}: {observed.retrievedAt}</small><p>{tr("Split-adjusted historical close. Verify compatibility with the share count.","Историческое закрытие с учётом сплитов. Проверьте совместимость с числом акций.")}</p><button type="button" onClick={()=>setReferencePrice(String(observed.close))}>{tr("Use as assumption","Использовать как допущение")}</button></>}{priceState==="unavailable"&&<p role="status">{tr("Verified price unavailable. Manual assumptions remain available.","Подтверждённая цена недоступна. Возможен ручной ввод.")}</p>}</>:<p>{tr("No supported USD equity listing.","Нет поддерживаемого листинга акций в USD.")}</p>}</article>
      </div>
      <dl className="veto-invest-filings__valuation-output" aria-live="polite">
        <div><dt>{tr("Base model value per share","Базовая модельная стоимость акции")}</dt><dd>{sharePrice(shareValue?.perShare)}</dd></div>
        <div><dt>{tr("Difference vs. assumed price","Отклонение от предполагаемой цены")}</dt><dd>{shareValue?.relativeToReference==null?"—":pct.format(shareValue.relativeToReference)}</dd></div>
        <div><dt>{tr("Assumed market capitalization","Предполагаемая капитализация")}</dt><dd>{multiples?money.format(multiples.marketCap):"—"}</dd></div>
        <div><dt>{tr("Simplified market EV","Упрощённая рыночная стоимость бизнеса")}</dt><dd>{multiples?.enterpriseValue==null?"—":money.format(multiples.enterpriseValue)}</dd></div>
        <div><dt>P/E</dt><dd>{multiple(multiples?.priceEarnings)}</dd></div><div><dt>P/S</dt><dd>{multiple(multiples?.priceSales)}</dd></div><div><dt>P/FCF</dt><dd>{multiple(multiples?.priceFcf)}</dd></div><div><dt>EV/Sales</dt><dd>{multiple(multiples?.evSales)}</dd></div>
      </dl>
      <div className="veto-invest-scenario__grid">{scenarios.rows.map(row=><article key={row.id}><h4>{row.id==="bear"?tr("Bear","Негативный"):row.id==="bull"?tr("Bull","Позитивный"):tr("Base","Базовый")}</h4><p>{tr("Model value per share","Модельная стоимость акции")}</p><strong>{sharePrice(shareValuation(row.value?.enterpriseValue??null,netDebt,parse(shares),parse(referencePrice))?.perShare)}</strong></article>)}</div>
      {annual?<p>{tr("Annual SEC denominator, not TTM:","Годовая отчётность SEC, не TTM:")} {annual.end} · <a href={annual.filingUrl} target="_blank" rel="noreferrer">SEC · {annual.filed}</a></p>:<p>{tr("Annual filing unavailable; filing-based multiples remain blank.","Годовой отчёт недоступен; мультипликаторы по отчётности не рассчитаны.")}</p>}
      <p className="veto-invest-filings__method">{tr("Per-share DCF requires explicit net debt and positive equity value. Simplified EV adds net debt to assumed market cap; it excludes other equity claims and nonoperating adjustments. Multiples use positive annual denominators only. P/FCF uses reported OCF less capex, not FCFF. Values are hypothetical, not trading signals.","DCF на акцию требует явно указанного чистого долга и положительной стоимости капитала. Упрощённый EV прибавляет чистый долг к предполагаемой капитализации, без прочих требований к капиталу и внеоперационных корректировок. Мультипликаторы используют только положительные годовые знаменатели. P/FCF использует OCF минус капзатраты, а не FCFF. Это гипотетические оценки, не торговые сигналы.")}</p>
    </div>
    {sensitivity && <div className="veto-invest-sensitivity">
      <h3>{tr("Valuation sensitivity", "Чувствительность оценки")}</h3>
      <label>
        {tr("Rate step (percentage points)", "Шаг ставок (п. п.)")}
        <select value={sensitivityStep} onChange={event => setSensitivityStep(Number(event.target.value))}>
          {[.5, 1, 2].map(step => <option key={step} value={step}>
            {new Intl.NumberFormat(locale).format(step)}
          </option>)}
        </select>
      </label>
      <table>
        <caption>{tr("Enterprise value in USD by discount rate and perpetual growth",
          "Стоимость бизнеса в USD по ставке дисконтирования и постпрогнозному росту")}</caption>
        <thead><tr>
          <th scope="col">{tr("Discount", "Дисконт")}</th>
          {sensitivity.terminalGrowthRates.map((growth, index) => <th scope="col" key={index}>
            {pct.format(growth)}
          </th>)}
        </tr></thead>
        <tbody>
          {sensitivity.rows.map((row, index) => <tr key={index}>
            <th scope="row">{pct.format(row.discount)}</th>
            {row.values.map((value, column) => <td key={column}
              data-base={index === 1 && column === 1 ? "" : undefined}>
              {amount(value ?? undefined)}
            </td>)}
          </tr>)}
        </tbody>
      </table>
      <p className="veto-invest-filings__method">
        {tr("The center uses your entered rates. A dash indicates an invalid rate pair.",
          "В центре — ваши ставки. Прочерк означает недопустимое сочетание ставок.")}
      </p>
    </div>}
  </section>;
}
