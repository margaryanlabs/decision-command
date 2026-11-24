import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ASSETS } from "@/domain/asset-catalog";
import { researchInstrument, researchInstrumentLabel } from "@/domain/veto-global-instrument-registry";
import {cashAwarePortfolio,cashAwareRebalance,cashAwarePolicy} from "@/domain/veto-portfolio-cash";
import {portfolioExposure} from "@/domain/veto-portfolio-exposure";
import {stressAttribution} from "@/domain/veto-portfolio-stress-attribution";
import type {LedgerScenarioSeed} from "@/domain/veto-portfolio-ledger-scenario";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-portfolio-what-if.css";

const assets = Object.values(ASSETS).flatMap(asset => {
  const instrument = researchInstrument(asset);
  return instrument?.mic && instrument.currency ? [{ ...instrument, name: asset.name }] : [];
});
const lookup = new Map(assets.map(asset => [asset.symbol, asset]));
export const portfolioScenarioSupports=(symbol:string)=>lookup.has(symbol);

const inputs = [
  { id: "baseUsd", en: "Base allocation (USD)", ru: "Текущая доля (USD)" },
  { id: "proposedUsd", en: "New allocation (USD)", ru: "Новая доля (USD)" },
  { id: "shockPct", en: "Assumed price change (%)", ru: "Изменение цены (%)" },
] as const;

type Row = { symbol: string; baseUsd: string; proposedUsd: string; shockPct: string };
const empty = (symbol: string): Row => ({ symbol, baseUsd: "", proposedUsd: "", shockPct: "" });

