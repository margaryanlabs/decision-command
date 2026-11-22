import { accountHref } from "@/domain/veto-charts-account-route";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, ChevronRight, ShieldCheck } from "lucide-react";
import { HELIX_BOT_CATALOG } from "@/domain/veto-helix-catalog";
import { chartsPriceUsd } from "@/domain/veto-charts-commerce";
import { tradeRiskBudgetPreview, tradeRiskPreview } from "@/domain/veto-trade-risk-preview";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import {
  eyeMarketObservationLabel, eyeMarketObservationState, parseVerifiedEyeMarketReport,
  type EyeMarketReport,
} from "@/domain/eye-lite-market";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoProductArt } from "./veto-product-art";

type LocaleProps = { ru: boolean };
type Copy = readonly [en: string, ru: string];

function TextLink({ href, ru, children }: LocaleProps & { href: string; children: ReactNode }) {
  return <a className="vl-text-link" href={localizedPublicHref(href, ru ? "ru" : "en")}>
    {children} <ArrowUpRight size={16} aria-hidden="true"/>
  </a>;
}

function SceneHeading({ product, title, children }: { product?: string; title: string; children?: ReactNode }) {
  return <header className="vl-scene-head">
    {product && <p className="vl-kicker">{product}</p>}
    <h2>{title}</h2>
    {children && <p>{children}</p>}
  </header>;
}

function useVisiblePanel() {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const target = ref.current;
    if (!target || visible) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "180px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [visible]);
  return { ref, visible };
}

const workflow: { label: Copy; title: Copy; detail: Copy; href: string; link: Copy }[] = [
  { label: ["Market", "Рынок"], title: ["Start with the source.", "Начните с источника."],
    detail: ["Check the venue, instrument, timeframe and last closed candle before interpreting a move.", "Проверьте биржу, инструмент, таймфрейм и время последней закрытой свечи."],
    href: "#capabilities", link: ["Inspect the chart", "Изучить график"] },
  { label: ["Evidence", "Доказательства"], title: ["Trace a level to its candles.", "Проследите уровень до опорных свечей."],
    detail: ["AutoCharts marks structure using confirmed pivots. Open the chart layers and inspect the evidence behind the levels.", "AutoCharts отмечает структуру по подтверждённым экстремумам. Откройте слои графика и проверьте происхождение уровней."],
    href: "#capabilities", link: ["Explore chart layers", "Посмотреть слои"] },
  { label: ["Decision", "Решение"], title: ["Make the thesis testable.", "Задайте проверяемую гипотезу."],
    detail: ["Define the evidence that confirms or invalidates the idea. WAIT records that the rule has yet to be met.", "Задайте условия подтверждения и отмены идеи. WAIT означает, что правило входа ещё не выполнено."],
    href: "#veto-decision", link: ["Explore a WAIT decision", "Разобрать решение WAIT"] },
  { label: ["Risk", "Риск"], title: ["Price the downside first.", "Сначала оцените возможный убыток."],
    detail: ["A stop distance, notional and cost assumption turn a proposed trade into a loss estimate that can be checked against a budget.", "Расстояние до стопа, объём и оценка издержек позволяют сопоставить возможный убыток с бюджетом риска."],
    href: "#veto-risk", link: ["Test a risk limit", "Проверить лимит риска"] },
  { label: ["Paper", "Paper"], title: ["Run the strategy on virtual capital.", "Проверьте стратегию на виртуальном капитале."],
    detail: ["Paper Trading records modeled activity and its assumptions. Live execution is subject to separate authorization.", "Paper Trading сохраняет результаты симуляции и допущения. Для реального исполнения требуется отдельный допуск."],
    href: "#veto-paper-helix", link: ["Explore the Paper Lab", "Изучить Paper Lab"] },
  { label: ["Outcome", "Результат"], title: ["Review what followed the decision.", "Проверьте, что было после решения."],
    detail: ["Compare the observed outcome with the original evidence, the conditions for entry and the costs of a modeled fill.", "Сопоставьте результат с исходными доказательствами, условиями входа и издержками симуляции."],
    href: "#veto-decision", link: ["Review the historical case", "Разобрать исторический случай"] },
  { label: ["Memory", "История"], title: ["Keep the evidence with the decision.", "Сохраните решение вместе с доказательствами."],
    detail: ["Decision Memory and the journal give you a record to revisit when similar conditions appear.", "Decision Memory и журнал помогают вернуться к предыдущему разбору, когда появляются похожие условия."],
    href: "/account?view=journal", link: ["Open Journal & Memory", "Открыть журнал"] },
];

