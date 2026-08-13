import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  CircleDashed,
  Clock3,
  DatabaseZap,
  Eye,
  FileLock2,
  Fingerprint,
  GitBranch,
  Layers3,
  LockKeyhole,
  Network,
  Radar,
  RefreshCw,
  Scale,
  ShieldCheck,
  TimerReset,
  Waypoints,
  Workflow,
} from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useDecisionNetwork } from "@/data/intelligence/use-decision-network";
import {
  ASSET_MODULES,
  NETWORK_PROVIDERS,
  OUTCOME_HORIZONS,
  PIPELINE_LAYERS,
  type ImplementationState,
} from "@/data/intelligence/veto-network";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/network")({
  head: () => ({
    meta: [
      { title: "Decision Intelligence Network — VETO" },
      {
        name: "description",
        content:
          "Auditable data, regime, decision, outcome and proprietary-dataset architecture inside VETO.",
      },
    ],
  }),
  component: DecisionNetworkPage,
});

const stateTone = (state: ImplementationState | string): "pos" | "info" | "warn" | "neutral" => {
  if (state === "OBSERVED" || state === "LIVE_CODE" || state === "IMPLEMENTED") return "pos";
  if (state === "OPT_IN_READY" || state === "ADAPTER_READY") return "info";
  if (state === "KEY_REQUIRED" || state === "INFRA_REQUIRED") return "warn";
  return "neutral";
};

const formatCount = (value: number | undefined) =>
  value == null ? "—" : new Intl.NumberFormat("en-US", { notation: "compact" }).format(value);

const DECISION_OBJECT_FIELDS = [
  { icon: Eye, label: "WHY", detail: "Ranked evidence and factor decomposition" },
  { icon: AlertTriangle, label: "RISK", detail: "Dominant risk, uncertainty and counter-evidence" },
  {
    icon: RefreshCw,
    label: "WHAT CHANGES IT",
    detail: "Machine-evaluable thresholds and event passage",
  },
  {
    icon: FileLock2,
    label: "EVIDENCE",
    detail: "Raw source → normalized input → feature → contribution",
  },
  { icon: Clock3, label: "EXPIRY", detail: "Validity horizon and market-change invalidation" },
  { icon: Scale, label: "PORTFOLIO EFFECT", detail: "Exposure, concentration and correlated beta" },
];

const GOVERNANCE_BOUNDARIES = [
  {
    icon: ShieldCheck,
    title: "Public market data",
    detail: "Provider-specific storage and redistribution metadata",
  },
  {
    icon: FileLock2,
    title: "User-private trading data",
    detail: "Owner RLS; never enters shared research without active consent",
  },
  {
    icon: GitBranch,
    title: "VETO-derived data",
    detail: "Versioned lineage, reproducibility and experiment registry",
  },
  {
    icon: TimerReset,
    title: "Model governance",
    detail: "Validation evidence, limits, deployment and rollback version",
  },
  {
    icon: Workflow,
    title: "Background work",
    detail: "Restart-safe jobs for outcomes, reevaluation and quality checks",
  },
];

function DecisionNetworkPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const runtime = useRuntimeHealth();
  const network = useDecisionNetwork();
  const runtimeLive = runtime.effective === "LIVE";
  const observedComponents = network.catalog.filter((item) =>
    ["LIVE", "LIVE_CODE", "IMPLEMENTED"].includes(item.implementation_state),
  ).length;
  const flywheel = network.flywheel;

  return (
    <div className="space-y-4 rise">
      <section className="relative overflow-hidden rounded-[1.7rem] border border-white/[.08] bg-[#08090b] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-32 -top-52 size-[38rem] rounded-full border border-primary/10" />
        <div className="pointer-events-none absolute right-8 top-14 size-44 rounded-full bg-primary/[.025] blur-3xl" />
        <div className="relative grid gap-8 xl:grid-cols-[1fr_360px] xl:items-end">
          <div>
            <div className="veto-kicker">VETO / DECISION INTELLIGENCE NETWORK</div>
            <h1 className="mt-3 max-w-5xl text-3xl font-semibold tracking-[-.045em] sm:text-4xl xl:text-[2.8rem] xl:leading-[1.06]">
              {ru
                ? "Не предсказывать цену. Решать, допустима ли сделка в текущем режиме."
                : "Do not predict the price. Decide whether the trade belongs in this regime."}
            </h1>
            <p className="mt-4 max-w-4xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "Единый auditable-контур от сырого наблюдения до решения, действия, результата и коррекции. Рыночная математика остаётся детерминированной; LLM получает только готовый структурированный decision object."
                : "One auditable path from raw observation to decision, action, outcome and correction. Market math stays deterministic; an LLM may explain only the structured decision object it receives."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Tag tone="pos" icon={<CheckCircle2 className="size-3" />}>
                FOUNDATION IMPLEMENTED
              </Tag>
              <Tag tone={runtimeLive ? "pos" : "warn"}>RUNTIME {runtime.effective}</Tag>
              <Tag tone={network.catalogStatus === "LIVE" ? "pos" : "neutral"}>
                CATALOG {network.catalogStatus}
              </Tag>
              <Tag tone="info">READ-ONLY FIRST</Tag>
            </div>
          </div>
          <div className="rounded-2xl border border-white/[.075] bg-black/25 p-5 shadow-[inset_0_1px_rgba(255,255,255,.025)]">
            <div className="flex items-center justify-between">
              <span className="veto-kicker">SYSTEM PRINCIPLE</span>
              <ShieldCheck className="size-4 text-primary" />
            </div>
            <div className="mt-5 text-2xl font-semibold tracking-[-.03em]">
              Data quality caps confidence.
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Missing, stale or disagreeing evidence can downgrade a decision all the way to
              unavailable.
            </p>
            <div className="mt-5 rounded-xl border border-neg/20 bg-neg/[.035] p-3">
              <div className="text-[9px] font-semibold uppercase tracking-[.14em] text-neg">
                FAIL-CLOSED STATE
              </div>
              <div className="mt-2 num text-sm font-semibold">DECISION UNAVAILABLE</div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                DATA QUALITY INSUFFICIENT
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-4">
          <Stat label="Canonical layers" value={PIPELINE_LAYERS.length} sub="One lineage path" />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Provider contracts"
            value={NETWORK_PROVIDERS.length}
            sub="No shared provider shape"
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Asset modules"
            value={ASSET_MODULES.length}
            sub="Shared core, specific models"
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Deployed catalog"
            value={network.catalogStatus === "LIVE" ? observedComponents : "—"}
            sub={
              network.catalogStatus === "LIVE"
                ? `${network.catalog.length} registered components`
                : "Migration pending / unreachable"
            }
            tone={network.catalogStatus === "LIVE" ? "text-pos" : "text-warn"}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Outcome horizons"
            value={OUTCOME_HORIZONS.length}
            sub={OUTCOME_HORIZONS.join(" · ")}
          />
        </Panel>
      </section>

      <Panel
        title={
          ru ? "Канонический data-to-decision pipeline" : "Canonical data-to-decision pipeline"
        }
        subtitle="The browser renders results; critical calculations stay in the worker"
        action={<Tag tone="info">LINEAGE PRESERVED</Tag>}
        bodyClassName="p-4 sm:p-5"
      >
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-8">
          {PIPELINE_LAYERS.map((layer, index) => (
            <div key={layer.id} className="relative min-w-0">
              <article className="h-full rounded-2xl border border-white/[.07] bg-[#090a0c] p-3.5 transition hover:border-white/[.12]">
                <div className="flex items-start justify-between gap-2">
                  <span className="num text-[10px] text-muted-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <Tag tone={stateTone(layer.state)} className="px-2 py-0.5 text-[7px]">
                    {layer.state.replaceAll("_", " ")}
                  </Tag>
                </div>
                <div className="mt-5 text-[9px] font-semibold uppercase tracking-[.16em] text-primary">
                  {layer.shortLabel}
                </div>
                <h3 className="mt-1.5 text-sm font-semibold">{layer.label}</h3>
                <p className="mt-2 text-[10px] leading-[1.55] text-muted-foreground">
                  {layer.summary}
                </p>
                <p className="mt-3 border-t border-white/[.055] pt-3 text-[9px] leading-[1.5] text-foreground/60">
                  {layer.evidence}
                </p>
              </article>
              {index < PIPELINE_LAYERS.length - 1 ? (
                <ArrowRight className="absolute -right-2.5 top-1/2 z-10 hidden size-3.5 -translate-y-1/2 text-primary/55 xl:block" />
              ) : null}
            </div>
          ))}
        </div>
      </Panel>

      <section className="grid gap-3 xl:grid-cols-[1.1fr_.9fr]">
        <Panel
          title={ru ? "Structured Decision Object" : "Structured Decision Object"}
          subtitle="A canonical backend result — not frontend business logic"
          action={<Fingerprint className="size-4 text-primary" />}
        >
          <div className="grid gap-3 lg:grid-cols-[.72fr_1.28fr]">
            <div className="rounded-2xl border border-warn/20 bg-warn/[.035] p-4">
              <div className="label-xs">DECISION STATE</div>
              <div className="mt-3 num text-4xl font-semibold text-warn">WAIT</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Tag tone="info">CONFIDENCE RANGE</Tag>
                <Tag tone="neutral">VALID UNTIL</Tag>
              </div>
              <p className="mt-4 text-[11px] leading-5 text-muted-foreground">
                Interface anatomy only. A live state appears solely from a persisted decision
                object.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {DECISION_OBJECT_FIELDS.map(({ icon: Icon, label, detail }) => (
                <div key={label} className="rounded-xl border border-white/[.065] bg-black/15 p-3">
                  <div className="flex items-center gap-2 text-[9px] font-semibold tracking-[.12em] text-foreground/75">
                    <Icon className="size-3.5 text-info" />
                    {label}
                  </div>
                  <p className="mt-2 text-[10px] leading-4 text-muted-foreground">{detail}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 grid gap-2 md:grid-cols-3">
            <div className="rounded-xl border border-pos/20 bg-pos/[.03] p-3">
              <div className="label-xs">SUPPORTING FACTORS</div>
              <div className="mt-2 text-xs">Structure · Liquidity · Spot flow</div>
            </div>
            <div className="rounded-xl border border-neg/20 bg-neg/[.03] p-3">
              <div className="label-xs">COUNTER-EVIDENCE</div>
              <div className="mt-2 text-xs">Crowding · Event risk · Execution</div>
            </div>
            <div className="rounded-xl border border-info/20 bg-info/[.03] p-3">
              <div className="label-xs">CONFIDENCE INPUTS</div>
              <div className="mt-2 text-xs">Quality · Agreement · Support · Regime certainty</div>
            </div>
          </div>
        </Panel>

        <Panel
          title={ru ? "Разделение data planes" : "Purpose-built data planes"}
          subtitle="High-frequency payloads never overflow the decision database"
          action={<DatabaseZap className="size-4 text-info" />}
        >
          <div className="space-y-3">
            <div className="rounded-2xl border border-info/20 bg-info/[.035] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">ClickHouse analytical plane</div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    MARKET-SCALE · TTL-AWARE · APPEND-FIRST
                  </div>
                </div>
                <Tag tone="warn">INFRA REQUIRED</Tag>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-[10px] text-muted-foreground">
                <span>Raw payloads</span>
                <span>Normalized observations</span>
                <span>Feature history</span>
                <span>Regime history</span>
              </div>
            </div>
            <div className="flex justify-center">
              <ArrowDown className="size-4 text-primary/60" />
            </div>
            <div className="rounded-2xl border border-primary/20 bg-primary/[.035] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Supabase decision plane</div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    IDENTITY · CONTROL · PRIVATE RECORDS
                  </div>
                </div>
                <Tag tone="info">MIGRATIONS READY</Tag>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-[10px] text-muted-foreground">
                <span>Decisions / factors</span>
                <span>Actions / executions</span>
                <span>Outcomes / corrections</span>
                <span>Consent / governance</span>
              </div>
            </div>
          </div>
        </Panel>
      </section>

      <section className="grid gap-3 xl:grid-cols-[.9fr_1.1fr]">
        <Panel
          title="VETO Capital Flow Graph"
          subtitle="Architecture view — arrows activate only when licensed evidence is configured"
          action={<Tag tone="neutral">MODEL CONTRACT</Tag>}
        >
          <div className="rounded-2xl border border-white/[.065] bg-[#07080a] p-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <FlowNode
                icon={DatabaseZap}
                label="Stablecoins"
                detail="Mint · burn · exchange · chain"
                tone="info"
              />
              <ArrowRight className="size-4 text-primary/50" />
              <FlowNode
                icon={Radar}
                label="Crypto spot"
                detail="CEX · DEX · bridge flow"
                tone="pos"
              />
              <div className="col-span-3 flex justify-center">
                <ArrowDown className="size-4 text-primary/50" />
              </div>
              <FlowNode
                icon={Activity}
                label="Derivatives"
                detail="Funding · OI · basis · liquidations"
                tone="warn"
              />
              <Waypoints className="size-4 text-primary/50" />
              <FlowNode
                icon={Boxes}
                label="DeFi credit"
                detail="Utilization · collateral · stress"
                tone="neg"
              />
              <div className="col-span-3 flex justify-center">
                <ArrowDown className="size-4 text-primary/50" />
              </div>
              <FlowNode
                icon={BarChart3}
                label="Equities / Gold"
                detail="Risk appetite · hedge demand"
                tone="info"
              />
              <ArrowRight className="size-4 rotate-180 text-primary/50" />
              <FlowNode
                icon={Layers3}
                label="USD / Rates"
                detail="Liquidity · real yields · curve"
                tone="neutral"
              />
            </div>
          </div>
          <div className="mt-3 rounded-xl border border-info/20 bg-info/[.03] p-3 text-[11px] leading-5 text-muted-foreground">
            Labels such as RISK-OFF, MONETARY HEDGE or CRYPTO EXPANSION remain probabilistic
            classifications with evidence, confidence and timestamp — never absolute truth.
          </div>
        </Panel>

        <Panel
          title={ru ? "Модули рынка" : "Market modules"}
          subtitle="Vertical understanding before horizontal ticker expansion"
          action={<Network className="size-4 text-primary" />}
          bodyClassName="p-0"
        >
          <div className="divide-y divide-white/[.055]">
            {ASSET_MODULES.map((module, index) => (
              <div
                key={module.id}
                className="grid gap-3 p-4 md:grid-cols-[32px_1fr_auto] md:items-start"
              >
                <div className="num grid size-8 place-items-center rounded-xl border border-white/[.07] bg-white/[.025] text-[10px] text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">{module.label}</h3>
                    <span className="text-[8px] font-semibold uppercase tracking-[.14em] text-muted-foreground">
                      {module.className}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">{module.role}</p>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-foreground/55">
                    {module.evidence.map((item) => (
                      <span key={item}>· {item}</span>
                    ))}
                  </div>
                </div>
                <Tag tone={stateTone(module.state)}>{module.state.replaceAll("_", " ")}</Tag>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <Panel
        title={ru ? "Provider truth matrix" : "Provider truth matrix"}
        subtitle="Implementation state, data-quality boundary and rights are deliberately separate"
        action={<Tag tone="info">NO IMPLIED LIVE FEEDS</Tag>}
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-xs">
            <thead>
              <tr className="border-b border-white/[.06] text-left">
                {[
                  "Provider",
                  "Domain",
                  "State",
                  "Transport",
                  "Coverage",
                  "Quality boundary",
                  "Data rights",
                ].map((heading) => (
                  <th key={heading} className="label-xs px-4 py-3 font-normal">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {NETWORK_PROVIDERS.map((provider) => (
                <tr
                  key={provider.id}
                  className="border-b border-white/[.05] last:border-0 hover:bg-white/[.018]"
                >
                  <td className="px-4 py-3 font-semibold">{provider.provider}</td>
                  <td className="px-4 py-3 text-muted-foreground">{provider.domain}</td>
                  <td className="px-4 py-3">
                    <Tag tone={stateTone(provider.state)}>
                      {provider.state.replaceAll("_", " ")}
                    </Tag>
                  </td>
                  <td className="num px-4 py-3 text-[10px]">{provider.transport}</td>
                  <td className="max-w-[260px] px-4 py-3 text-muted-foreground">
                    {provider.coverage}
                  </td>
                  <td className="max-w-[240px] px-4 py-3 text-muted-foreground">
                    {provider.quality}
                  </td>
                  <td className="max-w-[220px] px-4 py-3 text-muted-foreground">
                    {provider.rights}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <section className="grid gap-3 xl:grid-cols-[1.15fr_.85fr]">
        <Panel
          title="Outcome Core / proprietary flywheel"
          subtitle="Non-identifying counters only; performance claims require their own validation"
          action={
            <Tag tone={network.flywheelStatus === "LIVE" ? "pos" : "neutral"}>
              {network.flywheelStatus}
            </Tag>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <OutcomeStat label="Decisions" value={formatCount(flywheel?.decision_records)} />
            <OutcomeStat label="Outcomes" value={formatCount(flywheel?.outcome_records)} />
            <OutcomeStat
              label="Counterfactuals"
              value={formatCount(flywheel?.counterfactual_records)}
            />
            <OutcomeStat label="Overrides" value={formatCount(flywheel?.override_records)} />
            <OutcomeStat label="Corrections" value={formatCount(flywheel?.correction_records)} />
          </div>
          <div className="mt-4 grid gap-2 lg:grid-cols-7 lg:items-center">
            {[
              "MARKET STATE",
              "DECISION",
              "ACTION",
              "OUTCOME",
              "FAILURE",
              "CORRECTION",
              "VALIDATION",
            ].map((label, index, all) => (
              <div key={label} className="relative">
                <div className="rounded-xl border border-white/[.065] bg-black/15 px-2 py-3 text-center text-[8px] font-semibold tracking-[.12em] text-foreground/70">
                  {label}
                </div>
                {index < all.length - 1 ? (
                  <ArrowRight className="absolute -right-2.5 top-1/2 z-10 hidden size-3 -translate-y-1/2 text-primary/55 lg:block" />
                ) : null}
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[.06] bg-black/15 p-3">
            <div className="flex flex-wrap gap-2">
              {OUTCOME_HORIZONS.map((horizon) => (
                <Tag key={horizon} tone="info">
                  {horizon}
                </Tag>
              ))}
            </div>
            <div className="text-[10px] text-muted-foreground">
              RETURN · MFE · MAE · STOP / TARGET · TIME · VOL · R
            </div>
          </div>
          {network.flywheelStatus !== "LIVE" ? (
            <div className="mt-3 flex gap-2 rounded-xl border border-warn/15 bg-warn/[.025] p-3 text-[10px] leading-4 text-muted-foreground">
              <CircleDashed className="mt-0.5 size-3.5 shrink-0 text-warn" />
              Counts stay blank until the outcome migration is deployed and an authenticated
              workspace can read the aggregate. No placeholder history is fabricated.
            </div>
          ) : null}
        </Panel>

        <Panel
          title="Privacy, rights and governance"
          subtitle="Data ownership is part of the architecture"
          action={<LockKeyhole className="size-4 text-primary" />}
        >
          <div className="space-y-2">
            {GOVERNANCE_BOUNDARIES.map(({ icon: Icon, title, detail }) => (
              <div
                key={title}
                className="flex gap-3 rounded-xl border border-white/[.06] bg-black/15 p-3"
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-info" />
                <div>
                  <div className="text-xs font-semibold">{title}</div>
                  <div className="mt-1 text-[10px] leading-4 text-muted-foreground">{detail}</div>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SystemLink
          to="/runtime"
          icon={Activity}
          title="Runtime operations"
          detail="Collector health, freshness, incidents and recovery"
        />
        <SystemLink
          to="/connections"
          icon={DatabaseZap}
          title="Data sources"
          detail="Public evidence and read-only account connections"
        />
        <SystemLink
          to="/models"
          icon={Scale}
          title="Model governance"
          detail="Research, shadow, OOS validation and promotion gates"
        />
        <SystemLink
          to="/journal"
          icon={Eye}
          title="Decision journal"
          detail="Proposals, decisions, actions and observed outcomes"
        />
      </section>
    </div>
  );
}

function FlowNode({
  icon: Icon,
  label,
  detail,
  tone,
}: {
  icon: typeof Activity;
  label: string;
  detail: string;
  tone: "pos" | "neg" | "warn" | "info" | "neutral";
}) {
  return (
    <div className="rounded-xl border border-white/[.07] bg-white/[.02] p-3">
      <div className="flex items-center justify-between gap-2">
        <Icon className="size-4 text-primary" />
        <Tag tone={tone} className="px-1.5 py-0.5 text-[7px]">
          EVIDENCE
        </Tag>
      </div>
      <div className="mt-3 text-xs font-semibold">{label}</div>
      <div className="mt-1 text-[9px] leading-4 text-muted-foreground">{detail}</div>
    </div>
  );
}

function OutcomeStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/[.065] bg-black/15 p-3">
      <div className="label-xs">{label}</div>
      <div className="num mt-2 text-2xl font-semibold">{value}</div>
    </div>
  );
}

function SystemLink({
  to,
  icon: Icon,
  title,
  detail,
}: {
  to: "/runtime" | "/connections" | "/models" | "/journal";
  icon: typeof Activity;
  title: string;
  detail: string;
}) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-2xl border border-white/[.07] bg-[#090a0c] p-4 transition hover:border-primary/20 hover:bg-primary/[.025]"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/[.07] bg-white/[.025] text-primary">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-1 block text-[10px] leading-4 text-muted-foreground">{detail}</span>
      </span>
      <ArrowRight className="ml-auto size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
    </Link>
  );
}
