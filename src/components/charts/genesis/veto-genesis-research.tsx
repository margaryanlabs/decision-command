import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { verifyEyeOfficialMacroDesk } from "@/domain/eye-official-macro";
import type { AnnualStatement } from "@/domain/veto-invest-filings";
import { SEC_COMPANIES, extendedFinancialRatios } from "@/domain/veto-invest-filings";
import { portfolioWhatIf } from "@/domain/veto-portfolio-what-if";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { useI18n } from "@/lib/i18n";

const desks = { eye: "VETO EYE", invest: "VETO Invest", portfolio: "VETO Portfolio" } as const;
const lenses = ["eye", "invest", "portfolio"] as const;
const shocks = [-5, -10, -20] as const;
type Reading = { label: string; value: string; date: string; source: string };
type Result = { status: "idle" | "loading" | "unavailable" } | { status: "ready"; readings: Reading[] };

export function VetoGenesisResearch({ ru, onNavigate }: { ru: boolean; onNavigate: (target: string) => void }) {
  const { locale } = useI18n();
  const [lens, setLens] = useState<(typeof lenses)[number]>("eye");
  const [issuer, setIssuer] = useState<(typeof SEC_COMPANIES)[number]>(SEC_COMPANIES[0]);
  const [shock, setShock] = useState<(typeof shocks)[number]>(-10);
  const [result, setResult] = useState<Result>({ status: "idle" });
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => {
    const pending = request.current;
    request.current = null;
    pending?.abort();
  }, []);
  useEffect(() => {
    const pending = request.current;
    request.current = null;
    pending?.abort();
    setResult({ status: "idle" });
  }, [ru]);

  const tr = (en: string, translated: string) => ru ? translated : en;
  const numberLocale = ru ? "ru-RU" : "en-US";
  const currency = new Intl.NumberFormat(numberLocale, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const number = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 2 });
  const paths = { eye: "/eye-lite", invest: "/invest?symbol=" + issuer.symbol, portfolio: "/portfolio-scenarios?symbol=SPY" };
  const scenario = lens === "portfolio" ? portfolioWhatIf([
    { instrumentId: "SPY", baseUsd: 7000, proposedUsd: 5000, shockPct: shock },
    { instrumentId: "TLT", baseUsd: 3000, proposedUsd: 5000, shockPct: 0 },
  ]) : null;

  function resetResult() {
    const pending = request.current;
    request.current = null;
    pending?.abort();
    setResult({ status: "idle" });
  }

  async function loadResearch() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    setResult({ status: "loading" });
    onNavigate("genesis_research_load_" + lens);
    try {
      const endpoint = lens === "eye" ? "/api/eye-official-macro" : "/api/charts-invest-filings?symbol=" + issuer.symbol;
      const response = await fetch(endpoint, { signal: controller.signal, headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Research source unavailable");
      const data: unknown = await response.json();
      const readings: Reading[] = [];
      if (lens === "eye") {
        const desk = verifyEyeOfficialMacroDesk(data, Date.now());
        for (const metric of desk?.statistics.metrics ?? []) readings.push({
          label: ru ? metric.titleRu : metric.titleEn,
          value: number.format(metric.value) + (metric.unit === "PERCENT" ? "%" : tr(" ths.", " тыс.")),
          date: metric.period,
          source: metric.sourceUrl,
        });
      } else if (data && typeof data === "object") {
        const filing = data as { ok?: boolean; issuer?: { symbol?: string }; statements?: AnnualStatement[] };
        const annual = Array.isArray(filing.statements) ? filing.statements[0] : undefined;
        if (filing.ok === true && filing.issuer?.symbol === issuer.symbol && annual &&
            typeof annual.end === "string" && /^\d{4}-\d{2}-\d{2}$/.test(annual.end) &&
            typeof annual.filingUrl === "string" && /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\//.test(annual.filingUrl)) {
          for (const [metric, label] of [
            ["revenue", tr("Revenue", "Выручка")],
            ["netIncome", tr("Net income", "Чистая прибыль")],
            ["grossProfit", tr("Gross profit", "Валовая прибыль")],
          ] as const) {
            const value = annual.values?.[metric];
            if (typeof value === "number" && Number.isFinite(value))
              readings.push({ label, value: currency.format(value), date: annual.end, source: annual.filingUrl });
          }
          if (annual.values && typeof annual.values === "object") {
            const margin = extendedFinancialRatios(annual).grossMargin;
            if (margin !== null) readings.push({
              label: tr("Gross margin (calculated)", "Валовая маржа (расчёт)"),
              value: number.format(margin * 100) + "%", date: annual.end, source: annual.filingUrl,
            });
          }
        }
      }
      if (request.current === controller)
        setResult(!controller.signal.aborted && readings.length ? { status: "ready", readings } : { status: "unavailable" });
    } catch {
      if (request.current === controller) setResult({ status: "unavailable" });
    } finally {
      clearTimeout(timeout);
    }
  }

  return <section id="veto-research" className="genesis-band genesis-research" aria-labelledby="genesis-research-title">
    <div className="genesis-shell">
      <p className="genesis-kicker">VETO / {tr("CROSS-ASSET RESEARCH", "МЕЖРЫНОЧНЫЕ ИССЛЕДОВАНИЯ")}</p>
      <h2 id="genesis-research-title">{tr("Beyond one market.", "За пределами одного рынка.")}</h2>
      <div className="genesis-research-desk">
        <div className="genesis-switches" role="group" aria-label={tr("Research workspaces", "Исследовательские разделы")}>
          {lenses.map(item => <button key={item} type="button" aria-pressed={item === lens}
            onClick={() => {
              if (item === lens) return;
              resetResult();
              setLens(item);
              onNavigate("genesis_research_" + item);
            }}>{desks[item]}</button>)}
        </div>
        <div className="genesis-research-panel">
          {lens === "eye" && <>
            <h3>{tr("Read the release.", "Разберите макрорелиз.")}</h3>
            <p>{tr("Retrieve the US inflation and employment figures used by VETO EYE. The BLS series may include revisions.",
              "Загрузите показатели инфляции и занятости США, которые использует VETO EYE. Ряды BLS могут содержать пересмотры.")}</p>
          </>}
          {lens === "invest" && <>
            <h3>{tr("Go to the filing.", "Откройте отчётность.")}</h3>
            <p>{tr("Inspect annual revenue, earnings and available gross margin from the SEC filing cited by VETO Invest.",
              "Проверьте годовую выручку, прибыль и доступную валовую маржу по отчёту SEC, на который ссылается VETO Invest.")}</p>
            <div className="genesis-switches" role="group" aria-label={tr("Company", "Компания")}>
              {SEC_COMPANIES.map(company => <button key={company.symbol} type="button" aria-pressed={issuer === company}
                onClick={() => { if (issuer !== company) { resetResult(); setIssuer(company); } }}>{company.symbol}</button>)}
            </div>
          </>}
          {scenario?.base && scenario.proposed && <>
            <h3>{tr("Change the assumption.", "Измените допущение.")}</h3>
            <p>{tr("Compare two hypothetical USD 10,000 portfolios under the same SPY shock. TLT is held flat.",
              "Сравните два условных портфеля по 10 000 USD при одинаковом снижении SPY. Цена TLT фиксирована.")}</p>
            <div className="genesis-switches" role="group" aria-label={tr("SPY price shock", "Снижение цены SPY")}>
              {shocks.map(item => <button key={item} type="button" aria-pressed={item === shock}
                onClick={() => { setShock(item); onNavigate("genesis_portfolio_shock"); }}>{item}%</button>)}
            </div>
            <div className="genesis-portfolio-comparison" aria-live="polite">
              {[scenario.base, scenario.proposed].map((allocation, index) => <div className="genesis-allocation" key={index}>
                <div className="genesis-allocation-label"><strong>{allocation.weights.map((weight, i) => number.format(weight) + "% " + (i === 0 ? "SPY" : "TLT")).join(" · ")}</strong><span>{currency.format(allocation.stressedTotal)}</span></div>
                <div className="genesis-allocation-track" aria-hidden="true">{allocation.weights.map((weight, i) => <span key={i} style={{ width: weight + "%" }}/>)}</div>
                <div className="genesis-allocation-label"><span>{tr("Scenario P&L", "Результат сценария")}</span><strong>{currency.format(allocation.pnl)} · {number.format(allocation.returnPct)}%</strong></div>
              </div>)}
              <p>{tr("Difference in scenario P&L", "Разница результатов сценария")}: <strong>{currency.format(scenario.proposed.pnl - scenario.base.pnl)}</strong></p>
            </div>
            <p className="genesis-research-note">{tr("Illustrative assumptions only. No prediction, transaction, fees or change in TLT price.", "Условные допущения. Не прогноз и не сделка; комиссии и изменение цены TLT не учитываются.")}</p>
          </>}
          {lens !== "portfolio" && <>
            <button type="button" className="genesis-button" disabled={result.status === "loading"}
              onClick={() => void loadResearch()}>
              {result.status === "ready" ? tr("Refresh", "Обновить") : tr("Load official data", "Загрузить официальные данные")}
            </button>
            <div aria-live="polite">
              {result.status === "loading" && <p>{tr("Retrieving source data…", "Загружаем данные источника…")}</p>}
              {result.status === "unavailable" && <div className="genesis-source-unavailable"><p>{tr("Verified data is currently unavailable. No figures have been substituted.", "Проверенные данные сейчас недоступны. Подставные значения не используются.")}</p>
                <a className="genesis-link" href={lens === "eye" ? "https://www.bls.gov/" : "https://www.sec.gov/edgar/browse/?CIK=" + issuer.cik}>{tr("Open official source", "Открыть официальный источник")}<ArrowUpRight size={15} aria-hidden="true"/></a>
              </div>}
              {result.status === "ready" && <dl className="genesis-readings">
                {result.readings.map(reading => <div key={reading.label}>
                  <dt>{reading.label} <a href={reading.source}>{reading.date} ↗</a></dt><dd>{reading.value}</dd>
                </div>)}
              </dl>}
            </div>
          </>}
        </div>
        <div className="genesis-research-links">
          <a className="genesis-link" href={localizedPublicHref(paths[lens], locale)} onClick={() => onNavigate("genesis_product_" + lens)}>
            {tr("Open", "Открыть")} {desks[lens]}<ArrowUpRight size={15} aria-hidden="true"/>
          </a>
          <a className="genesis-link" href={localizedPublicHref("/academy/professional", locale)} onClick={() => onNavigate("genesis_research_tools")}>
            {tr("Professional research methods", "Профессиональные методы исследования")}<ArrowUpRight size={15} aria-hidden="true"/>
          </a>
        </div>
      </div>
    </div>
  </section>;
}