export function VetoLandingWorkflow({ ru }: LocaleProps) {
  const [index, select] = useState(0);
  const copy = ru ? 1 : 0;
  const stage = workflow[index]!;
  return <section id="workflow" className="vl-section vl-workflow">
    <SceneHeading title={ru ? "Одно решение. Весь путь." : "One decision. The whole process."}>
      {ru ? "Проследите путь от рыночных данных до разбора результата." : "Follow the evidence from the first candle to the outcome review."}
    </SceneHeading>
    <div className="vl-workflow-rail" role="group" aria-label={ru ? "Этапы решения" : "Decision stages"}>
      {workflow.map((item, i) => <button type="button" key={item.label[0]} aria-pressed={index === i}
        aria-controls="vl-workflow-detail" onClick={() => select(i)}>
        {item.label[copy]}{i < workflow.length - 1 && <ChevronRight size={15} aria-hidden="true"/>}
      </button>)}
    </div>
    <div className="vl-workflow-detail" id="vl-workflow-detail">
      <div key={index} className="vl-reading">
        <h3>{stage.title[copy]}</h3><p>{stage.detail[copy]}</p>
        <TextLink ru={ru} href={stage.href}>{stage.link[copy]}</TextLink>
      </div>
      <VetoProductArt kind={index < 2 ? "layers" : index < 4 ? "network" : "lanes"}/>
    </div>
  </section>;
}

const helix: { label: Copy; title: Copy; detail: Copy; view: string }[] = [
  { label: ["Observe", "Наблюдение"], title: ["Market context", "Контекст рынка"],
    detail: ["The example starts in a range. A break remains a hypothesis until the evidence supports it.", "В примере рынок находится в диапазоне. Пробой остаётся гипотезой до подтверждения."], view: "intelligence" },
  { label: ["Evaluate", "Оценка"], title: ["Strategy evaluation", "Оценка стратегии"],
    detail: ["The strategy checks whether its entry criteria are met for the observed regime.", "Стратегия проверяет, выполняются ли условия входа в наблюдаемом режиме рынка."], view: "intelligence" },
  { label: ["Challenge", "Проверка"], title: ["Conditions under review", "Проверка условий"],
    detail: ["A return into the range weakens the breakout hypothesis. The setup still needs confirmation.", "Возврат в диапазон ослабляет гипотезу пробоя. Для входа ещё требуется подтверждение."], view: "intelligence" },
  { label: ["Govern", "Лимиты"], title: ["Risk Mandate", "Мандат риска"],
    detail: ["In this example the proposed exposure exceeds the mandate, so the position fails the risk check.", "В примере объём позиции выше допустимого по мандату, поэтому она не проходит проверку риска."], view: "risk" },
  { label: ["Decide", "Решение"], title: ["WAIT", "WAIT"],
    detail: ["The example ends without an entry. The Positions & Orders view reports observed Paper activity when records are available.", "Пример заканчивается без входа. Раздел позиций и ордеров показывает события Paper, когда есть записи."], view: "positions" },
  { label: ["Measure", "Разбор"], title: ["Paper review", "Разбор Paper"],
    detail: ["Review the Paper ledger and compare recorded activity with the original mandate and market context.", "В журнале Paper можно сопоставить записанные события с исходным мандатом и контекстом рынка."], view: "performance" },
];

