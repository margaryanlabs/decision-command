import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Brain,
  Crosshair,
  DatabaseZap,
  Gauge,
  Network,
  RadioTower,
  Shield,
  Waves,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { lazy, Suspense } from "react";
import { GenesisIII } from "@/components/charts/genesis/iii/Home";
const VetoChartsLanding = lazy(() => import("@/components/charts/veto-charts-v86-landing").then(m=>({default:m.VetoChartsLanding})));
import { PublicDataEvidence, PublicMarketPulse, PublicResearchExperience } from "@/components/public/public-intelligence";
import { PublicProofTeaser } from "@/components/public/public-proof-teaser";
import { PublicForwardResearchTeaser } from "@/components/public/public-forward-research-teaser";
import { VisualDatasetChart } from "@/components/public/visual-dataset-chart";
import { ResearchFlowBeacon } from "@/components/research/research-flow-beacon";
import { VetoFirstVisit } from "@/components/public/veto-first-visit";
import { MarketSourceStatus } from "@/components/system/market-source-status";
import { VetoIntelligenceWire } from "@/components/public/veto-intelligence-wire";
import { UnifiedAssetScope } from "@/components/system/unified-asset-scope";
import "@/components/public/veto-home-hero.css";
import "@/components/public/veto-home-first-fold.css";
import "@/components/public/veto-home-evidence.css";
import "@/components/public/veto-home-editorial.css";

const chartsProductSite=import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true";
export const Route = createFileRoute("/")({
  validateSearch: (search): { case?: 0 | 1 | 2 } => {
    if (!chartsProductSite) return {};
    switch (search["case"]) {
      case 0: case "0": return { case: 0 };
      case 1: case "1": return { case: 1 };
      case 2: case "2": return { case: 2 };
      default: return {};
    }
  },
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: chartsProductSite?"VETO Intelligence — Trading Intelligence & Execution Platform":"VETO — Decision Intelligence, Risk & Execution for Digital Assets" },
      {
        name: "description",
        content:
          "VETO answers whether a digital-asset setup deserves capital now, then carries the decision through risk governance, controlled paper execution, Decision Memory and outcome learning.",
      },
    ],
  }),
  component: VetoHomeByProduct,
});

function VetoHomeByProduct(){
 const { case: initialClose = 0 } = Route.useSearch();
 const {locale} = useI18n();
 if (!chartsProductSite) return <Landing/>;
 if (locale === "en" || locale === "ru") return <GenesisIII key={initialClose} initialClose={initialClose}/>;
 return <Suspense fallback={<div aria-busy="true">VETO</div>}><VetoChartsLanding key={initialClose} genesis initialClose={initialClose}/></Suspense>;
}

