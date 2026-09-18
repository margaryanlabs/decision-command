import { createFileRoute } from "@tanstack/react-router";
import { BrainCircuit, ChevronDown, Eye, RadioTower, ShieldCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Tag } from "@/components/shared/primitives";
import { useDataHealth } from "@/data/intelligence/use-data-health";
import { useMultimodelLive, type NormalizedMultimodelLiveRow } from "@/data/intelligence/use-multimodel-live";
import { useI18n } from "@/lib/i18n";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import "@/gods-eye-cockpit.css";

export const Route = createFileRoute("/_shell/gods-eye")({
  head: () => ({
    meta: [
      { title: "God’s Eye — VETO" },
      {
        name: "description",
        content: "Live institutional context, specialized model evidence and multimodel consensus for VETO.",
      },
    ],
  }),
  component: GodsEyePage,
});

const providerLabel = (provider: string) =>
  provider.toUpperCase() === "VETO_CORE"
    ? "VETO CORE"
    : provider.toUpperCase() === "FINGPT"
      ? "FinGPT"
      : provider;

function tone(status: string): "pos" | "warn" | "neg" | "neutral" | "info" {
  if (["LIVE", "OBSERVED", "HIGH"].includes(status)) return "pos";
  if (["DEGRADED", "STALE", "MODERATE", "SPLIT", "INSUFFICIENT", "PENDING"].includes(status)) return "warn";
  if (["OFFLINE", "UNAVAILABLE", "NOT_CONNECTED"].includes(status)) return "neg";
  return "neutral";
}

function directionalLabel(value: number | null, compact = false) {
  if (value == null || !Number.isFinite(value)) return "UNOBSERVED";
  const label = value > 0.12 ? "BULLISH" : value < -0.12 ? "BEARISH" : "NEUTRAL";
  return compact ? label : `${label} ${value >= 0 ? "+" : ""}${value.toFixed(3)}`;
}

function consensusMetrics(rows: readonly NormalizedMultimodelLiveRow[]) {
  const directional = rows.filter(
    (row) => typeof row.direction_score === "number" && Number.isFinite(row.direction_score),
  );
  if (!directional.length) {
    return { score: null, disagreement: null, uncertainty: null };
  }

  let weighted = 0;
  let weightTotal = 0;
  for (const row of directional) {
    const weight = Math.max(0.05, (row.confidencePoints ?? 50) / 100);
    weighted += (row.direction_score ?? 0) * weight;
    weightTotal += weight;
  }
  const score = weightTotal ? weighted / weightTotal : null;

  let pairwise = 0;
  let pairCount = 0;
  for (let left = 0; left < directional.length; left += 1) {
    for (let right = left + 1; right < directional.length; right += 1) {
      pairwise += Math.abs(
        (directional[left]?.direction_score ?? 0) - (directional[right]?.direction_score ?? 0),
      );
      pairCount += 1;
    }
  }
  const disagreement = pairCount ? Math.min(100, (pairwise / pairCount / 2) * 100) : null;

  const uncertaintyRows = rows.filter(
    (row) => typeof row.uncertainty === "number" && Number.isFinite(row.uncertainty),
  );
  const uncertainty = uncertaintyRows.length
    ? Math.min(
        100,
        Math.max(
          0,
          (uncertaintyRows.reduce((sum, row) => sum + (row.uncertainty ?? 0), 0) /
            uncertaintyRows.length) *
            100,
        ),
      )
    : null;

  return { score, disagreement, uncertainty };
}

function coverageFromDetail(detail: string | null | undefined) {
  const match = detail?.match(/([0-9]+(?:\.[0-9]+)?)%/);
  return match?.[1] ? Number(match[1]) : null;
}