export function VetoLandingHelix({ ru, href, purchase, active, salesKnown }: LocaleProps & {
  href: string; purchase: boolean; active: boolean; salesKnown: boolean;
}) {
  const [stage, select] = useState(0);
  const copy = ru ? 1 : 0;
  const step = helix[stage]!;
  const { ref, visible } = useVisiblePanel();
  const flow = [["Market", "Рынок"], ["Strategy", "Стратегия"], ["Risk Firewall", "Risk Firewall"],
    ["Paper journal", "Журнал Paper"]] as const;
  const activeStep = [0, 1, 1, 2, 2, 3][stage] ?? 0;
  return <section id="veto-helix" ref={ref} data-scene-visible={visible} className="vl-section vl-helix">
    <div className="vl-helix-intro">
      <SceneHeading product="HELIX PRIVATE" title={ru ? "Торговая логика под мандатом риска." : "Trading intelligence governed by a risk mandate."}>
        {ru ? "Отдельное членство с Command Center, мандатом риска и журналом Paper." : "A separate membership with its own Command Center, Risk Mandate and Paper ledger."}
      </SceneHeading>
      <div className="vl-helix-access">
        <span><strong>${chartsPriceUsd("HELIX", "monthly")}</strong> / {ru ? "мес." : "month"}</span>
        <a className="vl-primary" href={href}>
          {active ? (ru ? "Открыть Command Center" : "Open Command Center")
            : purchase ? (ru ? "Оформить HELIX" : "Get HELIX Private")
            : (ru ? "Открыть HELIX Private" : "Explore HELIX Private")} <ArrowUpRight size={17} aria-hidden="true"/>
        </a>
      </div>
    </div>
    <div className="vl-helix-console">
      <ol className="vl-helix-flow" aria-label={ru ? "Путь решения HELIX" : "HELIX decision path"}>
        {flow.map((label, index) => <li key={label[0]} data-reached={index <= activeStep}
          aria-current={index === activeStep ? "step" : undefined}>
          <span aria-hidden="true"/>{label[copy]}
        </li>)}
      </ol>
      <div className="vl-console-main">
        <p className="vl-kicker">{ru ? "COMMAND CENTER / УЧЕБНЫЙ СЦЕНАРИЙ" : "COMMAND CENTER / ILLUSTRATIVE SCENARIO"}</p>
        <div className="vl-controls" role="group" aria-label={ru ? "Этапы HELIX" : "HELIX stages"}>
          {helix.map((item, i) => <button key={item.view+item.label[0]} type="button" aria-pressed={stage === i}
            aria-controls="vl-helix-stage" onClick={() => select(i)}>{item.label[copy]}</button>)}
        </div>
        <div id="vl-helix-stage" key={stage} className="vl-reading vl-helix-reading">
          <h3>{step.title[copy]}</h3><p>{step.detail[copy]}</p>
          <TextLink ru={ru} href={"/helix-private?view="+step.view}>{ru ? "Посмотреть в HELIX" : "View in HELIX"}</TextLink>
        </div>
      </div>
    </div>
    {!active && !purchase && salesKnown && <p className="vl-note">{ru ? "Превью открыто. Покупка членства пока недоступна." : "The workspace preview is open. Membership purchase is currently unavailable."}</p>}
    <details className="vl-helix-capture">
      <summary>{ru ? "Посмотреть интерфейс Command Center" : "See the Command Center interface"}</summary>
      <figure>
        <img loading="lazy" decoding="async" src="/assets/veto-helix-command-preview.webp" width={1236} height={310}
          alt={ru ? "Интерфейс HELIX Command Center в режиме Paper с меню разделов" : "HELIX Command Center in Paper mode, with workspace navigation"}/>
        <figcaption>{ru ? "Публичный интерфейс Paper · снимок от 21 ноября 2026 г." : "Public Paper workspace · captured 21 November 2026"}</figcaption>
      </figure>
    </details>
  </section>;
}

