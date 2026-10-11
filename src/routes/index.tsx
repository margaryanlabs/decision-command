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
import { PublicDataEvidence, PublicMarketPulse, PublicResearchExperience } from "@/components/public/public-intelligence";
import { PublicProofTeaser } from "@/components/public/public-proof-teaser";
import { PublicForwardResearchTeaser } from "@/components/public/public-forward-research-teaser";
import { VisualDatasetChart } from "@/components/public/visual-dataset-chart";
import { ResearchFlowBeacon } from "@/components/research/research-flow-beacon";
import { VetoFirstVisit } from "@/components/public/veto-first-visit";
import { MarketSourceStatus } from "@/components/system/market-source-status";
import { UnifiedAssetScope } from "@/components/system/unified-asset-scope";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VETO — Decision Intelligence, Risk & Execution for Digital Assets" },
      {
        name: "description",
        content:
          "VETO answers whether a digital-asset setup deserves capital now, then carries the decision through risk governance, controlled paper execution, Decision Memory and outcome learning.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [welcomeReplaySignal, setWelcomeReplaySignal] = useState(0);

  const capabilities = [
    {
      icon: Waves,
      title: "Market Integrity",
      text: ru
        ? "Микроструктура, depth, spread, liquidation pressure, OI, funding, volatility shock и cross-venue dislocation проверяются до directional logic."
        : "Microstructure, depth, spread, liquidation pressure, OI, funding, volatility shock and cross-venue dislocation are checked before directional logic.",
    },
    {
      icon: Network,
      title: "Regime + Macro",
      text: ru
        ? "Рыночный режим отделён от шума сделки: dollar impulse, real yields, financial conditions, positioning и event windows входят как независимые evidence families."
        : "Market regime is separated from trade noise: dollar impulse, real yields, financial conditions, positioning and event windows enter as independent evidence families.",
    },
    {
      icon: Shield,
      title: "Capital Governors",
      text: ru
        ? "Portfolio risk, drawdown, concentration, correlated exposure и duplicate exposure могут остановить сделку независимо от силы сигнала."
        : "Portfolio risk, drawdown, concentration, correlated exposure and duplicate exposure can stop a trade regardless of signal strength.",
    },
    {
      icon: Crosshair,
      title: "Trade Admission",
      text: ru
        ? "ALLOW появляется только когда edge проходит стоимость исполнения, uncertainty shrinkage, coverage threshold, portfolio preflight и hard-veto правила. Иначе WAIT, MODIFY или VETO."
        : "ALLOW appears only when edge clears execution cost, uncertainty shrinkage, coverage thresholds, portfolio preflight and hard-veto rules. Otherwise WAIT, MODIFY or VETO.",
    },
  ];

  return (
    <div className="veto-public-home min-h-screen bg-background text-foreground">
      <VetoFirstVisit replaySignal={welcomeReplaySignal} />
      <main className="mx-auto max-w-[1600px] px-5 pb-24 sm:px-8">
        <section className="grid min-h-[calc(100vh-72px)] items-center gap-10 py-10 xl:grid-cols-[.83fr_1.17fr] xl:gap-14 xl:py-14">
          <div className="rise">
            <div className="flex flex-wrap items-center gap-3">
              <div className="veto-kicker">DECISION COMMAND FOR DIGITAL ASSETS</div>
              <span className="rounded-full border border-pos/20 bg-pos/[.045] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.13em] text-pos">
                INTELLIGENCE · RISK · EXECUTION · LEARNING
              </span>
            </div>

            <h1 className="veto-display mt-6 text-[clamp(4.8rem,9vw,9.5rem)] font-semibold">
              VETO.
            </h1>
            <p className="mt-5 max-w-3xl text-[clamp(1.55rem,3vw,3.55rem)] font-medium leading-[.98] tracking-[-.05em]">
              {ru
                ? "Рынок меняется. Решение требует доказательств."
                : "Markets move. Decisions demand evidence."}
            </p>
            <p className="mt-6 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
              {ru
                ? "VETO объединяет живые рыночные данные, независимые модели, режим и риск в одно понятное решение: входить, не входить или ждать. Затем это решение проходит portfolio/risk gates, может получить governed paper execution authority и сохраняется в Decision Memory вместе с последующими outcomes."
                : "VETO combines live market data, independent models, regime and risk into one clear decision: enter, do not enter, or wait. That decision then passes portfolio and risk gates, can earn governed paper-execution authority, and is preserved in Decision Memory alongside later outcomes."}
            </p>

            <div className="mt-9 flex flex-wrap gap-3" aria-label={ru?"С чего начать работу с VETO":"Start with VETO"}>
              <Link to="/live" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition hover:brightness-110">
                {ru?"Смотреть рынок бесплатно":"Explore live markets"}<ArrowRight className="size-4"/>
              </Link>
              <Link to="/auth" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/[.17] bg-white/[.035] px-5 py-3 text-sm font-semibold text-white hover:bg-white/[.06]">
                {ru?"Мой VETO":"My VETO"}<ArrowUpRight className="size-4"/>
              </Link>
              <Link to="/research-terminal" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/[.12] bg-white/[.025] px-5 py-3 text-sm font-semibold text-white/80 hover:border-white/[.22] hover:text-white">
                {ru?"Открытые исследования":"Public research"}<ArrowUpRight className="size-4"/>
              </Link>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-[12px] leading-5 text-[#aebdc9]">
              <span className="inline-flex items-center rounded-md border border-[#a6cfb5]/20 px-2 py-1 text-[#b7dbc2]">{ru?"Рынки и исследования — бесплатно":"Markets & research — free"}</span>
              <Link to="/pricing" className="underline decoration-white/20 underline-offset-4 hover:text-white">{ru?"PRO — персональные функции":"PRO — personalized tools"}</Link>
              <details className="relative group">
                <summary className="cursor-pointer text-[#e6ebf0] hover:text-[#ffc0ab]">{ru?"Другие возможности ▾":"More options ▾"}</summary>
                <div className="absolute left-0 top-full z-30 mt-2 grid min-w-[210px] gap-1 rounded-xl border border-white/[.15] bg-[#10151b] p-2 shadow-2xl">
                  <Link to="/explore" className="rounded-lg px-3 py-2 hover:bg-white/[.05]">{ru?"Карта VETO":"Explore all tools"}</Link>
                  <Link to="/why-veto" className="rounded-lg px-3 py-2 hover:bg-white/[.05]">{ru?"Как VETO работает":"How VETO works"}</Link>
                  <button type="button" className="rounded-lg px-3 py-2 text-left hover:bg-white/[.05]" onClick={()=>setWelcomeReplaySignal(n=>n+1)}>{ru?"Краткий тур по VETO":"Take the VETO tour"}</button>
                </div>
              </details>
            </div>

            <div className="mt-8 grid max-w-2xl grid-cols-2 gap-x-6 gap-y-4 border-t border-white/[.065] pt-6 sm:grid-cols-4">
              <Metric label="DECISION" value="NOW" detail="one answer before the trade" />
              <Metric label="RISK" value="GOVERNED" detail="hard gates can refuse capital" />
              <Metric label="EXECUTION" value="PAPER-FIRST" detail="authority must be earned" />
              <Metric label="LEARNING" value="RECORDED" detail="memory + observed outcomes" />
            </div>
          </div>

          <PublicMarketPulse />
        </section>

        <UnifiedAssetScope compact/>
        <MarketSourceStatus compact/>
        <ResearchFlowBeacon />
        <section className="mb-9 flex flex-col justify-between gap-5 rounded-[1.4rem] border border-[#ff8974]/25 bg-[radial-gradient(ellipse_at_92%_20%,rgba(255,105,86,.10),transparent_56%),#101317] p-5 sm:flex-row sm:items-center sm:p-7" aria-label="Alpha Factory research laboratory">
          <div className="max-w-3xl"><div className="veto-kicker">ALPHA FACTORY / AF-01 · ON-DEMAND SCIENCE</div><h2 className="mt-3 text-2xl font-black tracking-[-.05em] sm:text-3xl">{ru?"Три актива. Два протокола. Реальная проверка.":"Three assets. Two protocols. Actual experiments."}</h2><p className="mt-3 text-xs leading-6 text-white/60">{ru?"BTC, ETH, SOL · исторические свечи бирж · train/OOS · комиссии · экспорт воспроизводимых данных. Без автоматической торговли.":"BTC, ETH, SOL · public exchange history · train/OOS · fees · exportable source evidence. No automated live orders."}</p></div>
          <Link to="/alpha-factory" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ff765f] px-5 text-xs font-extrabold text-[#1a0602] transition hover:bg-[#ff9b85]">{ru?"Открыть Alpha Factory":"Open Alpha Factory"}<ArrowRight size={17}/></Link>
        </section>

        <PublicDataEvidence />

        <VisualDatasetChart />

        <PublicForwardResearchTeaser />

        <PublicProofTeaser />

        <section className="border-y border-white/[.06] py-10">
          <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <div className="veto-kicker">CORE CAPABILITY / PRE-TRADE FIREWALL</div>
              <h2 className="mt-3 max-w-3xl text-2xl font-semibold tracking-[-.04em] sm:text-4xl">
                {ru
                  ? "Firewall — это ядро допуска капитала, а не граница всего продукта."
                  : "The firewall is the capital-admission core — not the boundary of the product."}
              </h2>
            </div>
            <div className="max-w-md text-xs leading-6 text-muted-foreground">
              {ru
                ? "Extreme features ограничиваются, confidence уменьшается при неполном покрытии, а hard governors имеют приоритет над directional score."
                : "Extreme features are bounded, confidence shrinks with incomplete coverage, and hard governors outrank directional score."}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {capabilities.map(({ icon: Icon, title, text }, index) => (
              <article
                key={title}
                className="group rounded-2xl border border-white/[.07] bg-white/[.018] p-5 transition duration-300 hover:-translate-y-1 hover:border-white/[.13] hover:bg-white/[.028]"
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

        <section className="border-b border-white/[.06] py-16">
          <div className="grid gap-6 lg:grid-cols-[.72fr_1.28fr] lg:items-end">
            <div>
              <div className="veto-kicker">BEYOND THE FIREWALL</div>
              <h2 className="mt-4 max-w-4xl text-3xl font-semibold tracking-[-.045em] sm:text-5xl">
                {ru ? "Полный цикл решения — до сделки, во время исполнения и после результата." : "The full decision loop — before the trade, through execution, and after the outcome."}
              </h2>
            </div>
            <p className="max-w-2xl text-sm leading-7 text-muted-foreground lg:justify-self-end">
              {ru
                ? "VETO соединяет наблюдение, inference, risk governance, execution и learning в одну систему. Pre-trade firewall остаётся hard gate, но не заменяет остальные intelligence-модули."
                : "VETO connects observation, inference, risk governance, execution and learning in one system. The pre-trade firewall remains a hard gate without pretending to be the whole platform."}
            </p>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Principle
              icon={RadioTower}
              title={ru ? "Live Intelligence / Eye of God" : "Live Intelligence / Eye of God"}
              text={ru ? "Единый живой контекст рынка, потоков, событий и risk state вместо разрозненных экранов." : "A unified live view of market state, flows, events and risk instead of fragmented screens."}
            />
            <Principle
              icon={Network}
              title={ru ? "Regimes + Model Consensus" : "Regimes + Model Consensus"}
              text={ru ? "Несколько независимых intelligence-сигналов формируют контекст и disagreement, а не один непрозрачный score." : "Multiple independent intelligence signals expose context and disagreement instead of one opaque score."}
            />
            <Principle
              icon={Gauge}
              title={ru ? "Portfolio + Capital Intelligence" : "Portfolio + Capital Intelligence"}
              text={ru ? "Concentration, correlation, drawdown и capital allocation участвуют в решении как отдельный слой." : "Concentration, correlation, drawdown and capital allocation participate as a separate decision layer."}
            />
            <Principle
              icon={Crosshair}
              title={ru ? "Controlled Execution" : "Controlled Execution"}
              text={ru ? "Paper и execution-agent контур получает authority только после прохождения независимых gates." : "Paper and execution-agent flows receive authority only after independent gates pass."}
            />
            <Principle
              icon={DatabaseZap}
              title="Decision Memory + Replay"
              text={ru ? "Система хранит контекст решения до outcome, умеет replay и не переписывает прошлое под результат." : "The system preserves pre-outcome decision context, supports replay and does not rewrite history to fit results."}
            />
            <Principle
              icon={Brain}
              title={ru ? "Outcome Learning" : "Outcome Learning"}
              text={ru ? "Фактические outcomes, counterfactuals и calibration замыкают цикл и улучшают будущие решения." : "Observed outcomes, counterfactuals and calibration close the loop and improve future decisions."}
            />
          </div>
        </section>

        <section className="grid gap-8 border-b border-white/[.06] py-16 lg:grid-cols-[.82fr_1.18fr] lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="veto-kicker">VETO AUTONOMOUS AGENT</div>
              <span className="rounded-full border border-warn/20 bg-warn/[.04] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.13em] text-warn">
                live transport locked
              </span>
            </div>
            <h2 className="mt-5 max-w-3xl text-4xl font-semibold leading-[.96] tracking-[-.05em] sm:text-6xl">
              {ru ? "Бот, который умеет не торговать." : "The bot that knows when not to trade."}
            </h2>
            <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
              {ru
                ? "VETO Agent не получает право на paper execution только потому, что появился сигнал. Он заново проверяет regime, FIO evidence, portfolio equity, эмпирические correlations, capital allocation, route capacity и stress. Любой незакрытый пробел превращается в WAIT / DATA_GAP."
                : "VETO Agent does not receive paper-execution authority just because a signal exists. It re-checks regime, FIO evidence, portfolio equity, empirical correlations, capital allocation, route capacity and stress. Any unresolved gap becomes WAIT / DATA_GAP."}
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

          <div className="overflow-hidden rounded-[1.5rem] border border-white/[.08] bg-[#08090b] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 border-b border-white/[.07] pb-4">
              <div>
                <div className="label-xs">AUTONOMY CYCLE / BTC</div>
                <div className="mt-2 text-xl font-semibold tracking-[-.035em]">EXECUTION AUTHORITY</div>
              </div>
              <span className="rounded-full border border-warn/20 bg-warn/[.04] px-3 py-1.5 text-[9px] font-bold tracking-[.12em] text-warn">
                WAIT / DATA_GAP
              </span>
            </div>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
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

        <section className="grid gap-5 py-16 lg:grid-cols-[.78fr_1.22fr] lg:items-center">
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

        <PublicResearchExperience />

        <section className="rounded-[1.6rem] border border-white/[.07] bg-white/[.018] p-5 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-[.75fr_1.25fr] lg:items-center">
            <div>
              <div className="veto-kicker">MY VETO</div>
              <h2 className="mt-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">
                {ru
                  ? "Личный риск-контракт, а не просто профиль."
                  : "A personal risk contract, not just a profile."}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
                {ru
                  ? "После регистрации VETO хранит risk policy, playbook, read-only portfolio, Decision Memory и ваши governance limits между устройствами."
                  : "After registration VETO keeps risk policy, playbook, read-only portfolio, Decision Memory and governance limits across devices."}
              </p>
              <Link
                to="/auth"
                className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary"
              >
                {ru ? "Создать workspace" : "Create workspace"}
                <ArrowUpRight className="size-4" />
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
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
        </section>
      </main>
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

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div>
      <div className="label-xs">{label}</div>
      <div className="num mt-2 text-xl font-semibold tracking-[-.04em]">{value}</div>
      <div className="mt-1 text-[9px] text-muted-foreground">{detail}</div>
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
}: {
  icon: typeof Brain;
  title: string;
  text: string;
}) {
  return (
    <div className="rounded-2xl border border-white/[.07] bg-white/[.018] p-4">
      <Icon className="size-4 text-primary" />
      <div className="mt-4 text-sm font-semibold">{title}</div>
      <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p>
    </div>
  );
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
    <div className="rounded-2xl border border-white/[.07] bg-black/15 p-4">
      <div className="text-sm font-semibold">{title}</div>
      <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p>
    </div>
  );
}
