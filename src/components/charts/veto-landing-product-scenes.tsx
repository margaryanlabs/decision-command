import { accountHref } from "@/domain/veto-charts-account-route";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Activity, ArrowRight, ArrowUpRight, ChevronRight, FileText, Pause, Play, Radio, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { LANDING_BTC_WAIT_CASE } from "@/domain/veto-landing-btc-archive";
import { HELIX_BOT_CATALOG } from "@/domain/veto-helix-catalog";
import { chartsPriceUsd } from "@/domain/veto-charts-commerce";
import { tradeRiskBudgetPreview, tradeRiskPreview } from "@/domain/veto-trade-risk-preview";
import {
  eyeMarketObservationLabel, eyeMarketObservationState, parseVerifiedEyeMarketReport,
  type EyeMarketReport,
} from "@/domain/eye-lite-market";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { useI18n } from "@/lib/i18n";
import { VetoHelixOriginalMark } from "./veto-helix-original-mark";
import { VetoKineticIntelligence } from "./veto-kinetic-intelligence";

type LocaleProps = { ru: boolean };
type Copy = readonly [en: string, ru: string];

function TextLink({ href, children }: LocaleProps & { href: string; children: ReactNode }) {
  const { locale } = useI18n();
  return <a className="vl-text-link" href={localizedPublicHref(href, locale)}>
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

function useVisiblePanel(rootMargin = "-30px 0px -30px 0px") {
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
    }, { rootMargin });
    observer.observe(target);
    return () => observer.disconnect();
  }, [rootMargin, visible]);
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
      <VetoKineticIntelligence kind="workflow" ru={ru} active={index}/>
    </div>
  </section>;
}

const helix = [
  { label: ["Market", "Рынок"], title: ["Read the closed candles", "Читаем закрытые свечи"],
    detail: ["Price is back inside the range. The breakout still needs confirmation.", "Цена вернулась в диапазон. Пробою всё ещё нужно подтверждение."],
    view: "intelligence", icon: Activity, state: ["Range detected", "Обнаружен диапазон"] },
  { label: ["Strategy", "Стратегия"], title: ["Test the entry rule", "Проверяем условие входа"],
    detail: ["One close beyond the level is insufficient. The next candle must confirm it.", "Одного закрытия за уровнем мало. Следующая свеча должна его подтвердить."],
    view: "intelligence", icon: SlidersHorizontal, state: ["Confirmation missing", "Нет подтверждения"] },
  { label: ["Risk Firewall", "Risk Firewall"], title: ["Check the risk mandate", "Проверяем мандат риска"],
    detail: ["The proposed exposure also exceeds this example’s mandate. The risk check rejects it.", "Объём позиции превышает лимит учебного мандата. Проверка риска отклоняет заявку."],
    view: "risk", icon: ShieldCheck, state: ["Exposure blocked", "Лимит превышен"] },
  { label: ["Paper journal", "Журнал Paper"], title: ["Record the WAIT decision", "Сохраняем решение WAIT"],
    detail: ["The journal records why the scenario ended without a modeled order.", "Журнал сохраняет причину, по которой сценарий завершился без модельной заявки."],
    view: "performance", icon: FileText, state: ["WAIT · Zero modeled orders", "WAIT · 0 модельных заявок"] },
] as const;