const historical: { label: Copy; value: Copy; time?: string; detail: Copy }[] = [
  { label: ["Context", "Контекст"], value: ["81,303 USD", "81 303 USD"], time: "12:00",
    detail: ["BTC was above the 80,981 support level at the 12:00 UTC close. The downside hypothesis required two consecutive closes below support.", "В 12:00 UTC BTC закрылся выше 80 981. Для подтверждения пробоя нужны два последовательных закрытия ниже поддержки."] },
  { label: ["First close", "Первое закрытие"], value: ["80,535 USD", "80 535 USD"], time: "16:00",
    detail: ["The 16:00 UTC close broke below support. One close satisfied the first part of the rule. The range hypothesis remained open.", "В 16:00 UTC свеча закрылась ниже поддержки. Первое условие выполнено, но гипотеза сохранения диапазона ещё в силе."] },
  { label: ["Challenge", "Проверка"], value: ["81,579 USD", "81 579 USD"], time: "20:00",
    detail: ["At 20:00 UTC the next candle closed above support. The alternative explanation is a failed breakdown and a return to the range.", "В 20:00 UTC следующая свеча закрылась выше поддержки. Альтернативное объяснение — ложный пробой и возврат в диапазон."] },
  { label: ["Review", "Разбор"], value: ["WAIT / NO TRADE", "WAIT / NO TRADE"],
    detail: ["The two-close rule failed. The historical review retains the support level, the observed sequence and the reason for waiting. No trade was modeled in this case.", "Правило двух закрытий не выполнено. В разборе сохраняются уровень, последовательность свечей и причина ожидания. В этом случае сделка не моделировалась."] },
];

export function VetoLandingDecision({ ru }: LocaleProps) {
  const [stage, select] = useState(0);
  const copy = ru ? 1 : 0;
  const item = historical[stage]!;
  const chart = chartLinkForMarketContext("BTC", "4h", "changes") ?? "/veto-charts";
  return <section id="veto-decision" className="vl-section vl-split">
    <div>
      <SceneHeading product={ru ? "АНАЛИЗ РЕШЕНИЯ" : "INTELLIGENCE IN ACTION"}
        title={ru ? "Одна свеча за уровнем. Почему VETO ждёт?" : "One close beyond the level. Why did VETO wait?"}>
        {ru ? "Пройдите по закрытиям BTC и проверьте, на каком шаге гипотеза потеряла силу." : "Step through the BTC closes to see where the breakout thesis failed."}
      </SceneHeading>
      <TextLink ru={ru} href={chart}>{ru ? "Сравнить последние закрытия BTC 4H" : "Compare recent BTC 4H closes"}</TextLink>
    </div>
    <div className="vl-panel vl-case">
      <div className="vl-panel-bar"><span>BTC · 4H · HYPERLIQUID</span><span>{ru ? "ИСТОРИЯ" : "HISTORICAL"} · 2026-10-28</span></div>
      <div className="vl-controls" role="group" aria-label={ru ? "Этапы исторического разбора" : "Historical replay stages"}>
        {historical.map((phase, i) => <button type="button" key={phase.label[0]} aria-pressed={stage === i}
          aria-controls="vl-historical-detail" onClick={() => select(i)}>{phase.label[copy]}</button>)}
      </div>
      <div className="vl-scene-progress" aria-hidden="true">
        {historical.map((phase, i) => <span key={phase.label[0]} data-reached={i <= stage}/>)}
      </div>
      <div id="vl-historical-detail" key={stage} className="vl-reading">
        {item.time && <time dateTime={`2026-10-28T${item.time}:00Z`}>{item.time} UTC</time>}
        <h3>{item.value[copy]}</h3>
        <p>{item.detail[copy]}</p>
      </div>
      <a className="vl-text-link" href="#veto-risk">{ru ? "Проверить гипотетический риск" : "Test a hypothetical risk budget"} <ArrowRight size={16} aria-hidden="true"/></a>
    </div>
  </section>;
}

const riskFields = [
  { key: "equity", label: ["Virtual capital ($)", "Виртуальный капитал ($)"], value: "10000", min: 0.01, max: 1_000_000_000 },
  { key: "limit", label: ["Risk budget (%)", "Бюджет риска (%)"], value: "1", min: 0.01, max: 100 },
  { key: "entry", label: ["Entry ($)", "Вход ($)"], value: "100", min: 0.01, max: 1_000_000_000 },
  { key: "stop", label: ["Stop ($)", "Стоп ($)"], value: "97", min: 0.01, max: 1_000_000_000 },
  { key: "position", label: ["Position exposure ($)", "Номинал позиции ($)"], value: "4000", min: 0.01, max: 1_000_000_000 },
  { key: "leverage", label: ["Leverage (×)", "Плечо (×)"], value: "2", min: 1, max: 125 },
  { key: "costs", label: ["Round-trip cost (%)", "Издержки входа и выхода (%)"], value: "0.10", min: 0, max: 20 },
] as const;
type RiskField = typeof riskFields[number]["key"];
const initialRisk = Object.fromEntries(riskFields.map(field => [field.key, field.value])) as Record<RiskField, string>;

