import type { ReactNode } from "react";
import { Activity, Clock3, DatabaseZap, Radio, ShieldCheck, TowerControl } from "lucide-react";
import { Panel, Tag } from "@/components/shared/primitives";
import { EvidenceStatusBadge } from "@/components/shared/evidence-status";
import { evidencePresentationStatus } from "@/domain/evidence-presentation";
import { SAFETY_MAX_AGE_MS, timestampMs } from "@/domain/evidence-freshness";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { useActiveAsset } from "@/lib/active-asset-context";
import { useMarketState, type MarketDecisionState } from "@/data/intelligence/use-market-state";
import { useI18n } from "@/lib/i18n";

const tone = (state: MarketDecisionState) =>
  state === "READY" ? "pos" : state === "OBSERVE" ? "info" : state === "WAIT" ? "warn" : "neg";
const stateCopy = (state: MarketDecisionState, ru: boolean) =>
  ({
    NO_DATA: ru ? "Нет доверенных live-данных" : "No trusted live data",
    VETO: ru ? "Не входить" : "Do not enter",
    WAIT: ru ? "Ждать нормализации" : "Wait for normalization",
    OBSERVE: ru ? "Наблюдать, не торопиться" : "Observe, do not rush",
    READY: ru ? "Среда допускает review" : "Environment is review-ready",
  })[state];

export function MarketStateStrip() {
  const { locale } = useI18n(),
    ru = locale === "ru",
    state = useMarketState();
  // Markets and Decision share the same active asset selection. Previously
  // this panel always showed the first (alphabetical) market row, which could
  // belong to another instrument and carry a different timestamp.
  const { symbol } = useActiveAsset();
  const now = useEvidenceClock();
  const row = state.bySymbol[symbol.toUpperCase()] ?? null;
  const isTrusted = row ? Boolean(state.trustedBySymbol[symbol.toUpperCase()]) : false;
  const observedAtMs = row ? timestampMs(row.event_ts) : null;
  const rowAgeMs = observedAtMs === null ? Number.POSITIVE_INFINITY : now - observedAtMs;
  const current: MarketDecisionState = row?.market_state ?? "NO_DATA";
  const floor = row
    ? Math.min(
        row.data_quality_score,
        row.feed_integrity_score,
        row.time_integrity_score,
        row.venue_health_score,
      )
    : null;
  const evidenceStatus = evidencePresentationStatus({
    hasSnapshot: Boolean(row),
    trusted: isTrusted,
    ageMs: rowAgeMs,
    freshnessLimitMs: SAFETY_MAX_AGE_MS,
  });

  return (
    <Panel bodyClassName="p-0" className="overflow-hidden">
      <div className="grid lg:grid-cols-[1fr_2fr]">
        <div className="border-b border-white/[.07] p-5 lg:border-b-0 lg:border-r">
          <div className="veto-kicker">VETO / MARKET STATE / {symbol}</div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Tag tone={tone(current)}>{current.replace("_", " ")}</Tag>
            <div className="text-lg font-semibold">{stateCopy(current, ru)}</div>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Ухудшение применяется сразу, улучшение требует подтверждений."
              : "Deterioration is immediate; improvement requires confirmations."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Tag tone={isTrusted ? "pos" : "neg"}>{isTrusted ? "TRUSTED" : "FAIL-CLOSED"}</Tag>
            <Tag tone={floor === null ? "neutral" : floor >= 75 ? "pos" : floor >= 50 ? "warn" : "neg"}>
              TRUST FLOOR {floor === null ? "UNOBSERVED" : Math.round(floor)}
            </Tag>
            <EvidenceStatusBadge status={evidenceStatus} ageMs={rowAgeMs} locale={locale} />
            <Tag tone={state.runtime === "LIVE" ? "pos" : state.runtime === "DEGRADED" ? "warn" : "neg"}>
              {state.runtime}
            </Tag>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-px bg-white/[.06] sm:grid-cols-3 xl:grid-cols-6">
          <Metric icon={<ShieldCheck className="size-4" />} label="Safety" value={row ? `${Math.round(row.safety_score)}/100` : "UNOBSERVED"} />
          <Metric icon={<Activity className="size-4" />} label="Confidence" value={row ? `${Math.round(row.confidence * 100)}%` : "UNOBSERVED"} />
          <Metric icon={<DatabaseZap className="size-4" />} label="Data Quality" value={row ? `${Math.round(row.data_quality_score)}/100` : "UNOBSERVED"} />
          <Metric icon={<Radio className="size-4" />} label="Feed Integrity" value={row ? `${Math.round(row.feed_integrity_score)}/100` : "UNOBSERVED"} />
          <Metric icon={<Clock3 className="size-4" />} label="Time Integrity" value={row ? `${Math.round(row.time_integrity_score)}/100` : "UNOBSERVED"} />
          <Metric icon={<TowerControl className="size-4" />} label="Venue Health" value={row ? `${Math.round(row.venue_health_score)}/100` : "UNOBSERVED"} />
        </div>
      </div>
      {row?.reasons?.length ? (
        <div className="border-t border-white/[.07] px-5 py-3 text-[11px] leading-5 text-muted-foreground">
          {row.reasons.slice(0, 3).join(" · ")}
        </div>
      ) : null}
    </Panel>
  );
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="bg-black p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="label-xs">{label}</span>
      </div>
      <div className={`num mt-3 font-semibold ${value === "UNOBSERVED" ? "text-sm text-muted-foreground" : "text-2xl"}`}>
        {value}
      </div>
    </div>
  );
}
