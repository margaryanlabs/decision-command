import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ASSETS } from "@/domain/asset-catalog";
import { researchInstrument, researchInstrumentLabel } from "@/domain/veto-global-instrument-registry";
import { portfolioWhatIf, portfolioRebalance, PORTFOLIO_SCENARIO_SYMBOLS, isPortfolioScenarioSymbol } from "@/domain/veto-portfolio-what-if";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-portfolio-what-if.css";

const assets = PORTFOLIO_SCENARIO_SYMBOLS.flatMap(symbol => {
  const asset = ASSETS[symbol];
  if (!asset) return [];
  const instrument = researchInstrument(asset);
  return instrument ? [{ ...instrument, name: asset.name }] : [];
});
const lookup = new Map<string, (typeof assets)[number]>(assets.map(asset => [asset.symbol, asset]));

export const Route = createFileRoute("/_shell/portfolio-scenarios")({
  validateSearch: (params: Record<string, unknown>): {symbol?: string} =>
    isPortfolioScenarioSymbol(params["symbol"]) && lookup.has(params["symbol"]) ? { symbol: params["symbol"] } : {},
  head: () => ({ meta: [{ title: "VETO Portfolio — What-if scenarios" }] }),
  component: ScenarioPage,
});

const inputs = [
  { id: "baseUsd", en: "Base allocation (USD)", ru: "Текущая доля (USD)" },
  { id: "proposedUsd", en: "New allocation (USD)", ru: "Новая доля (USD)" },
  { id: "shockPct", en: "Assumed price change (%)", ru: "Изменение цены (%)" },
] as const;

type Row = { symbol: string; baseUsd: string; proposedUsd: string; shockPct: string };
const empty = (symbol: string): Row => ({ symbol, baseUsd: "", proposedUsd: "", shockPct: "" });

function ScenarioPage() {
  const { symbol } = Route.useSearch();
  return <ScenarioEditor key={symbol ?? ""} symbol={symbol} />;
}

function ScenarioEditor({ symbol }: { symbol: string | undefined }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const [rows, setRows] = useState<Row[]>(symbol ? [empty(symbol)] : []);
  const [feeBps,setFeeBps]=useState("0");
  const available = assets.filter(asset => !rows.some(row => row.symbol === asset.symbol));
  const populated = rows.length && rows.every(row => row.shockPct.trim() && (row.baseUsd.trim() || row.proposedUsd.trim()));
  const result = populated ? portfolioWhatIf(rows.map(row => ({
    instrumentId: lookup.get(row.symbol)!.id,
    baseUsd: Number(row.baseUsd),
    proposedUsd: Number(row.proposedUsd),
    shockPct: Number(row.shockPct),
  }))) : null;
  const rebalance=populated&&feeBps.trim()!==""?portfolioRebalance(rows.map(row=>({instrumentId:lookup.get(row.symbol)!.id,baseUsd:Number(row.baseUsd),proposedUsd:Number(row.proposedUsd),shockPct:Number(row.shockPct)})),Number(feeBps)):null;
  const currency = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const money = (value: number | undefined) => value === undefined ? "—" : currency.format(value);
  const ratio = (value: number | undefined) => value === undefined ? "—" : percent.format(value / 100);
  return <main className="veto-portfolio-what-if">
    <header>
      <nav aria-label={tr("Portfolio workspaces", "Разделы портфеля")} className="flex flex-wrap gap-4">
        <Link to="/portfolio">{tr("Portfolio", "Портфель")}</Link>
        <Link to="/portfolio-ledger">{tr("Holdings & Ledger", "Позиции и журнал")}</Link>
        <Link to="/portfolio-performance">{tr("Performance analysis", "Анализ доходности")}</Link>
      </nav>
      <h1>{tr("Portfolio What-If", "Сценарии портфеля")}</h1>
      <p>{tr("Compare two hypothetical USD allocations against the same price shocks.", "Сравните два гипотетических портфеля в USD при одинаковых изменениях цен.")}</p>
      <p className="veto-portfolio-input-policy" role="note">{tr("An empty allocation means zero for that scenario; enter a price shock explicitly for each instrument. These are hypothetical inputs, not imported holdings or live valuations.","Пустая сумма означает нулевую долю в соответствующем сценарии; изменение цены нужно указать явно для каждого инструмента. Это гипотетические значения, а не импортированные позиции или текущие оценки.")}</p>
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
              placeholder={input.id==="shockPct"?tr("Required","Обязательно"):"0"} value={row[input.id]} onChange={event => setRows(rows.map((previous, index) =>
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
    <p>{tr("You supply USD values for long holdings and the change in each price. The result weights each shock by allocated capital and excludes fees, leverage and currency conversion.", "Вы указываете долларовую стоимость длинных позиций и изменения цен. Расчёт учитывает вес каждой позиции. Комиссии, плечо и конвертация валют не учитываются.")}</p>
  </main>;
}