export function VetoLandingRisk({ ru }: LocaleProps) {
  const [fields, setFields] = useState(initialRisk);
  const [side, setSide] = useState<"LONG" | "SHORT">("LONG");
  const copy = ru ? 1 : 0;
  const money = new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { style: "currency", currency: "USD" });
  const number = (key: RiskField) => fields[key].trim() ? Number(fields[key]) : NaN;
  const position = number("position");
  const limit = number("limit");
  const equity = number("equity");
  const leverage = number("leverage");
  const common = {
    side, entry: number("entry"), stop: number("stop"), accountEquityUsd: equity,
    estimatedRoundTripCostPct: number("costs"),
  };
  const valid = riskFields.every(field => number(field.key) >= field.min && number(field.key) <= field.max);
  const estimate = valid ? tradeRiskPreview({ ...common, positionUsd: position, leverage, maxAccountRiskPct: limit }) : null;
  const budget = estimate ? tradeRiskBudgetPreview({ ...common, riskBudgetPct: limit }) : null;
  const riskViolation = estimate?.warnings.includes("STATED_ACCOUNT_RISK_LIMIT_EXCEEDED");
  const marginViolation = estimate?.warnings.includes("ESTIMATED_MARGIN_EXCEEDS_STATED_EQUITY");
  const status = !estimate ? "incomplete" : riskViolation || marginViolation ? "rejected" : "within";
  const results = [
    { label: ru ? "Расчётный убыток" : "Modeled loss", value: estimate?.estimatedTotalLossUsd },
    { label: ru ? "Бюджет риска" : "Risk budget", value: budget?.requestedRiskBudgetUsd },
    { label: ru ? "Номинал позиции" : "Position exposure", value: estimate?.inputs.positionUsd },
    { label: ru ? "Потолок по риску" : "Risk-based exposure ceiling", value: budget?.hypotheticalNotionalCeilingUsd },
    { label: ru ? "Начальная маржа" : "Initial margin", value: estimate?.estimatedInitialMarginUsd },
  ];
  return <section id="veto-risk" className="vl-section vl-risk">
    <SceneHeading product={ru ? "RISK FIREWALL / УЧЕБНЫЙ РАСЧЁТ" : "RISK FIREWALL / EDUCATIONAL CALCULATOR"}
      title={ru ? "Сначала посчитайте убыток." : "Know what the stop could cost."}>
      {ru ? "Измените позицию или стоп и сравните расчётный убыток с бюджетом риска." : "Move the stop or resize the position. See whether it fits the stated risk budget."}
    </SceneHeading>
    <div className="vl-panel vl-risk-layout">
      <div className="vl-risk-fields">
        <label>{ru ? "Направление" : "Side"}
          <select value={side} onChange={event => {
            const next = event.target.value === "SHORT" ? "SHORT" : "LONG";
            setSide(next);
          }}><option value="LONG">Long</option><option value="SHORT">Short</option></select>
        </label>
        {riskFields.map(field => <label key={field.key}>{field.label[copy]}
          <input type="number" min={field.min} max={field.max} step="any" inputMode="decimal" value={fields[field.key]}
            onChange={event => setFields(values => ({ ...values, [field.key]: event.target.value }))}/>
        </label>)}
      </div>
      <div className="vl-risk-results">
        <p role="status" className="vl-risk-status" data-risk-state={status}>
          <ShieldCheck size={19} aria-hidden="true"/>
          {status === "incomplete" ? (ru ? "Нужны корректные параметры" : "Valid inputs required")
            : status === "rejected" ? (ru ? "Лимит превышен" : "Outside the stated limits")
            : (ru ? "В рамках указанных лимитов" : "Within the stated limits")}
        </p>
        {(!estimate || riskViolation || marginViolation) && <ul className="vl-risk-explanation">
          {!estimate && <li>{ru ? "Проверьте параметры. Стоп для Long должен быть ниже входа, для Short — выше." : "Check the inputs. A long stop must be below entry and a short stop above it."}</li>}
          {riskViolation && <li>{ru ? "Расчётный убыток превышает бюджет риска." : "Modeled loss exceeds the budget."}</li>}
          {marginViolation && <li>{ru ? "Моделируемая начальная маржа выше капитала." : "Estimated initial margin exceeds virtual capital."}</li>}
        </ul>}
        <dl className="vl-facts">
          {results.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value == null ? "—" : money.format(item.value)}</dd></div>)}
          <div><dt>{ru ? "Расстояние до стопа" : "Stop distance"}</dt><dd>{estimate ? `${estimate.stopDistancePct}%` : "—"}</dd></div>
        </dl>
      </div>
    </div>
    <p className="vl-note">{ru
      ? "Расчётный убыток равен номиналу × (расстояние до стопа в процентах + издержки). Модель предполагает исполнение по стоп-цене и исключает гэпы, funding и ликвидацию. Торговый допуск проверяется отдельно."
      : "Modeled loss = exposure × (stop distance % + round-trip cost %). The estimate assumes a fill at the stop price and excludes gaps, funding and liquidation. Trade admission is checked separately."}</p>
    <TextLink ru={ru} href="/risk-check">{ru ? "Открыть Risk Lab" : "Open Risk Lab"}</TextLink>
  </section>;
}