export function VetoLandingHelix({ ru, href, purchase, active, salesKnown }: LocaleProps & {
  href: string; purchase: boolean; active: boolean; salesKnown: boolean;
}) {
  const [stage, select] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const copy = ru ? 1 : 0;
  const step = helix[stage]!;
  const { ref, visible } = useVisiblePanel("-60px 0px -80px 0px");
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(motion.matches);
    const updateVisibility = () => setPageVisible(document.visibilityState === "visible");
    updateMotion();
    updateVisibility();
    motion.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      motion.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);
  useEffect(() => {
    if (!visible || !pageVisible || reducedMotion || !playing || stage === helix.length - 1) return;
    const timer = setTimeout(() => select(value => value + 1), 1450);
    return () => clearTimeout(timer);
  }, [visible, pageVisible, reducedMotion, playing, stage]);
  const running = playing && stage < helix.length - 1;
  return <section id="veto-helix" ref={ref} data-scene-visible={visible} className="vl-section vl-helix">
    <div className="vl-helix-lead">
      <div className="vl-helix-intro">
        <SceneHeading product="HELIX PRIVATE" title={ru ? "Интеллект. Стратегия. Контроль." : "Intelligence. Strategy. Control."}>
          {ru ? "Отдельная интеллектуальная торговая система: Command Center, биржевые подключения и Risk Mandate. Ниже — проверяемый Paper-сценарий."
            : "A dedicated intelligent trading system with its own Command Center, exchange connections and Risk Mandate. Explore a documented Paper scenario below."}
        </SceneHeading>
        <div className="vl-helix-access">
          <span><strong>${chartsPriceUsd("HELIX", "monthly")}</strong> / {ru ? "мес." : "month"}</span>
          <a className="vl-primary" href={href}>
            {active ? (ru ? "Открыть HELIX" : "Open HELIX")
              : purchase ? (ru ? "Оформить HELIX" : "Get HELIX Private")
              : (ru ? "Изучить HELIX" : "Explore HELIX Private")}
            <ArrowUpRight size={17} aria-hidden="true"/>
          </a>
        </div>
      </div>
      <div className="vl-helix-mark-stage" aria-label={ru ? "Оригинальный знак HELIX — двойная спираль" : "Original HELIX double-strand emblem"}>
        <div className="vl-helix-mark-aura" aria-hidden="true"/>
        <VetoHelixOriginalMark/>
        <div className="vl-helix-mark-signature" aria-hidden="true"><strong>HELIX</strong><span>PRIVATE · HΞ/001</span></div>
      </div>
    </div>
    <section className="vl-helix-console" data-helix-stage={stage}
      aria-label={ru ? "Интерактивный сценарий решений HELIX" : "Interactive HELIX decision walkthrough"}>
      <ol className="vl-helix-flow" aria-label={ru ? "Путь решения HELIX" : "HELIX decision path"}>
        {helix.map(({ label, icon: Icon }, index) => <li key={label[0]} data-reached={index <= stage}>
          <button type="button" aria-current={index === stage ? "step" : undefined}
            aria-controls="vl-helix-stage" onClick={() => { select(index); setPlaying(false); }}>
            <Icon size={20} aria-hidden="true"/><span>{label[copy]}</span>
          </button>
        </li>)}
      </ol>
      <div className="vl-console-main">
        <div className="vl-panel-bar">
          <span>{ru ? "ИСТОРИЧЕСКИЙ PAPER-СЦЕНАРИЙ" : "HISTORICAL PAPER WALKTHROUGH"}</span>
          <button type="button" className="vl-outline" disabled={reducedMotion}
            onClick={() => {
              if (stage === helix.length - 1) { select(0); setPlaying(true); }
              else setPlaying(!playing);
            }}>
            {running&&!reducedMotion ? <Pause size={15} aria-hidden="true"/> : <Play size={15} aria-hidden="true"/>}
            {running&&!reducedMotion ? (ru ? "Пауза" : "Pause") : stage === helix.length - 1
              ? (ru ? "Повторить" : "Replay") : (ru ? "Продолжить" : "Resume")}
          </button>
        </div>
        <div className="vl-helix-stage-meter" role="progressbar"
          aria-label={ru ? "Этап демонстрации HELIX" : "HELIX walkthrough progress"}
          aria-valuemin={1} aria-valuemax={helix.length} aria-valuenow={stage + 1}>
          <span style={{ width: ((stage + 1) * 100 / helix.length) + "%" }}/>
        </div>
        <div id="vl-helix-stage" key={stage} className="vl-reading vl-helix-reading" aria-live="polite">
          <span className="vl-scene-signal"><span aria-hidden="true"/>{step.state[copy]}</span>
          <h3>{step.title[copy]}</h3><p>{step.detail[copy]}</p>
          <div className="vl-helix-stage-actions">
            <TextLink ru={ru} href={"/helix-private?view="+step.view}>{ru ? "Открыть HELIX" : "Explore HELIX"}</TextLink>
            <TextLink ru={ru} href="/account?view=exchange">{ru ? "Подключение биржи" : "Exchange Hub"}</TextLink>
          </div>
        </div>
      </div>
    </section>
    {!active && !purchase && salesKnown && <p className="vl-note">
      {ru ? "HELIX доступен для ознакомления. Покупка сейчас не активирована."
        : "HELIX preview is available. Paid enrollment is not yet active."}
    </p>}
  </section>;
}

