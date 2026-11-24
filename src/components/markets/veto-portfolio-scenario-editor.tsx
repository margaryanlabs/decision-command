import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ASSETS } from "@/domain/asset-catalog";
import { researchInstrument, researchInstrumentLabel } from "@/domain/veto-global-instrument-registry";
import { portfolioWhatIf, portfolioRebalance } from "@/domain/veto-portfolio-what-if";
import type {LedgerScenarioSeed} from "@/domain/veto-portfolio-ledger-scenario";
import {portfolioPolicyReview} from "@/domain/veto-portfolio-policy";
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
  const [limits,setLimits]=useState({maxWeightPct:"",maxStressLossPct:"",maxTurnoverPct:""});
  const policyFields=[{id:"maxWeightPct",label:tr("Maximum single holding (%)","Максимальный вес позиции (%)")},{id:"maxStressLossPct",label:tr("Maximum scenario loss (%)","Максимальный стрессовый убыток (%)")},{id:"maxTurnoverPct",label:tr("Maximum one-way turnover (%)","Максимальный односторонний оборот (%)")}] as const;
  const available = rows.length>=30?[]:assets.filter(asset => !rows.some(row => row.symbol === asset.symbol));
  const populated = rows.length && rows.every(row => row.shockPct.trim() && (row.baseUsd.trim() || row.proposedUsd.trim()));
  const result = populated ? portfolioWhatIf(rows.map(row => ({
    instrumentId: lookup.get(row.symbol)!.id,
    baseUsd: Number(row.baseUsd),
    proposedUsd: Number(row.proposedUsd),
    shockPct: Number(row.shockPct),
  }))) : null;
  const rebalance=populated&&feeBps.trim()!==""?portfolioRebalance(rows.map(row=>({instrumentId:lookup.get(row.symbol)!.id,baseUsd:Number(row.baseUsd),proposedUsd:Number(row.proposedUsd),shockPct:Number(row.shockPct)})),Number(feeBps)):null;
  const policyReady=Object.values(limits).every(value=>value.trim()!=="");
  const policy=populated&&policyReady?portfolioPolicyReview(rows.map(row=>({instrumentId:lookup.get(row.symbol)!.id,baseUsd:Number(row.baseUsd),proposedUsd:Number(row.proposedUsd),shockPct:Number(row.shockPct)})),{maxWeightPct:Number(limits.maxWeightPct),maxStressLossPct:Number(limits.maxStressLossPct),maxTurnoverPct:Number(limits.maxTurnoverPct)}):null;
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
      {seed?<h2>{tr("Invested sleeve scenario","Сценарий инвестированной части")}</h2>:<h1>{tr("Portfolio What-If", "Сценарии портфеля")}</h1>}
      {seed&&<p>{tr("Starting values from your ledger on","Исходные оценки журнала на")} {seed.asOf}. {tr("Cash excluded from all scenario metrics:","Денежный остаток исключён из всех показателей сценария:")} {money(seed.excludedCash)}. {tr("Enter your own shocks and targets. Changes are hypothetical.","Введите свои шоки и целевые суммы. Изменения гипотетические.")}</p>}
      <p>{tr("Compare two hypothetical USD allocations against the same price shocks.", "Сравните два гипотетических портфеля в USD при одинаковых изменениях цен.")}</p>
    </header>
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
          <div><dt>{tr("Largest weight", "Наибольший вес")}</dt><dd>{ratio(model?.largestWeightPct)}</dd></div>
          <div><dt>{tr("Scenario return", "Изменение портфеля")}</dt><dd>{ratio(model?.returnPct)}</dd></div>
          <div><dt>{tr("Value after shocks", "Капитал после изменений")}</dt><dd>{money(model?.stressedTotal)}</dd></div>
        </dl>
      </section>)}
    </div>
    <section className="veto-portfolio-what-if__position" aria-label={tr("Rebalance analysis","Анализ ребалансировки")}>
      <div className="veto-portfolio-what-if__position-head"><div><h2>{tr("Rebalance analysis","Анализ ребалансировки")}</h2><p>{tr("Compare equal-capital allocations before fees. No orders are created.","Сравнение распределений одинакового капитала до комиссий. Ордера не создаются.")}</p></div></div>
      <div className="veto-portfolio-what-if__inputs"><label>{tr("Estimated fees (basis points)","Расчётная комиссия (б.п.)")}<input type="number" min="0" max="1000" step="any" value={feeBps} onChange={e=>setFeeBps(e.target.value)}/></label></div>
      {rebalance?<><div className="veto-portfolio-what-if__comparison"><section><h2>{tr("Hypothetical allocation changes","Гипотетические изменения")}</h2><dl><div><dt>{tr("Buys","Покупки")}</dt><dd>{money(rebalance.buys)}</dd></div><div><dt>{tr("Sells","Продажи")}</dt><dd>{money(rebalance.sells)}</dd></div><div><dt>{tr("One-way turnover","Односторонний оборот")}</dt><dd>{ratio(rebalance.oneWayTurnoverPct)}</dd></div><div><dt>{tr("Estimated fees / extra cash needed","Комиссия / дополнительный остаток")}</dt><dd>{money(rebalance.feeUsd)}</dd></div></dl></section><section><h2>{tr("Allocation drift","Изменение долей")}</h2><dl>{rows.map((row,i)=><div key={row.symbol}><dt>{row.symbol} · {rebalance.changes[i]!.driftPctPoints.toFixed(2)} pp</dt><dd>{money(rebalance.changes[i]!.deltaUsd)}</dd></div>)}</dl></section></div><p>{tr("Fee funding is not included in the target allocation. To preserve targets, reserve the stated extra cash; otherwise recalculate target amounts. Excludes taxes, spreads, slippage and lot constraints.","Комиссия не включена в целевое распределение. Для сохранения долей нужен дополнительный остаток либо перерасчёт целевых сумм. Налоги, спреды, проскальзывание и лоты не учтены.")}</p></>:<p role="status">{tr("Enter equal positive totals for both allocations and a fee between 0 and 1000 basis points.","Укажите одинаковую положительную сумму обоих портфелей и комиссию от 0 до 1000 б.п.")}</p>}
    </section>
    <section className="veto-portfolio-what-if__position veto-portfolio-policy" aria-label={tr("Investment policy","Инвестиционный мандат")}>
      <h2>{tr("Investment policy","Инвестиционный мандат")}</h2>
      <p>{tr("Set your own limits for the proposed allocation. This is a scenario assessment, not a trading approval.","Задайте собственные лимиты для нового распределения. Это проверка сценария, а не разрешение на сделку.")}</p>
      <div className="veto-portfolio-what-if__inputs">{policyFields.map(field=><label key={field.id}>{field.label}<input type="number" min="0" max="100" step="any" value={limits[field.id]} onChange={e=>setLimits(previous=>({...previous,[field.id]:e.target.value}))}/></label>)}</div>
      {policy?<div aria-live="polite">
        <p className="veto-portfolio-policy__summary">{policy.status==="BREACH"?tr("At least one limit is exceeded","Превышен один или несколько лимитов"):policy.status==="INCOMPLETE"?tr("Assessment incomplete","Проверка неполная"):tr("Within the specified limits","В пределах заданных лимитов")}</p>
        <div className="veto-portfolio-policy__checks">{policy.checks.map(check=><article key={check.id} data-status={check.status}><h3>{policyNames[check.id]}</h3><strong>{ratio(check.value??undefined)}</strong><p>{tr("Limit","Лимит")}: {ratio(check.limit)}</p><small>{check.status==="BREACH"?tr("Exceeded","Превышен"):check.status==="UNAVAILABLE"?tr("Not comparable","Несопоставимо"):tr("Within limit","В пределах лимита")}</small></article>)}</div>
        <p>{tr("Effective holdings (inverse sum of squared weights)","Эффективное число позиций (обратная сумма квадратов весов)")}: {policy.base.effectiveHoldings.toFixed(2)} → {policy.proposed.effectiveHoldings.toFixed(2)}. {tr("Turnover requires equal allocated capital. Correlations, liquidity and fees are not included in these policy checks.","Оборот сравнивается при одинаковом капитале. Корреляции, ликвидность и комиссии в этой проверке не учитываются.")}</p>
      </div>:<p role="status">{tr("Enter both allocations, all price shocks and three limits from 0 to 100%.","Введите оба распределения, все ценовые шоки и три лимита от 0 до 100%.")}</p>}
    </section>
    <p>{tr("You supply USD values for long holdings and the change in each price. The result weights each shock by allocated capital and excludes fees, leverage and currency conversion.", "Вы указываете долларовую стоимость длинных позиций и изменения цен. Расчёт учитывает вес каждой позиции. Комиссии, плечо и конвертация валют не учитываются.")}</p>
  </Wrapper>;
}