const strategies = HELIX_BOT_CATALOG.filter(item => item.category === "STANDARD_PAPER");
const strategyDetails: Record<string, { context: Copy; wait: Copy }> = {
  VELOCITY: { context: ["Trend momentum", "Импульс по тренду"],
    wait: ["Momentum lacks confirmation.", "Импульс не получил подтверждения."] },
  RANGE_BREAK: { context: ["Breakout confirmation", "Подтверждение пробоя"],
    wait: ["The break fails its confirmation rule.", "Пробой не прошёл проверку подтверждения."] },
  MEAN_RETURN: { context: ["Range reversion", "Возврат внутри диапазона"],
    wait: ["The range condition has broken.", "Условие диапазона больше не выполняется."] },
  GUARDED_FUSION: { context: ["Order-book evidence", "Подтверждение по книге заявок"],
    wait: ["Required order-book evidence is missing.", "Нет необходимых данных книги заявок."] },
};

type PaperObservation = {
  symbol: string; close: number; decision: "PAPER_LONG" | "WAIT" | "VETO";
  state: "CURRENT" | "STALE"; spread: number;
};

function publicPaperObservation(input: unknown): PaperObservation | null {
  if (!input || typeof input !== "object" || !("authorizesTrade" in input) || input.authorizesTrade !== false ||
    !("markets" in input) || !Array.isArray(input.markets)) return null;
  const observations: PaperObservation[] = [];
  for (const raw of input.markets) {
    if (!raw || typeof raw !== "object" || !["BTC", "ETH", "SOL"].includes(raw.symbol) ||
      (raw.state !== "CURRENT" && raw.state !== "STALE") || !Array.isArray(raw.rows)) continue;
    const row = raw.rows[0];
    if (!row || row.symbol !== raw.symbol || !Number.isSafeInteger(row.close_ms) || row.close_ms <= 0 ||
      row.close_ms >= Date.now() || !Number.isFinite(row.spread_bps) || row.spread_bps < 0 ||
      (row.decision !== "PAPER_LONG" && row.decision !== "WAIT" && row.decision !== "VETO")) continue;
    observations.push({ symbol: raw.symbol, close: row.close_ms, decision: row.decision,
      state: raw.state, spread: row.spread_bps });
  }
  return observations.sort((a, b) => b.close - a.close)[0] ?? null;
}