export function ScenarioEditor({ symbol, seed }: { symbol?: string | undefined; seed?: LedgerScenarioSeed }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const [rows, setRows] = useState<Row[]>(()=>seed?seed.rows.map(row=>({...row})):symbol ? [empty(symbol)] : []);
  const [feeBps,setFeeBps]=useState("0");
  const [cashInputs,setCashInputs]=useState(()=>({baseUsd:String(seed?.excludedCash??0),proposedUsd:String(seed?.excludedCash??0)}));
  const [limits,setLimits]=useState({maxWeightPct:"",maxStressLossPct:"",maxTurnoverPct:""});
  const policyFields=[{id:"maxWeightPct",label:tr("Maximum single holding (%)","Максимальный вес позиции (%)")},{id:"maxStressLossPct",label:tr("Maximum scenario loss (%)","Максимальный стрессовый убыток (%)")},{id:"maxTurnoverPct",label:tr("Maximum one-way turnover (%)","Максимальный односторонний оборот (%)")}] as const;
  const available = rows.length>=30?[]:assets.filter(asset => !rows.some(row => row.symbol === asset.symbol));
  const cash={baseUsd:Number(cashInputs.baseUsd),proposedUsd:Number(cashInputs.proposedUsd)};
  const populated=(rows.length>0||cash.baseUsd>0||cash.proposedUsd>0)&&Object.values(cashInputs).every(v=>v.trim()!=="")&&rows.every(row=>row.shockPct.trim()&&(row.baseUsd.trim()||row.proposedUsd.trim()));
  const positions=rows.map(row=>({instrumentId:lookup.get(row.symbol)!.id,baseUsd:Number(row.baseUsd),proposedUsd:Number(row.proposedUsd),shockPct:Number(row.shockPct)}));
  const allocationReady=Object.values(cashInputs).every(v=>v.trim()!=="")&&rows.every(row=>row.baseUsd.trim()||row.proposedUsd.trim());
  const exposure=allocationReady?portfolioExposure(rows.map(row=>{const instrument=lookup.get(row.symbol)!;return {instrumentId:instrument.id,kind:instrument.kind,sector:instrument.sector,baseUsd:Number(row.baseUsd),proposedUsd:Number(row.proposedUsd)};}),cash):null;
  const exposureLabels:Record<string,string>={cash:tr("Cash","Деньги"),direct_equity:tr("Direct equities & ADRs","Акции и расписки"),etf:"ETF",etp:tr("Other exchange-traded products","Прочие биржевые продукты"),other:tr("Other assets","Прочие активы"),technology:tr("Technology","Технологии"),consumer_discretionary:tr("Consumer discretionary","Потребительские товары длительного спроса"),consumer_staples:tr("Consumer staples","Товары первой необходимости"),communication:tr("Communication services","Коммуникации"),financials:tr("Financials","Финансы"),energy:tr("Energy","Энергетика"),health_care:tr("Health care","Здравоохранение"),fund_unresolved:tr("Fund/ETP holdings unresolved","Состав ETF/ETP не раскрыт"),unknown_direct:tr("Unclassified direct equities","Акции без классификации"),other_unresolved:tr("Other unresolved","Прочие без классификации")};
  const result=populated?cashAwarePortfolio(positions,cash):null;
  const attribution=result?.base&&result.proposed?stressAttribution(positions.map((position,i)=>({instrumentId:position.instrumentId,baseImpactUsd:result.base!.impact[i]!,proposedImpactUsd:result.proposed!.impact[i]!})),result.base.total,result.proposed.total):null;
  const symbolById=new Map(assets.map(asset=>[asset.id,asset.symbol]));
  const rebalance=populated&&feeBps.trim()!==""?cashAwareRebalance(positions,cash,Number(feeBps)):null;
  const policyReady=Object.values(limits).every(value=>value.trim()!=="");
  const policy=populated&&policyReady?cashAwarePolicy(positions,cash,{maxWeightPct:Number(limits.maxWeightPct),maxStressLossPct:Number(limits.maxStressLossPct),maxTurnoverPct:Number(limits.maxTurnoverPct)}):null;
  const policyNames={concentration:tr("Position concentration","Концентрация позиций"),stress:tr("Scenario loss","Стрессовый убыток"),turnover:tr("One-way turnover","Односторонний оборот")};
  const currency = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const money = (value: number | undefined) => value === undefined ? "—" : currency.format(value);
  const ratio = (value: number | undefined) => value === undefined ? "—" : percent.format(value / 100);
  const Wrapper=seed?"section":"main";
  return <Wrapper className="veto-portfolio-what-if">
    <header>
      {!seed&&<nav aria-label={tr("Portfolio workspaces", "Разделы портфеля")} className="flex flex-wrap gap-4">
        <Link to="/portfolio">{tr("Portfolio", "Портфель")}</Link>
        <Link to="/portfolio-ledger">{tr("Holdings & Ledger", "Позиции и журнал")}</Link>
        <Link to="/portfolio-performance">{tr("Performance analysis", "Анализ доходности")}</Link>
      </nav>}
      {seed?<h2>{tr("Whole portfolio scenario","Сценарий всего портфеля")}</h2>:<h1>{tr("Portfolio What-If", "Сценарии портфеля")}</h1>}
      {seed&&<p>{tr("Starting values from your ledger on","Исходные оценки журнала на")} {seed.asOf}. {tr("Initial cash included:","Учтён исходный денежный остаток:")} {money(seed.excludedCash)}. {tr("This is an editable hypothetical copy, not a change to the ledger.","Это редактируемая гипотетическая копия, а не изменение журнала.")}</p>}
      <p>{tr("Compare two hypothetical USD allocations against the same price shocks.", "Сравните два гипотетических портфеля в USD при одинаковых изменениях цен.")}</p>
    </header>
    <section className="veto-portfolio-what-if__position" aria-label={tr("USD cash allocation","Денежный остаток в USD")}>
      <h2>{tr("Cash allocation","Денежный остаток")}</h2>
      <p>{tr("Cash contributes to NAV with a zero price shock. Cash movements are not security trades.","Деньги входят в стоимость портфеля с нулевым ценовым шоком. Перемещение денег не считается сделкой.")}</p>
      <div className="veto-portfolio-what-if__inputs">{(["baseUsd","proposedUsd"] as const).map(id=><label key={id}>{id==="baseUsd"?tr("Current cash (USD)","Текущий остаток (USD)"):tr("Target cash before fees (USD)","Целевой остаток до комиссий (USD)")}<input type="number" inputMode="decimal" min="0" step="any" value={cashInputs[id]} onChange={e=>setCashInputs(previous=>({...previous,[id]:e.target.value}))}/></label>)}</div>
    </section>
    {rows.map((row, i) => {
      const identity = lookup.get(row.symbol)!;
      return <section className="veto-portfolio-what-if__position" aria-label={identity.symbol} key={identity.id}>
        <div className="veto-portfolio-what-if__position-head">
          <div><Link to="/asset/$symbol" params={{ symbol: row.symbol }}>{row.symbol}</Link>
            <p>{researchInstrumentLabel(identity, ru)}</p></div>
          <button type="button" aria-label={tr("Remove " + row.symbol, "Удалить " + row.symbol)}
            onClick={() => setRows(rows.filter((_, index) => index !== i))}>{tr("Remove", "Удалить")}</button>
        </div>
        <div className="veto-portfolio-what-if__inputs">{inputs.map(input =>
          <label key={input.id}>{ru ? input.ru : input.en}
            <input type="number" inputMode="decimal" step="any" min={input.id === "shockPct" ? "-100" : "0"}
              value={row[input.id]} onChange={event => setRows(rows.map((previous, index) =>
                i === index ? { ...previous, [input.id]: event.target.value } : previous))}/>
          </label>)}</div>
        {result && <div className="veto-portfolio-what-if__weights">
          <span>{tr("Weight", "Вес")} {ratio(result.base?.weights[i])} → {ratio(result.proposed?.weights[i])}</span>
          <span>{tr("Shock impact", "Вклад в результат")} {money(result.base?.impact[i])} → {money(result.proposed?.impact[i])}</span>
        </div>}
      </section>;
    })}
    {available.length > 0 && <label className="veto-portfolio-what-if__add">{tr("Add an instrument", "Добавить инструмент")}
      <select value="" onChange={event => {
        if (available.some(asset => asset.symbol === event.target.value)) {
          setRows([...rows, empty(event.target.value)]);
        }
      }}>
        <option value="">{tr("Select an instrument", "Выберите инструмент")}</option>
        {available.map(asset => <option value={asset.symbol} key={asset.id}>{asset.symbol} · {asset.name} · {asset.venue}</option>)}
      </select>
    </label>}
    {populated && !result ? <p role="status">{tr("Use nonnegative allocations and price shocks of −100% or above.", "Укажите неотрицательные суммы и изменения цены от −100%.")}</p> : null}
    <div className="veto-portfolio-what-if__comparison" aria-live="polite">
      {([
        [tr("Base scenario", "Текущий сценарий"), result?.base],
        [tr("New scenario", "Новый сценарий"), result?.proposed],
      ] as const).map(([title, model]) => <section key={title}>
        <h2>{title}</h2>
        <dl>
          <div><dt>{tr("Allocated capital", "Распределённый капитал")}</dt><dd>{money(model?.total)}</dd></div>
          <div><dt>{tr("Cash weight","Доля денег")}</dt><dd>{ratio(model?.cashWeightPct)}</dd></div>
          <div><dt>{tr("Largest security weight", "Наибольший вес актива")}</dt><dd>{ratio(model?.largestWeightPct)}</dd></div>
          <div><dt>{tr("Scenario return", "Изменение портфеля")}</dt><dd>{ratio(model?.returnPct)}</dd></div>
          <div><dt>{tr("Value after shocks", "Капитал после изменений")}</dt><dd>{money(model?.stressedTotal)}</dd></div>
        </dl>
      </section>)}
    </div>
    <section className="veto-portfolio-what-if__position" aria-label={tr("Stress attribution","Источники стрессового риска")}>
      <h2>{tr("Stress attribution","Источники стрессового риска")}</h2>
      <p>{tr("Separate losses from gains under your specified shocks. Contributions use each portfolio's full NAV, including cash.","Разделение убытков и прибыли при заданных вами шоках. Вклад рассчитывается от полной стоимости каждого портфеля, включая деньги.")}</p>
      {attribution?<><div className="veto-portfolio-what-if__comparison">{([{label:tr("Current portfolio","Текущий портфель"),data:attribution.base},{label:tr("Target portfolio","Целевой портфель"),data:attribution.proposed}]).map(item=><section key={item.label}><h3>{item.label}</h3><dl>
        <div><dt>{tr("Gross losses","Валовые убытки")}</dt><dd>{money(item.data.grossLossUsd)}</dd></div>
        <div><dt>{tr("Offsetting gains","Компенсирующая прибыль")}</dt><dd>{money(item.data.grossGainUsd)}</dd></div>
        <div><dt>{tr("Net scenario P&L","Итоговый результат")}</dt><dd>{money(item.data.netUsd)}</dd></div>
      </dl></section>)}</div>
      <div className="veto-portfolio-attribution" role="list" aria-label={tr("Instrument contributions, worst target impact first","Вклад инструментов, сначала наибольший целевой убыток")}>
        {attribution.contributions.map(row=><article role="listitem" key={row.instrumentId}>
          <h3>{symbolById.get(row.instrumentId)??row.instrumentId}</h3><dl>
          <div><dt>{tr("P&L · current → target","Результат · текущий → целевой")}</dt><dd>{money(row.baseImpactUsd)} → {money(row.proposedImpactUsd)}</dd></div>
          <div><dt>{tr("NAV contribution (pp)","Вклад в NAV (п.п.)")}</dt><dd>{row.basePctPoints.toFixed(2)} → {row.proposedPctPoints.toFixed(2)}</dd></div>
          <div><dt>{tr("Share of target gross losses","Доля целевых валовых убытков")}</dt><dd>{ratio(row.proposedGrossLossSharePct??undefined)}</dd></div></dl>
          {row.proposedGrossLossSharePct!==null&&<div className="veto-portfolio-exposure__track" aria-hidden="true"><div className="veto-portfolio-exposure__target" style={{width:Math.min(100,row.proposedGrossLossSharePct)+"%"}}/></div>}
        </article>)}
      </div><p>{tr("Hypothetical attribution only; not a probability forecast, covariance-based risk model or trading recommendation.","Гипотетическая декомпозиция; не прогноз вероятности, не ковариационная модель риска и не торговая рекомендация.")}</p></>:<p role="status">{tr("Complete both allocations and all price shocks to see their contributions.","Заполните оба распределения и ценовые шоки для расчёта вклада.")}</p>}
    </section>
    <section className="veto-portfolio-what-if__position" aria-label={tr("Exposure analysis","Анализ структуры капитала")}>
      <h2>{tr("Exposure analysis","Структура капитала")}</h2>
      <p>{tr("Compare allocations before shocks using instrument registry classifications. Fund holdings and overlapping exposures are not available.","Сравните распределения до ценовых шоков по классификации реестра инструментов. Состав фондов и пересечение их позиций не учтены.")}</p>
      {exposure?<><div className="veto-portfolio-exposure__grid">
        {([{title:tr("Asset types","Типы активов"),groups:exposure.kinds},{title:tr("Direct sector allocation","Прямое отраслевое распределение"),groups:exposure.sectors}]).map(section=><div key={section.title} className="veto-portfolio-exposure__panel"><h3>{section.title}</h3><p>{tr("Current → target share of NAV","Текущая → целевая доля NAV")}</p>{section.groups.map(group=><div key={group.id} className="veto-portfolio-exposure__row"><div className="veto-portfolio-exposure__label"><span>{exposureLabels[group.id]??group.id}</span><strong>{ratio(group.basePct)} → {ratio(group.proposedPct)}</strong></div><div className="veto-portfolio-exposure__track" aria-hidden="true"><div className="veto-portfolio-exposure__base" style={{width:Math.min(100,group.basePct)+"%"}}/></div><div className="veto-portfolio-exposure__track" aria-hidden="true"><div className="veto-portfolio-exposure__target" style={{width:Math.min(100,group.proposedPct)+"%"}}/></div></div>)}</div>)}
      </div><p>{tr("Classified direct sectors plus cash (share of NAV):","Классифицированные прямые сектора плюс деньги (доля NAV):")} {ratio(exposure.coveragePct.base)} → {ratio(exposure.coveragePct.proposed)}. {tr("Unresolved funds may materially change true sector exposure; this is not a diversification guarantee.","Нераскрытый состав фондов может существенно изменить реальную отраслевую концентрацию. Это не гарантия диверсификации.")}</p></>:<p role="status">{tr("Enter nonnegative allocations with positive NAV in both scenarios.","Введите неотрицательные суммы с положительной стоимостью обоих портфелей.")}</p>}
    </section>
    <section className="veto-portfolio-what-if__position" aria-label={tr("Rebalance analysis","Анализ ребалансировки")}>
      <div className="veto-portfolio-what-if__position-head"><div><h2>{tr("Rebalance analysis","Анализ ребалансировки")}</h2><p>{tr("Compare equal-capital allocations before fees. No orders are created.","Сравнение распределений одинакового капитала до комиссий. Ордера не создаются.")}</p></div></div>
      <div className="veto-portfolio-what-if__inputs"><label>{tr("Estimated fees (basis points)","Расчётная комиссия (б.п.)")}<input type="number" min="0" max="1000" step="any" value={feeBps} onChange={e=>setFeeBps(e.target.value)}/></label></div>
      {rebalance?<><div className="veto-portfolio-what-if__comparison"><section><h2>{tr("Hypothetical allocation changes","Гипотетические изменения")}</h2><dl><div><dt>{tr("Buys","Покупки")}</dt><dd>{money(rebalance.buys)}</dd></div><div><dt>{tr("Sells","Продажи")}</dt><dd>{money(rebalance.sells)}</dd></div><div><dt>{tr("One-way turnover","Односторонний оборот")}</dt><dd>{ratio(rebalance.oneWayTurnoverPct)}</dd></div><div><dt>{tr("Estimated fees","Расчётная комиссия")}</dt><dd>{money(rebalance.feeUsd)}</dd></div><div><dt>{tr("Cash after fees","Деньги после комиссий")}</dt><dd>{money(rebalance.cashAfterFees)}</dd></div><div><dt>{tr("Funding shortfall","Дефицит средств")}</dt><dd>{money(rebalance.additionalCashRequiredUsd)}</dd></div><div><dt>{tr("Cash target shortfall","Недостача до целевого остатка")}</dt><dd>{money(rebalance.cashTargetShortfallUsd)}</dd></div></dl></section><section><h2>{tr("Allocation drift","Изменение долей")}</h2><dl>{rows.map((row,i)=><div key={row.symbol}><dt>{row.symbol} · {rebalance.changes[i]!.driftPctPoints.toFixed(2)} pp</dt><dd>{money(rebalance.changes[i]!.deltaUsd)}</dd></div>)}</dl></section></div><p>{tr("Fees reduce the target cash balance. A negative balance means the allocation is not fully funded. Excludes taxes, spreads, slippage and lot constraints.","Комиссия уменьшает целевой остаток денег. Отрицательный остаток означает дефицит финансирования. Налоги, спреды, проскальзывание и лоты не учтены.")}</p></>:<p role="status">{tr("Enter equal positive totals for both allocations and a fee between 0 and 1000 basis points.","Укажите одинаковую положительную сумму обоих портфелей и комиссию от 0 до 1000 б.п.")}</p>}
    </section>
    <section className="veto-portfolio-what-if__position veto-portfolio-policy" aria-label={tr("Investment policy","Инвестиционный мандат")}>
      <h2>{tr("Investment policy","Инвестиционный мандат")}</h2>
      <p>{tr("Set your own limits for the proposed allocation. This is a scenario assessment, not a trading approval.","Задайте собственные лимиты для нового распределения. Это проверка сценария, а не разрешение на сделку.")}</p>
      <div className="veto-portfolio-what-if__inputs">{policyFields.map(field=><label key={field.id}>{field.label}<input type="number" min="0" max="100" step="any" value={limits[field.id]} onChange={e=>setLimits(previous=>({...previous,[field.id]:e.target.value}))}/></label>)}</div>
      {policy?<div aria-live="polite">
        <p className="veto-portfolio-policy__summary">{policy.status==="BREACH"?tr("At least one limit is exceeded","Превышен один или несколько лимитов"):policy.status==="INCOMPLETE"?tr("Assessment incomplete","Проверка неполная"):tr("Within the specified limits","В пределах заданных лимитов")}</p>
        <div className="veto-portfolio-policy__checks">{policy.checks.map(check=><article key={check.id} data-status={check.status}><h3>{policyNames[check.id]}</h3><strong>{ratio(check.value??undefined)}</strong><p>{tr("Limit","Лимит")}: {ratio(check.limit)}</p><small>{check.status==="BREACH"?tr("Exceeded","Превышен"):check.status==="UNAVAILABLE"?tr("Not comparable","Несопоставимо"):tr("Within limit","В пределах лимита")}</small></article>)}</div>
        <p>{tr("Effective invested holdings (cash excluded)","Эффективное число инвестированных позиций (без денег)")}: {policy.base.effectiveHoldings?.toFixed(2)??"—"} → {policy.proposed.effectiveHoldings?.toFixed(2)??"—"}. {tr("Turnover requires equal allocated capital. Correlations, liquidity and fees are not included in these policy checks.","Оборот сравнивается при одинаковом капитале. Корреляции, ликвидность и комиссии в этой проверке не учитываются.")}</p>
      </div>:<p role="status">{tr("Enter both allocations, all price shocks and three limits from 0 to 100%.","Введите оба распределения, все ценовые шоки и три лимита от 0 до 100%.")}</p>}
    </section>
    <p>{tr("You supply USD values for long holdings and the change in each price. The result weights each shock by allocated capital and excludes fees, leverage and currency conversion.", "Вы указываете долларовую стоимость длинных позиций и изменения цен. Расчёт учитывает вес каждой позиции. Комиссии, плечо и конвертация валют не учитываются.")}</p>
  </Wrapper>;
}