function Landing() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [welcomeReplaySignal, setWelcomeReplaySignal] = useState(0);
  const [evidenceDeskOpen, setEvidenceDeskOpen] = useState(false);

  const capabilities = [
    {
      icon: Waves,
      title: "Market Integrity",
      text: ru
        ? "VETO проверяет ликвидность, спред, глубину рынка и расхождения между биржами до направленного решения."
        : "VETO checks liquidity, spreads, market depth and cross-venue anomalies before forming a directional view.",
    },
    {
      icon: Network,
      title: "Regime + Macro",
      text: ru
        ? "Рыночный режим, макроэкономические факторы и события оцениваются отдельно от шума на краткосрочном графике."
        : "Regimes, macro conditions and event windows are evaluated separately from short-term chart noise.",
    },
    {
      icon: Shield,
      title: "Capital Governors",
      text: ru
        ? "Просадка, концентрация, коррелированные позиции и повторная экспозиция могут остановить сделку независимо от сигнала."
        : "Drawdown, concentration and correlated or duplicate exposure can block a trade regardless of signal strength.",
    },
    {
      icon: Crosshair,
      title: "Trade Admission",
      text: ru
        ? "Допуск появляется только после проверки данных, расходов на исполнение и личных риск-лимитов. Иначе система ждёт или блокирует."
        : "Trading admission requires sufficient evidence, costs covered by the expected edge and a passed risk review. Otherwise VETO waits or refuses.",
    },
  ];

  return (
    <div className="veto-public-home min-h-screen bg-background text-foreground">
      <VetoFirstVisit replaySignal={welcomeReplaySignal} />
      <main className="mx-auto max-w-[1600px] px-5 pb-24 sm:px-8">
        <section className="veto-home-hero grid" aria-labelledby="veto-home-heading">
          <div className="veto-home-hero__copy rise">
            <div className="veto-home-hero__eyebrow">MARGARYAN LABS <em>/</em> DECISION INTELLIGENCE</div>
            <h1 id="veto-home-heading" className="veto-home-hero__name">VETO<span className="period">.</span></h1>
            <p className="veto-home-hero__statement">
              {ru ? <>Не каждый сигнал <em>заслуживает капитал.</em></> : <>Not every signal <em>deserves capital.</em></>}
            </p>
            <p className="veto-home-hero__description">
              {ru
                ? "VETO наблюдает реальные рынки, проверяет источники и ограничения риска. Каждое решение объясняет, почему действовать сейчас стоит — или лучше подождать."
                : "VETO observes real markets, checks its sources and risk limits, and explains why a decision deserves action — or why waiting is better."}
            </p>
            <div className="veto-home-hero__actions">
              <Link to="/live">{ru ? "Открыть VETO LIVE" : "Open VETO LIVE"}<ArrowRight className="size-4" /></Link>
              <Link to="/app">{ru ? "Мой VETO" : "My VETO"}<ArrowUpRight className="size-4" /></Link>
            </div>
            <div className="veto-home-hero__note" aria-label={ru ? "Принципы решений" : "Decision principles"}>
              <span><DatabaseZap size={14}/>{ru ? "Источники и свежесть" : "Sources & freshness"}</span>
              <span><Shield size={14}/>{ru ? "Ограничение риска" : "Risk governance"}</span>
              <span><Brain size={14}/>{ru ? "История решений" : "Decision memory"}</span>
            </div>
            <nav className="veto-home-hero__subroutes" aria-label={ru ? "Быстрый доступ к VETO" : "Explore VETO"}>
              <a href="#veto-method" className="veto-home-hero__method-shortcut">
                {ru ? "Как работает VETO" : "How VETO works"}<ArrowRight aria-hidden="true" />
              </a>
              <Link to="/markets">{ru ? "Рынки" : "Markets"}<ArrowUpRight aria-hidden="true" /></Link>
              <Link to="/proof">{ru ? "История решений" : "Decision proof"}<ArrowUpRight aria-hidden="true" /></Link>
              <details className="veto-home-hero__more">
                <summary>{ru ? "Больше возможностей" : "More to explore"}</summary>
                <div className="veto-home-hero__more-panel">
                  <Link to="/research-terminal">{ru ? "Открытые исследования" : "Public research"}<ArrowUpRight aria-hidden="true" /></Link>
                  <Link to="/pricing">{ru ? "VETO PRO — персональные функции" : "VETO PRO — personal features"}<ArrowUpRight aria-hidden="true" /></Link>
                  <Link to="/experience-lab">{ru ? "Попробовать VETO" : "Try VETO Experience Lab"}<ArrowUpRight aria-hidden="true" /></Link>
                  <button type="button" className="veto-home-hero__tour" onClick={() => setWelcomeReplaySignal(n => n + 1)}>
                    {ru ? "Повторить тур по VETO" : "Replay the VETO tour"}<ArrowUpRight aria-hidden="true" />
                  </button>
                </div>
              </details>
            </nav>
          </div>
          <div className="veto-home-hero__aside"><PublicMarketPulse /></div>
        </section>
        <section id="veto-method" className="veto-home-method" aria-labelledby="veto-method-title">
          <div className="veto-home-method__head">
            <div><div className="veto-home-method__eyebrow">THE VETO METHOD / 01—03</div><h2 id="veto-method-title">{ru ? "Меньше догадок. Больше проверяемых решений." : "Less guessing. More accountable decisions."}</h2></div>
            <Link to="/why-veto">{ru ? "Методология" : "Our methodology"}<ArrowUpRight size={17}/></Link>
          </div>
          <div className="veto-home-method__grid">
            <Link to="/markets" className="veto-home-method__card">
              <span>01 / OBSERVE</span><Waves size={24}/><h3>{ru ? "Что происходит" : "What's happening"}</h3>
              <p>{ru ? "Котировки, рыночное состояние, источники и качество наблюдений." : "Market prices, regime, evidence sources and observation quality."}</p>
              <ArrowUpRight className="veto-home-method__arrow" size={18}/>
            </Link>
            <Link to="/live" className="veto-home-method__card">
              <span>02 / DECIDE</span><Shield size={24}/><h3>{ru ? "Чего не делать" : "What not to do"}</h3>
              <p>{ru ? "Почему система допускает, ждёт или блокирует действие." : "Why the system allows, waits or refuses an action."}</p>
              <ArrowUpRight className="veto-home-method__arrow" size={18}/>
            </Link>
            <Link to="/proof" className="veto-home-method__card">
              <span>03 / VERIFY</span><DatabaseZap size={24}/><h3>{ru ? "Что произошло потом" : "What happened next"}</h3>
              <p>{ru ? "Решения, последующие наблюдения и проверяемая история." : "Recorded decisions, subsequent observations and traceable history."}</p>
              <ArrowUpRight className="veto-home-method__arrow" size={18}/>
            </Link>
          </div>
        </section>

        <section className="veto-home-source-desk" id="veto-market-context" aria-labelledby="veto-market-context-heading">
          <div className="veto-home-source-desk__heading">
            <div className="veto-home-source-desk__copy">
              <div className="veto-home-source-desk__eyebrow"><DatabaseZap size={15} aria-hidden="true" /> VETO / SOURCE-AWARE MARKET CONTEXT</div>
              <h2 id="veto-market-context-heading">
                {ru ? "Решения начинаются с проверяемого контекста." : "Every decision begins with observable context."}
              </h2>
              <p>
                {ru
                  ? "Выберите актив и изучите наблюдения. Котировка, состояние источников и допуск к сделке — разные уровни проверки. Нет данных — нет выдуманного сигнала."
                  : "Select an asset and inspect the observations. Market quotes, source health and trading admission are separate checks. Missing evidence never becomes a fabricated signal."}
              </p>
            </div>
            <Link to="/markets" className="veto-home-source-desk__action">
              {ru ? "Открыть радар рынков" : "Open market radar"} <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className="veto-home-source-desk__asset">
            <UnifiedAssetScope compact />
          </div>
          <details className="veto-home-source-desk__disclosure" onToggle={(event) => setEvidenceDeskOpen(event.currentTarget.open)}>
            <summary>
              <span><Shield size={16} aria-hidden="true" />{ru ? "Состояние источников и инфраструктуры" : "Source reliability & infrastructure"}</span>
              <span>{ru ? "Проверить данные" : "Inspect data"} <ArrowRight size={16} aria-hidden="true" /></span>
            </summary>
            {evidenceDeskOpen ? (
              <div className="veto-home-source-desk__details">
                <MarketSourceStatus compact />
                <VetoIntelligenceWire compact />
              </div>
            ) : null}
          </details>
        </section>

        <PublicDataEvidence />
        <PublicProofTeaser />

        <section className="veto-home-firewall border-y border-white/[.06] py-10">
          <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <div className="veto-kicker">CORE CAPABILITY / PRE-TRADE FIREWALL</div>
              <h2 className="mt-3 max-w-3xl text-2xl font-semibold tracking-[-.04em] sm:text-4xl">
                {ru
                  ? "Четыре проверки до каждого решения о сделке."
                  : "Four checks before capital can act."}
              </h2>
            </div>
            <div className="max-w-md text-xs leading-6 text-muted-foreground">
              {ru
                ? "Никакой отдельный сигнал не важнее качества данных, рыночных условий и лимитов капитала. Система может отказать даже сильной гипотезе."
                : "No single signal outranks source quality, market conditions or capital limits. Even a strong hypothesis can be refused."}
            </div>
          </div>
          <div className="veto-home-firewall__grid grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {capabilities.map(({ icon: Icon, title, text }, index) => (
              <article
                key={title}
                className="veto-home-firewall__card group rounded-2xl border border-white/[.07] bg-white/[.018] p-5 transition duration-300 hover:-translate-y-1 hover:border-white/[.13] hover:bg-white/[.028]"
              >
                <div className="flex items-center justify-between">
                  <div className="grid size-10 place-items-center rounded-xl border border-primary/15 bg-primary/[.045] text-primary">
                    <Icon className="size-4" />
                  </div>
                  <span className="num text-[9px] text-muted-foreground">0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold tracking-[-.025em]">{title}</h3>
                <p className="mt-3 text-xs leading-6 text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="veto-home-decision-journey border-b border-white/[.06] py-16" aria-labelledby="veto-decision-journey-heading">
          <div className="veto-home-decision-journey__head grid gap-6 lg:grid-cols-[.72fr_1.28fr] lg:items-end">
            <div>
              <div className="veto-kicker">BEYOND THE FIREWALL</div>
              <h2 id="veto-decision-journey-heading" className="mt-4 max-w-4xl text-3xl font-semibold tracking-[-.045em] sm:text-5xl">
                {ru ? "От первого наблюдения до проверенного результата." : "From first observation to a measured outcome."}
              </h2>
            </div>
            <p className="max-w-2xl text-sm leading-7 text-muted-foreground lg:justify-self-end">
              {ru
                ? "Каждая идея проходит путь от наблюдения к проверке риска, контролируемому исполнению и истории исходов. По клику открывается настоящий рабочий раздел."
                : "Every idea moves from observation through risk review, governed execution and recorded outcomes. Each step opens its real workspace."}
            </p>
          </div>
          <div className="veto-home-journey-grid mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Principle
              to="/eye"
              icon={RadioTower}
              title="VETO Eye / World Intelligence"
              text={ru ? "Открытая карта мира, реальные события NASA/USGS и публикации регуляторов с первоисточниками. Без регистрации." : "An open interactive globe with NASA/USGS events and official regulatory publications. No account needed."}
            />
            <Principle
              to="/models"
              icon={Network}
              title={ru ? "Regimes + Model Consensus" : "Regimes + Model Consensus"}
              text={ru ? "Несколько независимых intelligence-сигналов формируют контекст и disagreement, а не один непрозрачный score." : "Multiple independent intelligence signals expose context and disagreement instead of one opaque score."}
            />
            <Principle
              to="/portfolio"
              icon={Gauge}
              title={ru ? "Portfolio + Capital Intelligence" : "Portfolio + Capital Intelligence"}
              text={ru ? "Concentration, correlation, drawdown и capital allocation участвуют в решении как отдельный слой." : "Concentration, correlation, drawdown and capital allocation participate as a separate decision layer."}
            />
            <Principle
              to="/bots"
              icon={Crosshair}
              title={ru ? "Controlled Execution" : "Controlled Execution"}
              text={ru ? "Paper и execution-agent контур получает authority только после прохождения независимых gates." : "Paper and execution-agent flows receive authority only after independent gates pass."}
            />
            <Principle
              to="/casebook"
              icon={DatabaseZap}
              title="Decision Memory + Replay"
              text={ru ? "Система хранит контекст решения до outcome, умеет replay и не переписывает прошлое под результат." : "The system preserves pre-outcome decision context, supports replay and does not rewrite history to fit results."}
            />
            <Principle
              to="/analytics"
              icon={Brain}
              title={ru ? "Outcome Learning" : "Outcome Learning"}
              text={ru ? "Фактические outcomes, counterfactuals и calibration замыкают цикл и улучшают будущие решения." : "Observed outcomes, counterfactuals and calibration close the loop and improve future decisions."}
            />
          </div>
        </section>

        <section className="veto-home-agent grid gap-8 border-b border-white/[.06] py-16 lg:grid-cols-[.82fr_1.18fr] lg:items-center" aria-labelledby="veto-home-agent-heading">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="veto-kicker">VETO AUTONOMOUS AGENT</div>
              <span className="rounded-full border border-warn/20 bg-warn/[.04] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.13em] text-warn">
                live transport locked
              </span>
            </div>
            <h2 id="veto-home-agent-heading" className="mt-5 max-w-3xl text-4xl font-semibold leading-[.96] tracking-[-.05em] sm:text-6xl">
              {ru ? "Интеллект, который знает, когда остановиться." : "Intelligence that knows when to stand down."}
            </h2>
            <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
              {ru
                ? "Сигнал сам по себе не даёт разрешения на сделку. Агент проверяет качество данных, рыночный режим, риск портфеля и условия исполнения. При отсутствии доказательств он останавливается."
                : "A signal alone never grants permission to trade. The agent reviews evidence, market regime, portfolio risk and execution conditions — and stands down when a check cannot be verified."}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/bot"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:-translate-y-px"
              >
                {ru ? "Посмотреть VETO Agent" : "Explore VETO Agent"}
                <ArrowRight className="size-4" />
              </Link>
              <span className="inline-flex items-center rounded-xl border border-white/[.075] bg-white/[.018] px-4 py-3 text-[10px] font-semibold tracking-[.08em] text-muted-foreground">
                EXAMPLE · NOT A LIVE ORDER OR EXECUTION
              </span>
            </div>
          </div>

          <div className="veto-home-agent-console overflow-hidden rounded-[1.5rem] border border-white/[.08] bg-[#08090b] p-5 sm:p-6">
            <div className="veto-home-agent-console__top">
              <span>{ru ? "СХЕМА РИСК-КОНТРОЛЯ · НЕ ТЕКУЩИЙ СТАТУС" : "ILLUSTRATIVE RISK GATES · NOT A LIVE STATUS"}</span>
              <span aria-hidden="true">V / 04</span>
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-white/[.07] pb-4">
              <div>
                <div className="label-xs">AUTONOMY CYCLE / BTC</div>
                <div className="mt-2 text-xl font-semibold tracking-[-.035em]">EXECUTION AUTHORITY</div>
              </div>
              <span className="veto-home-agent-console__verdict rounded-full border border-warn/20 bg-warn/[.04] px-3 py-1.5 text-[9px] font-bold tracking-[.12em] text-warn">
                WAIT / DATA_GAP
              </span>
            </div>
            <div className="veto-home-agent-console__grid mt-5 grid gap-2 sm:grid-cols-2">
              <AgentGate label="MARKET + ADMISSION" state="PASS" />
              <AgentGate label="REGIME + FIO" state="PASS" />
              <AgentGate label="PORTFOLIO + CORR" state="EVIDENCE" />
              <AgentGate label="ALLOCATION + ROUTE" state="GATED" />
            </div>
            <div className="mt-4 rounded-xl border border-white/[.07] bg-black/20 p-4">
              <div className="label-xs">FAIL-CLOSED RULE</div>
              <div className="mt-2 text-sm font-semibold">
                {ru ? "Нет наблюдаемого доказательства → нет authority." : "No observed evidence → no authority."}
              </div>
              <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
                {ru
                  ? "Guarded Live остаётся физически заблокированным: публичный продукт не выдаёт live-order transport за готовую функцию."
                  : "Guarded Live remains physically locked: the public product does not present live-order transport as a finished capability."}
              </p>
            </div>
          </div>
        </section>

        <section className="veto-home-principle grid gap-5 py-16 lg:grid-cols-[.78fr_1.22fr] lg:items-center">
          <div>
            <div className="veto-kicker">THE VETO PRINCIPLE</div>
            <h2 className="veto-display mt-5 text-4xl font-semibold sm:text-6xl">
              {ru
                ? "Хороший outcome не оправдывает плохой риск."
                : "A good outcome does not excuse bad risk."}
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Principle
              icon={DatabaseZap}
              title={ru ? "Нет данных — нет уверенности" : "No data, no confidence"}
              text={
                ru
                  ? "Missing macro, positioning или stale evidence уменьшают coverage и блокируют ложную точность."
                  : "Missing macro, positioning or stale evidence reduce coverage and block false precision."
              }
            />
            <Principle
              icon={Gauge}
              title={ru ? "Edge после стоимости" : "Edge after costs"}
              text={
                ru
                  ? "Ожидаемое преимущество должно перекрыть spread, slippage и policy risk premium."
                  : "Expected edge must clear spread, slippage and the policy risk premium."
              }
            />
            <Principle
              icon={RadioTower}
              title={ru ? "События — риск, не sentiment" : "Events are risk, not sentiment"}
              text={
                ru
                  ? "Новости и геополитика входят как severity × confidence × freshness, а не как примитивный bullish/bearish headline score."
                  : "News and geopolitics enter as severity × confidence × freshness, not a primitive bullish/bearish headline score."
              }
            />
            <Principle
              icon={Brain}
              title="Decision Memory"
              text={
                ru
                  ? "Качество решения фиксируется до результата, чтобы прибыльная ошибка не обучала систему плохому поведению."
                  : "Decision quality is frozen before outcome so a profitable mistake does not teach the system bad behavior."
              }
            />
          </div>
        </section>

        <section id="veto-research-chapter" className="veto-home-research-chapter" aria-labelledby="veto-research-chapter-heading">
          <div className="veto-home-research-chapter__head">
            <div className="veto-kicker">VETO / RESEARCH & DISCOVERY</div>
            <h2 id="veto-research-chapter-heading">
              {ru ? "Не просто прогнозы. Гипотезы, которые можно опровергнуть." : "Not another forecast. Research that can be challenged."}
            </h2>
            <p>
              {ru ? "Публикуем методики, экспериментальные результаты и ограничения. Исследовательская гипотеза не является разрешением на торговлю." : "Methods, experimental results and limitations are visible. A research hypothesis never grants trading authority."}
            </p>
            <Link to="/research-terminal">{ru ? "В исследовательский терминал" : "Explore Research Terminal"} <ArrowUpRight size={16} aria-hidden="true" /></Link>
          </div>
          <ResearchFlowBeacon />
          <div className="veto-home-alpha-banner" aria-label="Alpha Factory research laboratory">
            <div>
              <div className="veto-kicker">ALPHA FACTORY / AF-01</div>
              <h3>{ru ? "Три актива. Два протокола. Проверяемая методика." : "Three assets. Two protocols. Reproducible methodology."}</h3>
              <p>{ru ? "BTC, ETH, SOL · исторические данные бирж · train/OOS · комиссии · экспорт исследований. Никаких автоматических реальных ордеров." : "BTC, ETH, SOL · public exchange history · train/OOS · costs · exportable research. No automated real orders."}</p>
            </div>
            <Link to="/alpha-factory">{ru ? "Открыть Alpha Factory" : "Explore Alpha Factory"} <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
          <PublicForwardResearchTeaser />
          <VisualDatasetChart />
          <PublicResearchExperience />
        </section>

        <section className="veto-home-personal rounded-[1.6rem] border border-white/[.07] bg-white/[.018] p-5 sm:p-8" aria-labelledby="veto-home-personal-heading">
          <div className="grid gap-8 lg:grid-cols-[.75fr_1.25fr] lg:items-center">
            <div>
              <div className="veto-kicker">MY VETO</div>
              <h2 id="veto-home-personal-heading" className="mt-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">
                {ru
                  ? "Рынок общий. Правила капитала — ваши."
                  : "The market is shared. Your risk rules are personal."}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
                {ru
                  ? "Персональный кабинет объединяет стратегию, доступный контекст портфеля и историю решений. Подключение биржи read-only необязательно; доступность функций зависит от подтверждённого доступа и данных."
                  : "Your workspace brings together strategy, available portfolio context and Decision Memory. Connecting a read-only exchange account is optional; features depend on verified access and data."}
              </p>
              <Link
                to="/auth"
                className="veto-home-personal__cta mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary"
              >
                {ru ? "Создать workspace" : "Create workspace"}
                <ArrowUpRight className="size-4" />
              </Link>
            </div>
            <div className="veto-home-personal__grid grid gap-3 sm:grid-cols-2">
              <Mini
                title="Risk Policy"
                text={
                  ru
                    ? "Лимиты становятся частью каждого допуска."
                    : "Limits become part of every admission."
                }
              />
              <Mini
                title="Strategy Playbook"
                text={
                  ru
                    ? "Сделка должна соответствовать заранее выбранному контракту стратегии."
                    : "A trade must match a pre-selected strategy contract."
                }
              />
              <Mini
                title="Decision Memory"
                text={
                  ru
                    ? "Baseline строится только на подтверждённых исходах и достаточной выборке."
                    : "Baseline uses confirmed outcomes and sufficient sample size."
                }
              />
              <Mini
                title="Read-only Portfolio"
                text={
                  ru
                    ? "Portfolio-aware risk без custody и приватных ключей в клиенте."
                    : "Portfolio-aware risk without custody or private keys in the client."
                }
              />
            </div>
          </div>
          <div className="veto-home-personal__foot">
            <span><Shield size={15} aria-hidden="true" /> {ru ? "Без хранения средств" : "No custody"}</span>
            <span><DatabaseZap size={15} aria-hidden="true" /> {ru ? "Подключения read-only" : "Read-only connections"}</span>
            <span><Crosshair size={15} aria-hidden="true" /> {ru ? "Paper отдельно от live" : "Paper isolated from live"}</span>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-[1600px] flex-col justify-between gap-4 border-t border-white/[.075] px-5 py-6 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:px-8">
        <span>© {new Date().getUTCFullYear()} MARGARYAN LABS · VETO / RESEARCH SOFTWARE</span>
        <nav aria-label={ru ? "Юридическая информация" : "Legal and support information"} className="flex flex-wrap gap-x-5 gap-y-3">
          <a href="/terms" className="hover:text-foreground">{ru ? "Условия" : "Terms"}</a>
          <a href="/privacy" className="hover:text-foreground">{ru ? "Приватность" : "Privacy"}</a>
          <a href="/risk-disclosure" className="hover:text-foreground">{ru ? "Риски" : "Risk Disclosure"}</a>
          <a href="/support" className="hover:text-foreground">{ru ? "Поддержка" : "Support"}</a>
        </nav>
      </footer>
    </div>
  );
}