export function VetoLandingPaper({ ru }: LocaleProps) {
  const { ref, visible } = useVisiblePanel();
  const [observation, setObservation] = useState<PaperObservation | null | undefined>(undefined);
  const [index, select] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    let active = true;
    void fetch("/api/charts-paper-research", { signal: controller.signal })
      .then(async response => response.ok ? await response.json() as unknown : null)
      .then(data => { if (active) setObservation(publicPaperObservation(data)); })
      .catch(() => { if (active) setObservation(null); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [visible]);
  const item = strategies[index]!;
  const info = strategyDetails[item.id];
  const copy = ru ? 1 : 0;
  return <section id="veto-paper-helix" className="vl-section vl-split" ref={ref}>
    <SceneHeading product="VETO BOTS / STRATEGY LAB"
      title={ru ? "Проверьте стратегию на Paper." : "Put the strategy through Paper."}>
      {ru ? "Сравните логику стратегий, запустите симуляцию и вернитесь к решениям в журнале." : "Compare strategy logic, run a simulation and review the record in your journal."}
    </SceneHeading>
    <div className="vl-panel vl-strategy">
      <div className="vl-controls" role="group" aria-label={ru ? "Стратегии VETO Bots" : "VETO Bots strategies"}>
        {strategies.map((strategy, i) => <button type="button" key={strategy.id} aria-pressed={index === i}
          aria-controls="vl-strategy-detail" onClick={() => select(i)}>{strategy.label}</button>)}
      </div>
      <div id="vl-strategy-detail" key={item.id} className="vl-reading">
        <h3>{item.label}</h3>
        <dl className="vl-facts">
          <div><dt>{ru ? "Логика" : "Method"}</dt><dd>{info?.context[copy] ?? item.subtitle}</dd></div>
          {info && <div><dt>{ru ? "Пример условия WAIT" : "Example WAIT condition"}</dt><dd>{info.wait[copy]}</dd></div>}
          <div><dt>{ru ? "Режим" : "Mode"}</dt><dd>{ru ? "Paper · виртуальный капитал" : "Paper · virtual capital"}</dd></div>
        </dl>
        <a className="vl-outline" href={accountHref("bots", null, "paper", item.protocol)}>
          {ru ? "Настроить Paper-бота" : "Set up Paper bot"}
        </a>
      </div>
      <details className="vl-paper-sample">
        <summary>{ru ? "Публичное наблюдение Paper Research" : "Public Paper Research observation"}</summary>
        <p>{ru ? "Отдельная исследовательская модель. Данные наблюдения за 5-минутным рынком Hyperliquid." : "Independent research model. Observation from a 5-minute Hyperliquid market."}</p>
        {observation ? <dl className="vl-facts">
          <div><dt>{ru ? "Свеча" : "Candle"}</dt><dd>{observation.symbol} · <time dateTime={new Date(observation.close + 1).toISOString()}>{utcTime(observation.close + 1)}</time></dd></div>
          <div><dt>{ru ? "Решение модели" : "Model decision"}</dt><dd>{observation.decision}</dd></div>
          <div><dt>{ru ? "Наблюдаемый спред" : "Observed spread"}</dt><dd>{observation.spread} bps</dd></div>
          <div><dt>{ru ? "Актуальность" : "Freshness"}</dt><dd>{observation.state === "CURRENT" && Date.now() - observation.close < 600_000
            ? (ru ? "Недавнее наблюдение" : "Recent observation") : (ru ? "Данные устарели" : "Stale observation")}</dd></div>
        </dl> : <p role="status">{observation === undefined
          ? (ru ? "Загружаем наблюдение…" : "Loading observation…")
          : (ru ? "Публичное наблюдение сейчас недоступно." : "A public observation is currently unavailable.")}</p>}
      </details>
      <TextLink ru={ru} href="/charts-bots">{ru ? "Открыть VETO Bots" : "Open VETO Bots"}</TextLink>
    </div>
  </section>;
}

type Headline = { title: string; source: string; url: string; publishedAt: number; assets: string[]; language?: string };

function readEyeHeadlines(value: unknown, now: number): Headline[] {
  if (!value || typeof value !== "object" || !("news" in value) || !Array.isArray(value.news)) return [];
  return value.news.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Partial<Headline>;
    if (typeof row.title !== "string" || typeof row.source !== "string" ||
      typeof row.url !== "string" || typeof row.publishedAt !== "number" ||
      !Number.isFinite(row.publishedAt) || row.publishedAt <= 0 || row.publishedAt > now ||
      !Array.isArray(row.assets) || !row.assets.every(asset => typeof asset === "string")) return [];
    try {
      const url = new URL(row.url);
      if (url.protocol !== "https:" || url.username || url.password) return [];
    } catch {
      return [];
    }
    return [row as Headline];
  }).sort((a, b) => b.publishedAt - a.publishedAt);
}