function Sensor({ row, status }: { row: NormalizedMultimodelLiveRow | null; status: string }) {
  return (
    <article className="gods-eye-sensor" data-status={status}>
      <div className="gods-eye-sensor__top">
        <strong>{row ? providerLabel(row.provider) : "UNOBSERVED"}</strong>
        <Tag tone={tone(status)}>{status === "NOT_CONNECTED" ? "NOT CONNECTED" : status}</Tag>
      </div>
      <div className="gods-eye-sensor__direction">{directionalLabel(row?.direction_score ?? null)}</div>
      <div className="gods-eye-sensor__meta">
        <span>{row?.confidencePoints == null ? "Confidence not observed" : `${row.confidencePoints.toFixed(0)}% confidence`}</span>
        <span>{row ? `${row.model_version} · ${row.horizon}` : "No fresh evidence"}</span>
      </div>
    </article>
  );
}

function EmptySensor({ provider, status, detail }: { provider: string; status: string; detail: string }) {
  return (
    <article className="gods-eye-sensor" data-status={status}>
      <div className="gods-eye-sensor__top">
        <strong>{provider}</strong>
        <Tag tone={tone(status)}>{status === "NOT_CONNECTED" ? "NOT CONNECTED" : status}</Tag>
      </div>
      <div className="gods-eye-sensor__direction is-empty">UNAVAILABLE</div>
      <div className="gods-eye-sensor__meta">
        <span>No fresh observation</span>
        <span>{detail}</span>
      </div>
    </article>
  );
}

function GodsEyePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [symbol, setSymbol] = useState("BTC");
  const health = useDataHealth();
  const models = useMultimodelLive(symbol);
  const context =
    health.rows.find((row) => row.dataset === "context" && row.instrument_id === symbol) ?? null;
  const contextStatus =
    context?.effectiveStatus ?? (health.transport === "DEGRADED" ? "DEGRADED" : "PENDING");
  const contextCoverage = coverageFromDetail(context?.detail);
  const fingptStatus = models.providerStatuses.FINGPT;
  const fingptDetail = models.fingpt
    ? `${models.fingpt.model_version} · ${models.fingpt.horizon}`
    : fingptStatus === "NOT_CONNECTED"
      ? (ru ? "Production inference endpoint не подключён" : "Production inference endpoint not connected")
      : (ru ? "Нет свежего FinGPT evidence" : "No fresh FinGPT evidence");

  const metrics = consensusMetrics(models.active);
  const consensusLabel = models.providerCount < 2 ? "INSUFFICIENT" : directionalLabel(metrics.score, true);
  const consensusValue = metrics.score == null ? "UNOBSERVED" : `${metrics.score >= 0 ? "+" : ""}${metrics.score.toFixed(3)}`;

  return (
    <div className="gods-eye-page">
      <section className="gods-eye-cockpit" data-consensus={consensusLabel}>
        <div className="gods-eye-cockpit__header">
          <div>
            <div className="veto-kicker">VETO / GOD’S EYE</div>
            <h1>{ru ? "Контекст. Модели. Консенсус." : "Context. Models. Consensus."}</h1>
          </div>
          <div className="gods-eye-selector">
            <span>{ru ? "MULTIMODEL UNIVERSE" : "MULTIMODEL UNIVERSE"}</span>
            <select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
              {PRODUCTION_DECISION_SYMBOLS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <small>{models.instrumentId}</small>
          </div>
        </div>

        <div className="gods-eye-consensus">
          <div className="gods-eye-consensus__verdict">
            <span>{ru ? "КОНСЕНСУС" : "CONSENSUS"}</span>
            <div>{consensusLabel}</div>
            <small>{consensusValue} · {models.agreement} agreement · {models.providerCount} fresh provider(s)</small>
          </div>
          <div className="gods-eye-consensus__metrics">
            <div>
              <span>{ru ? "РАЗНОГЛАСИЕ" : "DISAGREEMENT"}</span>
              <strong>{metrics.disagreement == null ? "—" : Math.round(metrics.disagreement)}</strong>
              <small>{metrics.disagreement == null ? "not observed" : "/100"}</small>
            </div>
            <div>
              <span>{ru ? "НЕОПРЕДЕЛЁННОСТЬ" : "UNCERTAINTY"}</span>
              <strong>{metrics.uncertainty == null ? "—" : Math.round(metrics.uncertainty)}</strong>
              <small>{metrics.uncertainty == null ? "not observed" : "/100"}</small>
            </div>
            <div>
              <span>{ru ? "КОНТЕКСТ" : "CONTEXT"}</span>
              <strong>{contextCoverage == null ? "—" : Math.round(contextCoverage)}</strong>
              <small>{contextCoverage == null ? "not observed" : "% coverage"}</small>
            </div>
          </div>
        </div>

        <div className="gods-eye-context-strip">
          <div>
            <RadioTower />
            <span>Institutional Context</span>
            <Tag tone={tone(contextStatus)}>{contextStatus}</Tag>
          </div>
          <p>{context?.detail ?? (ru ? "Ожидание canonical context health" : "Waiting for canonical context health")}</p>
        </div>

        <div className="gods-eye-sensors">
          {models.vetoCore ? (
            <Sensor row={models.vetoCore} status={models.providerStatuses.VETO_CORE} />
          ) : (
            <EmptySensor provider="VETO CORE" status={models.providerStatuses.VETO_CORE} detail="No fresh core evidence" />
          )}
          {models.kronos ? (
            <Sensor row={models.kronos} status={models.providerStatuses.KRONOS} />
          ) : (
            <EmptySensor provider="KRONOS" status={models.providerStatuses.KRONOS} detail="Awaiting Kronos producer" />
          )}
          {models.fingpt ? (
            <Sensor row={models.fingpt} status={fingptStatus} />
          ) : (
            <EmptySensor provider="FinGPT" status={fingptStatus} detail={fingptDetail} />
          )}
        </div>
      </section>

      <details className="gods-eye-detail">
        <summary>
          <div>
            <Eye />
            <span>{ru ? "Raw model evidence" : "Raw model evidence"}</span>
            <Tag tone={tone(models.transport)}>{models.transport}</Tag>
          </div>
          <ChevronDown />
        </summary>
        <div className="gods-eye-detail__body">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-hairline text-left">
                  {["Provider", "State", "Signal", "Direction", "Confidence", "Uncertainty", "Observed"].map((label) => (
                    <th key={label} className="label-xs px-4 py-3 font-normal">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {models.rows.length ? (
                  models.rows.map((row) => (
                    <tr key={`${row.provider}-${row.observed_at}`} className="border-b border-hairline last:border-0">
                      <td className="px-4 py-3 font-semibold">{providerLabel(row.provider)}</td>
                      <td className="px-4 py-3"><Tag tone={tone(row.fresh ? "LIVE" : "STALE")}>{row.fresh ? "LIVE" : "STALE"}</Tag></td>
                      <td className="px-4 py-3">{row.signal_name}</td>
                      <td className="num px-4 py-3">{directionalLabel(row.direction_score)}</td>
                      <td className="num px-4 py-3">{row.confidencePoints == null ? "UNOBSERVED" : `${row.confidencePoints.toFixed(1)}%`}</td>
                      <td className="num px-4 py-3">{row.uncertainty == null ? "UNOBSERVED" : row.uncertainty.toFixed(3)}</td>
                      <td className="num px-4 py-3 text-xs text-muted-foreground">{new Date(row.observed_at).toLocaleTimeString()}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-xs text-muted-foreground">
                      <strong className="text-foreground">NO MODEL EVIDENCE YET</strong> · {ru
                        ? "Producer evidence отсутствует; это не нулевой сигнал."
                        : "Producer evidence is absent; this is not a zero signal."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </details>

      <details className="gods-eye-detail">
        <summary>
          <div>
            <BrainCircuit />
            <span>{ru ? "Как считается и что это не значит" : "Methodology & authority boundary"}</span>
          </div>
          <ChevronDown />
        </summary>
        <div className="gods-eye-methodology">
          <div><RadioTower /><p><b>Context</b> · macro, positioning, flows and verified events stay separate from model votes.</p></div>
          <div><BrainCircuit /><p><b>Models</b> · independent research sensors have no decision or execution authority.</p></div>
          <div><ShieldCheck /><p><b>Consensus</b> · requires at least two fresh directional providers; stale/unconnected sensors are excluded.</p></div>
          <div><TriangleAlert /><p><b>Disagreement</b> · mean pairwise distance between fresh direction scores, normalized to 0–100. It is descriptive only.</p></div>
        </div>
      </details>
    </div>
  );
}
