import {
  Activity,
  ArrowUpRight,
  Bookmark,
  Bot,
  BrainCircuit,
  DatabaseZap,
  Gauge,
  RadioTower,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { Tag } from "@/components/shared/primitives";
import { EvidenceStatusBadge } from "@/components/shared/evidence-status";
import { evidencePresentationStatus } from "@/domain/evidence-presentation";
import { ADMISSION_MAX_AGE_MS } from "@/domain/evidence-freshness";
import { isCurrentDecision } from "@/domain/current-decision";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { useServerPaperPortfolio } from "@/data/account/use-server-paper-portfolio";
import { useDecisionQuality } from "@/data/intelligence/use-decision-quality";
import { useDatasetFlywheel } from "@/data/intelligence/use-dataset-flywheel";
import { useMultimodelLive } from "@/data/intelligence/use-multimodel-live";
import { useReplayCasebook } from "@/data/intelligence/use-replay-casebook";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useVetoLive } from "@/data/intelligence/use-veto-live";
import { useActiveAsset } from "@/lib/active-asset-context";
import { useI18n } from "@/lib/i18n";
import "./command-cockpit.css";

function stateLabel(value: string) {
  return value.replaceAll("_", " ");
}

function stateTone(value: string): "pos" | "neg" | "warn" | "info" | "neutral" {
  if (value.startsWith("ENTER")) return "pos";
  if (value === "VETO") return "neg";
  if (value === "WAIT") return "warn";
  return value === "UNAVAILABLE" ? "neutral" : "info";
}

function runtimeTone(value: string): "pos" | "warn" | "neg" {
  return value === "LIVE" ? "pos" : value === "DEGRADED" ? "warn" : "neg";
}

function money(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2,
  }).format(value);
}

function score(value: number | null | undefined) {
  return value == null || !Number.isFinite(value) ? "—" : `${Math.round(value)}/100`;
}

function observedAt(value: number | string | null | undefined) {
  if (!value) return "—";
  const ms = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(ms)) return "—";
  return new Date(ms).toLocaleTimeString("en-GB", { hour12: false, timeZone: "UTC" }) + " UTC";
}

function CockpitCard({
  icon: Icon,
  eyebrow,
  value,
  detail,
  meta,
  to,
}: {
  icon: typeof Gauge;
  eyebrow: string;
  value: string;
  detail: string;
  meta: string;
  to: "/gods-eye" | "/portfolio" | "/bots" | "/casebook" | "/runtime" | "/analytics";
}) {
  return (
    <Link to={to} className="command-cockpit__card">
      <div className="command-cockpit__card-top">
        <span className="command-cockpit__card-icon"><Icon /></span>
        <span className="command-cockpit__card-meta">{meta}</span>
      </div>
      <small>{eyebrow}</small>
      <strong>{value}</strong>
      <p>{detail}</p>
      <span className="command-cockpit__card-link">
        OPEN <ArrowUpRight />
      </span>
    </Link>
  );
}