function utcTime(time: number) {
  return new Date(time).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export function VetoLandingEye({ ru }: LocaleProps) {
  const { ref, visible } = useVisiblePanel();
  const [symbol, select] = useState("BTC");
  const [observations, setObservations] = useState<{ report: EyeMarketReport | null; news: Headline[] } | null>(null);
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let active = true;
    const get = async (url: string): Promise<unknown> => {
      try {
        const response = await fetch(url, { signal: controller.signal });
        return response.ok ? await response.json() : null;
      } catch { return null; }
    };
    void Promise.all([get("/api/eye-lite-market"), get("/api/eye-lite-context")]).then(([market, context]) => {
      if (!active) return;
      const now = Date.now();
      setObservations({ report: parseVerifiedEyeMarketReport(market, now), news: readEyeHeadlines(context, now) });
    }).finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [visible]);

  const report = observations?.report;
  const market = report?.markets.find(item => item.symbol === symbol);
  const state = market && report ? eyeMarketObservationState(report, "ready", Date.now()) : observations ? "offline" : "loading";
  const headlines = (observations?.news ?? []).filter(item => item.assets.includes(symbol));
  const preferredLanguage = ru ? "Russian" : "English";
  const headline = headlines.find(item => item.language === preferredLanguage) ?? headlines[0];
  return <section id="veto-eye" className="vl-section vl-split vl-eye" ref={ref}>
    <div>
      <SceneHeading product="EYE LITE" title={ru ? "Рынок в контексте." : "See the market in context."}>
        {ru ? "Сопоставляйте наблюдения Hyperliquid с новостями и временем публикации." : "Read Hyperliquid observations alongside source-linked headlines and publication times."}
      </SceneHeading>
      <TextLink ru={ru} href="/eye-lite">{ru ? "Открыть Eye Lite" : "Open Eye Lite"}</TextLink>
      <div className="vl-eye-art"><VetoProductArt kind="eye"/></div>
    </div>
    <div className="vl-panel vl-eye-panel">
      <div className="vl-panel-bar"><span>HYPERLIQUID · MARK</span><span role="status">{eyeMarketObservationLabel(state, ru)}</span></div>
      <div className="vl-controls" role="group" aria-label={ru ? "Актив Eye Lite" : "Eye Lite asset"}>
        {["BTC", "ETH", "SOL"].map(item => <button type="button" key={item} aria-pressed={item === symbol}
          aria-controls="vl-eye-data" onClick={() => select(item)}>{item}</button>)}
      </div>
      <div id="vl-eye-data" className="vl-reading" key={symbol}>
        <h3>{market ? `${symbol} · $${formatVetoPrice(market.markPx)}` : symbol}</h3>
        {market && <dl className="vl-facts">
          <div><dt>{ru ? "Изменение за 24 ч" : "24h change"}</dt><dd>{market.change24hPct.toFixed(2)}%</dd></div>
          <div><dt>{ru ? "Волатильность за 24 ч" : "24h realized volatility"}</dt>
            <dd>{market.realizedVol24hPct == null ? "—" : `${market.realizedVol24hPct.toFixed(2)}%`}
              {market.volObservedAt && <time dateTime={new Date(market.volObservedAt).toISOString()}>{utcTime(market.volObservedAt)}</time>}
            </dd></div>
          <div><dt>{ru ? "Время наблюдения" : "Observed at"}</dt><dd><time dateTime={new Date(market.priceObservedAt).toISOString()}>{utcTime(market.priceObservedAt)}</time></dd></div>
        </dl>}
        {headline ? <article className="vl-headline">
          <p>{headline.source} · <time dateTime={new Date(headline.publishedAt).toISOString()}>{utcTime(headline.publishedAt)}</time></p>
          <a className="vl-text-link" href={headline.url} rel="noreferrer">{headline.title} <ArrowUpRight size={15} aria-hidden="true"/></a>
        </article> : observations && <p>{ru ? "Для этого актива сейчас нет материалов с подтверждённым источником." : "No source-linked headlines for this asset in the current briefing."}</p>}
      </div>
    </div>
  </section>;
}