const historical = [
  { label: ["Context", "Контекст"], state: ["Above support", "Выше поддержки"],
    detail: ["The first close is above the AutoCharts support level. The downside thesis requires two closes below it.", "Первое закрытие выше уровня поддержки AutoCharts. Для подтверждения пробоя нужны два закрытия ниже уровня."] },
  { label: ["First close below", "Первое закрытие ниже"], state: ["1 of 2 closes", "1 из 2 закрытий"],
    detail: ["The next candle closes below support. The rule still requires one more close below the same level.", "Следующая свеча закрылась ниже поддержки. Для выполнения правила нужно ещё одно закрытие ниже того же уровня."] },
  { label: ["Challenge", "Проверка"], state: ["Back above support", "Возврат выше поддержки"],
    detail: ["The next candle closes back above the level. The breakout condition resets.", "Следующая свеча закрылась снова выше уровня. Условие пробоя сбрасывается."] },
] as const;

export function VetoLandingDecision({ ru }: LocaleProps) {
  const [stage, select] = useState(0);
  const { ref, visible } = useVisiblePanel();
  const copy = ru ? 1 : 0;
  const review = stage === historical.length;
  const episode = LANDING_BTC_WAIT_CASE;
  if (!episode) return null;
  return <section id="veto-decision" className="vl-section vl-split" ref={ref} data-scene-visible={visible}>
    <div>
      <SceneHeading product={ru ? "РАЗБОР РЕШЕНИЯ" : "DECISION IN ACTION"}
        title={ru ? "Свеча пробила уровень. Почему VETO ждёт?" : "A candle broke support. Why did VETO wait?"}>
        {ru ? "Проследите три реальных закрытия BTC и проверьте правило входа." : "Follow three actual BTC closes and test the entry rule."}
      </SceneHeading>
      <TextLink ru={ru} href="#capabilities">{ru ? "К графику повтора" : "See the chart replay"}</TextLink>
    </div>
    <div className="vl-panel vl-case" data-wait-step={stage}>
      <div className="vl-panel-bar">
        <span>BTC · 4H · HYPERLIQUID</span>
        <span>{ru ? "Поддержка" : "Support"} · {formatVetoPrice(episode.support.price)}</span>
      </div>
      <VetoKineticIntelligence kind="decision" ru={ru} active={Math.min(stage, 2)}
        candles={episode.closes} support={episode.support.price}/>
      <ol className="vl-close-sequence" aria-label={ru ? "Три закрытия BTC" : "Three BTC closes"}>
        {historical.map((phase, index) => <li key={phase.label[0]} data-reached={index <= stage}>
          <button type="button" aria-pressed={index === stage} aria-controls="vl-historical-detail"
            onClick={() => select(index)}>
            <span>{new Date(episode.closes[index]!.closeTime + 1).toISOString().slice(11,16)} UTC</span>
            <strong>{formatVetoPrice(episode.closes[index]!.close)}</strong>
            <small>{phase.state[copy]}</small>
          </button>
        </li>)}
      </ol>
      <div id="vl-historical-detail" key={stage} className="vl-reading">
        <h3>{review ? "WAIT / NO TRADE" : historical[stage]!.label[copy]}</h3>
        <p>{review ? (ru ? "Правило двух закрытий не выполнено. В этом эпизоде сделка не моделировалась."
          : "The two-close rule failed. No trade was modeled in this case.") : historical[stage]!.detail[copy]}</p>
      </div>
      <div className="vl-case-actions">
        <button type="button" className="vl-outline" aria-pressed={review} onClick={() => select(historical.length)}>
          {ru ? "Почему WAIT?" : "Why WAIT?"}
        </button>
        <a className="vl-text-link" href="#veto-risk">{ru ? "Испытать лимит риска" : "Test a risk limit"} <ArrowRight size={16} aria-hidden="true"/></a>
      </div>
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
  const { ref, visible } = useVisiblePanel();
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
  const loss = estimate?.estimatedTotalLossUsd;
  const budgetUsd = budget?.requestedRiskBudgetUsd;
  const fill = loss != null && budgetUsd ? Math.min(1, loss / (2 * budgetUsd)) : 0;
  const stopDistancePct = estimate && common.entry > 0
    ? Math.abs((common.entry - common.stop) / common.entry) * 100 : null;
  const roundTripCostPct = estimate ? number("costs") : null;
  const sliderPosition = Number.isFinite(position) ? position : 0;
  const setPosition = (value: string) => setFields(values => ({ ...values, position: value }));
  return <section id="veto-risk" className="vl-section vl-risk" ref={ref} data-scene-visible={visible}>
    <SceneHeading product={ru ? "RISK FIREWALL / УЧЕБНЫЙ РАСЧЁТ" : "RISK FIREWALL / EDUCATIONAL CALCULATOR"}
      title={ru ? "Сначала посчитайте убыток." : "Know what the stop could cost."}>
      {ru ? "Измените позицию или стоп и сравните расчётный убыток с бюджетом риска." : "Move the stop or resize the position. See whether it fits the stated risk budget."}
    </SceneHeading>
    <div className="vl-panel vl-risk-layout">
      <div className="vl-risk-controls">
        <label className="vl-size-control">
          <span>{ru ? "Номинал позиции" : "Position exposure"} <strong>{money.format(sliderPosition)}</strong></span>
          <input aria-label={ru ? "Изменить номинал позиции" : "Resize position"}
            type="range" min="1" max={Math.max(10_000, sliderPosition)} step="1"
            value={Math.max(1, sliderPosition)} onChange={event => setPosition(event.target.value)}/>
        </label>
        <dl className="vl-risk-assumption-rail" aria-label={ru ? "Параметры модели" : "Model assumptions"}>
          <div><dt>{ru ? "Стоп-дистанция" : "Stop distance"}</dt>
            <dd>{stopDistancePct == null ? "—" : stopDistancePct.toFixed(2) + "%"}</dd></div>
          <div><dt>{ru ? "Издержки, круг" : "Round-trip costs"}</dt>
            <dd>{roundTripCostPct == null ? "—" : roundTripCostPct.toFixed(2) + "%"}</dd></div>
        </dl>
        <details className="vl-risk-settings">
          <summary>{ru ? "Параметры расчёта" : "Calculation settings"}</summary>
          <div className="vl-risk-fields">
            <label>{ru ? "Направление" : "Side"}
              <select value={side} onChange={event => setSide(event.target.value === "SHORT" ? "SHORT" : "LONG")}>
                <option value="LONG">Long</option><option value="SHORT">Short</option>
              </select>
            </label>
            {riskFields.map(field => <label key={field.key}>{field.label[copy]}
              <input type="number" min={field.min} max={field.max} step="any" inputMode="decimal" value={fields[field.key]}
                onChange={event => setFields(values => ({ ...values, [field.key]: event.target.value }))}/>
            </label>)}
          </div>
        </details>
      </div>
      <div className="vl-risk-results">
        <VetoKineticIntelligence kind="risk" ru={ru} state={status}
          riskRatio={loss != null && budgetUsd ? loss / budgetUsd : 0}/>
        <div className="vl-risk-meter" data-risk-state={status}>
          <div className="vl-risk-figures">
            <div><span>{ru ? "Расчётный убыток" : "Modeled loss"}</span><strong>{loss == null ? "—" : money.format(loss)}</strong></div>
            <div><span>{ru ? "Бюджет риска" : "Risk budget"}</span><strong>{budgetUsd == null ? "—" : money.format(budgetUsd)}</strong></div>
          </div>
          <div className="vl-risk-track" aria-hidden="true" style={{ "--vl-risk-fill": fill } as CSSProperties}>
            <span/><i/>
          </div>
        </div>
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
  return <section id="veto-paper-helix" className="vl-section vl-split" ref={ref} data-scene-visible={visible}>
    <SceneHeading product="VETO BOTS / STRATEGY LAB"
      title={ru ? "Проверьте стратегию на Paper." : "Put the strategy through Paper."}>
      {ru ? "Сравните логику стратегий, запустите симуляцию и вернитесь к решениям в журнале." : "Compare strategy logic, run a simulation and review the record in your journal."}
    </SceneHeading>
    <div className="vl-panel vl-strategy">
      <div className="vl-controls" role="group" aria-label={ru ? "Стратегии VETO Bots" : "VETO Bots strategies"}>
        {strategies.map((strategy, i) => <button type="button" key={strategy.id} aria-pressed={index === i}
          aria-controls="vl-strategy-detail" onClick={() => select(i)}>{strategy.label}</button>)}
      </div>
      <VetoKineticIntelligence kind="strategy" ru={ru} active={index}/>
      <div id="vl-strategy-detail" key={item.id} className="vl-reading">
        <div className="vl-paper-path" aria-label={ru ? "Пример решения стратегии" : "Example strategy decision"}>
          <div><Activity size={19} aria-hidden="true"/><small>{ru ? "Стратегия" : "Strategy"}</small>
            <strong>{item.label}</strong><p>{info?.context[copy] ?? item.subtitle}</p></div>
          <div><ShieldCheck size={19} aria-hidden="true"/><small>{ru ? "Условие ожидания" : "Example WAIT rule"}</small>
            <strong>WAIT</strong><p>{info?.wait[copy]}</p></div>
        </div>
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
  return <section id="veto-eye" className="vl-section vl-split vl-eye" ref={ref} data-scene-visible={visible}>
    <div>
      <SceneHeading product="EYE LITE" title={ru ? "Рынок в контексте." : "See the market in context."}>
        {ru ? "Сопоставляйте наблюдения Hyperliquid с новостями и временем публикации." : "Read Hyperliquid observations alongside source-linked headlines and publication times."}
      </SceneHeading>
      <TextLink ru={ru} href="/eye-lite">{ru ? "Открыть Eye Lite" : "Open Eye Lite"}</TextLink>
    </div>
    <div className="vl-panel vl-eye-panel">
      <div className="vl-panel-bar"><span>HYPERLIQUID · MARK</span><span role="status">{eyeMarketObservationLabel(state, ru)}</span></div>
      <div className="vl-controls vl-eye-asset-controls" role="group" aria-label={ru ? "Актив Eye Lite" : "Eye Lite asset"}>
        {[
          { symbol: "BTC", mark: "/assets/marks/btc.svg" },
          { symbol: "ETH", mark: "/assets/marks/eth.svg" },
          { symbol: "SOL", mark: "/assets/marks/sol.svg" },
        ].map(item => <button type="button" key={item.symbol} className="vl-eye-asset-button"
          aria-pressed={item.symbol === symbol} aria-controls="vl-eye-data" onClick={() => select(item.symbol)}>
          <img src={item.mark} width="22" height="22" alt="" aria-hidden="true" decoding="async"/>
          <span>{item.symbol}</span>
        </button>)}
      </div>
      <VetoKineticIntelligence kind="eye" ru={ru} active={["BTC", "ETH", "SOL"].indexOf(symbol)}/>
      <div id="vl-eye-data" className="vl-eye-brief" key={symbol}>
        <div className="vl-eye-signal">
          <span className="vl-scene-signal"><Radio size={16} aria-hidden="true"/>{ru ? "Наблюдение рынка" : "Market observation"}</span>
          <h3>{market ? `$${formatVetoPrice(market.markPx)}` : symbol}</h3>
          {market && <>
            <p className="vl-eye-delta" data-direction={Math.sign(market.change24hPct)}>
              {market.change24hPct > 0 ? "+" : ""}{market.change24hPct.toFixed(2)}% <span>· 24{ru ? " ч" : "h"}</span>
            </p>
            <time dateTime={new Date(market.priceObservedAt).toISOString()}>{utcTime(market.priceObservedAt)}</time>
            {market.realizedVol24hPct != null &&
              <p>{ru ? "Реализованная волатильность, 24 ч" : "24h realized volatility"} · {market.realizedVol24hPct.toFixed(2)}%</p>}
          </>}
        </div>
        <article className="vl-eye-source">
          <span className="vl-scene-signal"><FileText size={16} aria-hidden="true"/>{ru ? "Связанная публикация" : "Related headline"}</span>
          {headline ? <>
            <a className="vl-text-link" href={headline.url} rel="noreferrer">
              {headline.title} <ArrowUpRight size={15} aria-hidden="true"/>
            </a>
            <p>{headline.source} · <time dateTime={new Date(headline.publishedAt).toISOString()}>{utcTime(headline.publishedAt)}</time></p>
          </> : <div className="vl-eye-no-headline" role="status">
            <strong>{observations
              ? (ru ? "Публикация не подтверждена" : "No verified headline")
              : (ru ? "Проверяем источники" : "Checking sources")}</strong>
            <p>{observations
              ? (ru ? "Для выбранного актива нет публикации с подтверждённым источником в текущем обзоре."
                : "No source-linked article for this asset in the current briefing.")
              : (ru ? "Загружаем публикации…" : "Loading headlines…")}</p>
          </div>}
        </article>
      </div>
    </div>
  </section>;
}