export function CommandCockpit() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol } = useActiveAsset();
  const now = useEvidenceClock();
  const { snapshot } = useVetoLive(symbol);
  const snapshotAgeMs =
    snapshot.updatedAt > 0 ? now - snapshot.updatedAt : Number.POSITIVE_INFINITY;
  const decisionCurrent = isCurrentDecision(snapshot, now);
  const presentedState = decisionCurrent ? snapshot.state : "UNAVAILABLE";
  const quoteCurrent = snapshot.priceState === "LIVE" && !snapshot.hydrating
    && snapshot.price !== null && Number.isFinite(snapshot.price)
    && snapshot.priceUpdatedAt !== null && snapshot.priceUpdatedAt > 0
    && now >= snapshot.priceUpdatedAt - 5_000
    && now - snapshot.priceUpdatedAt <= 35_000;
  const snapshotFreshness = evidencePresentationStatus({
    hasSnapshot: snapshot.updatedAt > 0,
    trusted: decisionCurrent,
    ageMs: snapshotAgeMs,
    freshnessLimitMs: ADMISSION_MAX_AGE_MS,
  });
  const models = useMultimodelLive(symbol);
  const capital = useConsolidatedAccounts();
  const paper = useServerPaperPortfolio();
  const casebook = useReplayCasebook();
  const runtime = useRuntimeHealth();
  const quality = useDecisionQuality();
  const flywheel = useDatasetFlywheel();

  const portfolioObserved = capital.liveVenues > 0;
  const paperObserved = paper.status === "LIVE" && Boolean(paper.portfolio);
  const heartbeat = runtime.current?.heartbeat_at ?? null;
  const qualityScore = quality.latest?.overall_score ?? null;
  const outcomes = flywheel.row?.outcome_records ?? null;

  return (
    <section className="command-cockpit">
      <div className="command-cockpit__glow" />
      <header className="command-cockpit__header">
        <div className="min-w-0">
          <div className="veto-eyebrow">VETO / COMMAND COCKPIT</div>
          <div className="command-cockpit__headline">
            <div>
              <h1>{ru ? "Состояние системы — одним взглядом." : "The whole system — in one glance."}</h1>
              <p>
                {ru
                  ? "Решение, evidence, капитал, агент, память и runtime. Только observed production state; отсутствие данных не маскируется нулями."
                  : "Decision, evidence, capital, agent, memory and runtime. Observed production state only; missing evidence is never disguised as zero."}
              </p>
            </div>
            <AssetIdentity symbol={symbol} size={38} />
          </div>
        </div>

        <div className="command-cockpit__status-stack">
          <Tag tone={stateTone(presentedState)}>{stateLabel(presentedState)}</Tag>
          <Tag tone={runtimeTone(runtime.effective)}>RUNTIME {runtime.effective}</Tag>
          <EvidenceStatusBadge status={snapshotFreshness} ageMs={snapshotAgeMs} locale={locale} />
        </div>
      </header>

      <div className="command-cockpit__primary">
        <div className="command-cockpit__decision">
          <div className="command-cockpit__decision-top">
            <span className="command-cockpit__pulse" data-live={decisionCurrent ? "true" : "false"} />
            <span>{ru ? "ТЕКУЩЕЕ РЕШЕНИЕ" : "CURRENT DECISION"}</span>
          </div>
          <div className="command-cockpit__decision-value" data-state={presentedState}>
            {stateLabel(presentedState)}
          </div>
          <p>
            {(decisionCurrent ? snapshot.nextTrigger : null)
              ?? (decisionCurrent
                ? (ru ? "Следующая переоценка — при новом подтверждённом наблюдении." : "Reassessment follows the next verified observation.")
                : (ru ? "Нет свежего решения. Последняя запись не даёт торгового допуска." : "No current verdict. A previous record is not trade admission."))}
          </p>
          <div className="command-cockpit__decision-metrics">
            <div>
              <small>{ru ? "Цена" : "Price"}</small>
              <strong>{quoteCurrent ? money(snapshot.price) : "—"}</strong>
            </div>
            <div>
              <small>Confidence</small>
              <strong>{decisionCurrent ? score(snapshot.confidence) : "—"}</strong>
            </div>
            <div>
              <small>Evidence</small>
              <strong>{decisionCurrent ? score(snapshot.evidenceCoverage) : "—"}</strong>
            </div>
            <div>
              <small>{ru ? "Последняя запись" : "Last observed"}</small>
              <strong>{observedAt(snapshot.updatedAt)}</strong>
            </div>
          </div>
        </div>

        <div className="command-cockpit__facts">
          <div>
            <small>{ru ? "МОДЕЛИ" : "MODELS"}</small>
            <strong>{models.providerCount} providers</strong>
            <span>{models.consensusStatus} · {models.agreement}</span>
          </div>
          <div>
            <small>RISK</small>
            <strong>{decisionCurrent ? (snapshot.safetyVerdict ?? "UNOBSERVED") : "UNOBSERVED"}</strong>
            <span>{!decisionCurrent || snapshot.safetyScore == null ? (ru ? "нет свежей оценки" : "no current score") : score(snapshot.safetyScore)}</span>
          </div>
          <div>
            <small>{ru ? "ДАННЫЕ" : "DATA"}</small>
            <strong>{snapshot.dataStatus}</strong>
            <span>{ru ? "целостность" : "integrity"} {decisionCurrent ? score(snapshot.dataIntegrity) : "—"}</span>
          </div>
        </div>
      </div>

      <div className="command-cockpit__grid">
        <CockpitCard
          icon={DatabaseZap}
          eyebrow={ru ? "EVIDENCE" : "EVIDENCE"}
          value={!decisionCurrent ? "—" : snapshot.contextCoverage == null ? score(snapshot.evidenceCoverage) : `${score(snapshot.evidenceCoverage)} / ${score(snapshot.contextCoverage)}`}
          detail={ru ? "Decision evidence / external context coverage" : "Decision evidence / external context coverage"}
          meta={decisionCurrent ? (snapshot.modelVersion ?? "NOT PUBLISHED") : "NOT CURRENT"}
          to="/gods-eye"
        />
        <CockpitCard
          icon={Wallet}
          eyebrow={ru ? "КАПИТАЛ" : "CAPITAL"}
          value={portfolioObserved ? money(capital.risk.equityUsd) : "UNOBSERVED"}
          detail={portfolioObserved
            ? `${capital.liveVenues} live venue(s) · ${capital.risk.riskLevel} risk · ${capital.risk.marginUtilizationPct.toFixed(1)}% margin`
            : (ru ? "Read-only account evidence ещё не подключён." : "Read-only account evidence is not connected yet.")}
          meta={capital.portfolioEvidenceStatus}
          to="/portfolio"
        />
        <CockpitCard
          icon={Bot}
          eyebrow={ru ? "АГЕНТ" : "AGENT"}
          value={paperObserved ? money(paper.portfolio?.cash_usd) : "NOT INITIALIZED"}
          detail={paperObserved
            ? `${paper.portfolio?.name ?? "Paper Portfolio"} · PAPER ONLY · no live execution authority`
            : (ru ? "Paper authority не активирована." : "Paper authority has not been initialized.")}
          meta={paper.status}
          to="/bots"
        />
        <CockpitCard
          icon={Bookmark}
          eyebrow={ru ? "ПАМЯТЬ" : "MEMORY"}
          value={casebook.status === "LIVE" ? `${casebook.cases.length} cases` : casebook.status}
          detail={ru ? "Saved Decision Replay cases, Compare и Pattern View." : "Saved Decision Replay cases, Compare and Pattern View."}
          meta={casebook.status}
          to="/casebook"
        />
        <CockpitCard
          icon={Activity}
          eyebrow={ru ? "ОБУЧЕНИЕ" : "LEARNING"}
          value={qualityScore == null ? "FORMING" : score(qualityScore)}
          detail={outcomes == null
            ? (ru ? "Closed-loop outcome evidence ещё формируется." : "Closed-loop outcome evidence is still forming.")
            : `${outcomes} observed outcomes · ${quality.latest?.n_closed_loop ?? 0} closed-loop quality rows`}
          meta={quality.latest?.sample_status ?? quality.status}
          to="/analytics"
        />
        <CockpitCard
          icon={RadioTower}
          eyebrow={ru ? "СИСТЕМА" : "SYSTEM"}
          value={runtime.effective}
          detail={runtime.current
            ? `${runtime.current.status} · ${runtime.current.symbols?.length ?? 0} symbols · heartbeat ${observedAt(heartbeat)}`
            : (ru ? "Heartbeat не наблюдается." : "No runtime heartbeat observed.")}
          meta={runtime.current?.worker_id ?? runtime.reasonCode}
          to="/runtime"
        />
      </div>

      <footer className="command-cockpit__actions">
        <div className="command-cockpit__truth">
          <ShieldCheck />
          <span>
            {ru
              ? "Cockpit описывает состояние. Торговое право по-прежнему определяется отдельными admission, portfolio и execution gates."
              : "The cockpit describes state. Trading authority still comes from separate admission, portfolio and execution gates."}
          </span>
        </div>
        <div className="command-cockpit__action-links">
          <Link
            to="/ai"
            search={{
              q: ru
                ? `Дай мне короткий Command Brief по ${symbol}: текущее решение ${presentedState}, evidence ${decisionCurrent ? (snapshot.evidenceCoverage ?? "unobserved") : "not current"}, safety ${decisionCurrent ? (snapshot.safetyVerdict ?? "unobserved") : "not current"}, models ${models.providerCount} providers. Используй только verified VETO evidence и скажи, что требует внимания сейчас.`
                : `Give me a concise Command Brief for ${symbol}: current decision ${presentedState}, evidence ${decisionCurrent ? (snapshot.evidenceCoverage ?? "unobserved") : "not current"}, safety ${decisionCurrent ? (snapshot.safetyVerdict ?? "unobserved") : "not current"}, models ${models.providerCount} providers. Use verified VETO evidence only and tell me what needs attention now.`,
            }}
          >
            <BrainCircuit />
            {ru ? "AI BRIEF" : "AI BRIEF"}
          </Link>
          <Link to="/gods-eye">
            <ShieldCheck />
            {ru ? "FULL EVIDENCE" : "FULL EVIDENCE"}
          </Link>
        </div>
      </footer>
    </section>
  );
}