function InstitutionalPreview({ ru }: { ru: boolean }) {
  const rows = [
    ["MARKET INTEGRITY", "REQUIRED", "Multi-venue / time integrity"],
    ["LIQUIDITY + COST", "REQUIRED", "Depth / spread / slippage"],
    ["DERIVATIVES", "WEIGHTED", "Funding / OI / basis / liquidations"],
    ["MACRO REGIME", "INDEPENDENT", "USD / real yields / conditions"],
    ["POSITIONING", "INDEPENDENT", "Institutional / flow impulse"],
    ["EVENT RISK", "HARD GATE", "Scheduled + geopolitical"],
    ["PORTFOLIO", "HARD GATE", "Drawdown / concentration / correlation"],
  ];

  return (
    <div className="relative mx-auto w-full max-w-[820px] rise xl:justify-self-end">
      <div className="absolute -inset-10 -z-10 rounded-full bg-primary/[.045] blur-3xl" />
      <div className="institutional-stage">
        <div className="veto-scanline" />
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="veto-status-dot text-pos" />
            <span className="label-xs text-foreground/65">PRE-TRADE DECISION FIREWALL</span>
          </div>
          <div className="num text-[9px] uppercase tracking-[.12em] text-muted-foreground">
            ILLUSTRATIVE · NOT LIVE
          </div>
        </div>

        <div className="grid lg:grid-cols-[1.05fr_.95fr]">
          <div className="border-b border-white/[.07] p-4 sm:p-5 lg:border-b-0 lg:border-r">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="label-xs">TRADE PERMISSION</div>
                <div className="mt-2 text-4xl font-semibold tracking-[-.055em] sm:text-5xl">
                  WAIT
                </div>
              </div>
              <div className="text-right">
                <div className="label-xs">DEFAULT BEHAVIOR</div>
                <div className="mt-2 text-xs font-semibold text-warn">UNCERTAINTY → NO ENTRY</div>
              </div>
            </div>

            <div className="mt-6 space-y-1.5">
              {rows.map(([label, state, detail], index) => (
                <div
                  key={label}
                  className="admission-row"
                  style={{ animationDelay: `${index * 55}ms` }}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold tracking-[.08em] text-foreground/80">
                      {label}
                    </div>
                    <div className="mt-1 truncate text-[9px] text-muted-foreground">{detail}</div>
                  </div>
                  <span
                    className={
                      state === "HARD GATE"
                        ? "text-neg"
                        : state === "REQUIRED"
                          ? "text-pos"
                          : "text-info"
                    }
                  >
                    {state}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-xl border border-white/[.07] bg-black/20 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="label-xs">EDGE HURDLE</span>
                <span className="num text-[10px] text-foreground/80">
                  forecast &gt; costs + risk premium
                </span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[.055]">
                <div className="admission-progress h-full w-[67%] rounded-full bg-primary/80" />
              </div>
              <p className="mt-3 text-[10px] leading-5 text-muted-foreground">
                {ru
                  ? "Никакой один funding, whale wallet, headline или order-flow spike не может самостоятельно дать ENTER."
                  : "No single funding print, whale wallet, headline or order-flow spike can independently produce ENTER."}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between p-4 sm:p-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="label-xs">WHY THE SYSTEM CAN REFUSE</span>
                <span className="rounded-md border border-neg/18 bg-neg/[.045] px-2 py-1 text-[8px] font-semibold tracking-[.12em] text-neg">
                  HARD VETO
                </span>
              </div>
              <div className="mt-4 grid gap-2">
                <Reason code="01" text="Stale or invalid evidence" />
                <Reason code="02" text="Venue integrity outside boundary" />
                <Reason code="03" text="Event uncertainty above policy" />
                <Reason code="04" text="Portfolio governor breached" />
                <Reason code="05" text="Edge fails cost hurdle" soft />
              </div>
              <div className="mt-4 rounded-xl border border-warn/15 bg-warn/[.025] p-3">
                <div className="label-xs text-warn">THIS TRADE BECOMES ACCEPTABLE IF…</div>
                <div className="mt-2 space-y-1.5 text-[9px] leading-4 text-muted-foreground">
                  <div>01 · Independent evidence returns above coverage policy.</div>
                  <div>02 · Edge clears spread, slippage and risk premium.</div>
                  <div>03 · Size and portfolio concentration return inside limits.</div>
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-white/[.07] pt-5">
              <div className="grid grid-cols-3 gap-2">
                <ApertureCell label="OUTPUT" value="4 STATES" />
                <ApertureCell label="CONFIDENCE" value="SHRUNK" active />
                <ApertureCell label="AUDIT" value="REASONS" />
              </div>
              <div className="mt-4 flex items-center gap-2 text-[9px] leading-5 text-muted-foreground">
                <RadioTower className="size-3.5 shrink-0 text-primary" />
                {ru
                  ? "Это архитектура решения, а не обещание доходности."
                  : "This is decision architecture, not a promise of returns."}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AgentGate({ label, state }: { label: string; state: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-white/[.065] bg-white/[.016] px-3 py-3">
      <span className="text-[9px] font-semibold tracking-[.11em] text-muted-foreground">{label}</span>
      <span className={state === "PASS" ? "text-[9px] font-bold tracking-[.11em] text-pos" : "text-[9px] font-bold tracking-[.11em] text-warn"}>
        {state}
      </span>
    </div>
  );
}

function Reason({ code, text, soft = false }: { code: string; text: string; soft?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[.06] bg-white/[.016] px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="num text-[9px] text-muted-foreground">{code}</span>
        <span className="truncate text-[10px] text-foreground/75">{text}</span>
      </div>
      <span
        className={`text-[8px] font-semibold tracking-[.12em] ${soft ? "text-warn" : "text-neg"}`}
      >
        {soft ? "WAIT" : "VETO"}
      </span>
    </div>
  );
}

function Principle({
  icon: Icon,
  title,
  text,
  to,
}: {
  icon: typeof Brain;
  title: string;
  text: string;
  to?: "/eye" | "/gods-eye" | "/models" | "/portfolio" | "/bots" | "/casebook" | "/analytics";
}) {
  const content = <>
    <Icon className="size-5 text-primary" aria-hidden="true" />
    <h3 className="mt-4 text-sm font-semibold">{title}</h3>
    <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p>
    {to ? <span className="veto-home-principle-card__arrow" aria-hidden="true"><ArrowUpRight size={17}/></span> : null}
  </>;
  return to
    ? <Link to={to} className="veto-home-principle-card veto-home-principle-card--link rounded-2xl border border-white/[.07] bg-white/[.018] p-4">{content}</Link>
    : <div className="veto-home-principle-card rounded-2xl border border-white/[.07] bg-white/[.018] p-4">{content}</div>;
}

function ApertureCell({
  label,
  value,
  active = false,
}: {
  label: string;
  value: string;
  active?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-3 text-center ${active ? "border-primary/18 bg-primary/[.045]" : "border-white/[.07] bg-black/15"}`}
    >
      <div className="label-xs">{label}</div>
      <div
        className={`mt-1.5 text-[10px] font-semibold ${active ? "text-primary" : "text-foreground/75"}`}
      >
        {value}
      </div>
    </div>
  );
}

function Mini({ title, text }: { title: string; text: string }) {
  return (
    <div className="veto-home-personal__feature rounded-2xl border border-white/[.07] bg-black/15 p-4">
      <div className="text-sm font-semibold">{title}</div>
      <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p>
    </div>
  );
}
