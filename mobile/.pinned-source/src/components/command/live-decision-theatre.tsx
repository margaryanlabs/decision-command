import { useEffect, useRef, useState } from "react";
import {
  Activity,
  BrainCircuit,
  CircleDot,
  DatabaseZap,
  Gauge,
  RadioTower,
  ShieldCheck,
} from "lucide-react";
import { EvidenceBadge } from "@/components/shared/evidence-badge";
import { DecisionReplay } from "@/components/command/decision-replay";
import type { ReplaySnapshot } from "@/domain/decision-replay";
import { useMarketSafety } from "@/data/intelligence/use-market-safety";
import { useMultimodelLive } from "@/data/intelligence/use-multimodel-live";
import { useVetoLive } from "@/data/intelligence/use-veto-live";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useActiveAsset } from "@/lib/active-asset-context";
import { useI18n } from "@/lib/i18n";
import "./live-decision-theatre.css";

type TheatreKind = "market" | "evidence" | "model" | "risk" | "decision";
type TheatreEvent = {
  id: string;
  at: number;
  kind: TheatreKind;
  title: string;
  detail: string;
  live: boolean;
  before: ReplaySnapshot | null;
  after: ReplaySnapshot;
};

type PreviousObservation = {
  symbol: string;
  priceObservedAt: number | null;
  price: number | null;
  fundingRate: number | null;
  consensusObservedAt: string | null;
  consensusDirection: number | null;
  providerCount: number;
  safetyObservedAt: string | null;
  safetyScore: number | null;
  safetyVerdict: string | null;
  decisionObservedAt: number;
  decisionState: string;
  confidence: number | null;
  evidenceCoverage: number | null;
  contextCoverage: number | null;
  dataStatus: string;
  modelVersion: string | null;
  netEdgeBps: number | null;
  requiredEdgeBps: number | null;
  nextTrigger: string | null;
};

const KIND_ICON = {
  market: RadioTower,
  evidence: DatabaseZap,
  model: BrainCircuit,
  risk: ShieldCheck,
  decision: Gauge,
} as const;

function timeLabel(at: number) {
  return new Date(at).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function stateLabel(state: string) {
  return state.replaceAll("_", " ");
}

function directionLabel(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "neutral / insufficient";
  if (value > 0.12) return "positive";
  if (value < -0.12) return "negative";
  return "neutral";
}

function pctMove(previous: number | null, current: number | null) {
  if (previous == null || current == null || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

function replaySnapshot(observation: PreviousObservation): ReplaySnapshot {
  return {
    symbol: observation.symbol,
    market: {
      price: observation.price,
      fundingRate: observation.fundingRate,
    },
    evidence: {
      coverage: observation.evidenceCoverage,
      contextCoverage: observation.contextCoverage,
      dataStatus: observation.dataStatus,
    },
    models: {
      consensusDirection: observation.consensusDirection,
      providerCount: observation.providerCount,
      modelVersion: observation.modelVersion,
    },
    risk: {
      safetyScore: observation.safetyScore,
      safetyVerdict: observation.safetyVerdict,
    },
    edge: {
      netEdgeBps: observation.netEdgeBps,
      requiredEdgeBps: observation.requiredEdgeBps,
    },
    decision: {
      state: observation.decisionState,
      confidence: observation.confidence,
      nextTrigger: observation.nextTrigger,
    },
  };
}

export function LiveDecisionTheatre() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol } = useActiveAsset();
  const { snapshot } = useVetoLive(symbol);
  const market = useLiveMarkets([symbol]);
  const models = useMultimodelLive(symbol);
  const safety = useMarketSafety();
  const [events, setEvents] = useState<TheatreEvent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const previous = useRef<PreviousObservation | null>(null);
  const lastMarketEventAt = useRef(0);

  const marketRow = market.bySymbol[symbol];
  const safetyRow = safety.bySymbol[symbol];
  const priceObservedAt = marketRow?.provenance?.priceObservedAt ?? marketRow?.provenance?.observedAt ?? null;
  const current: PreviousObservation = {
    symbol,
    priceObservedAt,
    price: marketRow?.price ?? null,
    fundingRate: marketRow?.fundingRate ?? null,
    consensusObservedAt: models.consensus?.observed_at ?? null,
    consensusDirection: models.consensus?.consensus_direction ?? null,
    providerCount: models.providerCount,
    safetyObservedAt: safetyRow?.event_ts ?? null,
    safetyScore: safety.trustedBySymbol[symbol] ? (safetyRow?.safety_score ?? null) : null,
    safetyVerdict: safety.trustedBySymbol[symbol]
      ? (safetyRow?.observed_verdict ?? safetyRow?.verdict ?? null)
      : null,
    decisionObservedAt: snapshot.updatedAt,
    decisionState: snapshot.state,
    confidence: snapshot.confidence,
    evidenceCoverage: snapshot.evidenceCoverage,
    contextCoverage: snapshot.contextCoverage,
    dataStatus: snapshot.dataStatus,
    modelVersion: snapshot.modelVersion,
    netEdgeBps: snapshot.descriptiveAdmission?.net_edge_bps ?? null,
    requiredEdgeBps: snapshot.descriptiveAdmission?.required_edge_bps ?? null,
    nextTrigger: snapshot.nextTrigger,
  };

  useEffect(() => {
    const before = previous.current;
    const now = Date.now();

    if (!before || before.symbol !== symbol) {
      const seeded: TheatreEvent[] = [];
      if (market.statusBySymbol[symbol] === "LIVE" && current.price != null) {
        seeded.push({
          id: `market-seed-${symbol}-${current.priceObservedAt ?? now}`,
          at: current.priceObservedAt ?? now,
          kind: "market",
          title: ru ? "Market feed подтверждён" : "Market feed verified",
          detail: ru
            ? `Свежая цена ${symbol} наблюдается через production market feed.`
            : `Fresh ${symbol} price is observed through the production market feed.`,
          live: true,
          before: null,
          after: replaySnapshot(current),
        });
      }
      if (current.providerCount > 0) {
        seeded.push({
          id: `model-seed-${symbol}-${current.consensusObservedAt ?? now}`,
          at: current.consensusObservedAt ? Date.parse(current.consensusObservedAt) : now,
          kind: "model",
          title: ru ? "Модельный evidence активен" : "Model evidence active",
          detail: ru
            ? `${current.providerCount} свежих provider(s) · consensus ${directionLabel(current.consensusDirection)}.`
            : `${current.providerCount} fresh provider(s) · consensus ${directionLabel(current.consensusDirection)}.`,
          live: true,
          before: null,
          after: replaySnapshot(current),
        });
      }
      if (current.safetyScore != null) {
        seeded.push({
          id: `risk-seed-${symbol}-${current.safetyObservedAt ?? now}`,
          at: current.safetyObservedAt ? Date.parse(current.safetyObservedAt) : now,
          kind: "risk",
          title: ru ? "Risk gate проверен" : "Risk gate verified",
          detail: `${current.safetyVerdict ?? "VERIFIED"} · ${Math.round(current.safetyScore)}/100`,
          live: true,
          before: null,
          after: replaySnapshot(current),
        });
      }
      if (snapshot.updatedAt > 0) {
        seeded.push({
          id: `decision-seed-${symbol}-${snapshot.updatedAt}`,
          at: snapshot.updatedAt,
          kind: "decision",
          title: ru ? `Решение: ${stateLabel(snapshot.state)}` : `Decision: ${stateLabel(snapshot.state)}`,
          detail: snapshot.nextTrigger
            ?? (ru ? "Следующая переоценка — при новом verified evidence." : "Next re-evaluation follows new verified evidence."),
          live: snapshot.isLive,
          before: null,
          after: replaySnapshot(current),
        });
      }
      setEvents(seeded.sort((a, b) => b.at - a.at).slice(0, 8));
      setSelectedId(null);
      previous.current = current;
      return;
    }

    const next: TheatreEvent[] = [];

    if (
      current.priceObservedAt != null &&
      current.priceObservedAt !== before.priceObservedAt &&
      current.price != null &&
      now - lastMarketEventAt.current >= 8_000
    ) {
      const move = pctMove(before.price, current.price);
      if (move == null || Math.abs(move) >= 0.03) {
        next.push({
          id: `price-${symbol}-${current.priceObservedAt}`,
          at: current.priceObservedAt,
          kind: "market",
          title: ru ? "Рынок обновился" : "Market observation updated",
          detail: move == null
            ? `${symbol} · verified price observation`
            : `${symbol} · ${move >= 0 ? "+" : ""}${move.toFixed(3)}% since prior theatre observation`,
          live: market.statusBySymbol[symbol] === "LIVE",
        before: replaySnapshot(before),
        after: replaySnapshot(current),
      });
        lastMarketEventAt.current = now;
      }
    }

    if (
      current.fundingRate != null &&
      before.fundingRate != null &&
      Math.abs(current.fundingRate - before.fundingRate) >= 0.000001
    ) {
      next.push({
        id: `funding-${symbol}-${current.priceObservedAt ?? now}`,
        at: current.priceObservedAt ?? now,
        kind: "evidence",
        title: ru ? "Funding изменился" : "Funding changed",
        detail: `${(before.fundingRate * 100).toFixed(4)}% → ${(current.fundingRate * 100).toFixed(4)}%`,
        live: market.statusBySymbol[symbol] === "LIVE",
        before: replaySnapshot(before),
        after: replaySnapshot(current),
      });
    }

    if (
      current.consensusObservedAt &&
      current.consensusObservedAt !== before.consensusObservedAt
    ) {
      const providerDelta = current.providerCount - before.providerCount;
      next.push({
        id: `consensus-${symbol}-${current.consensusObservedAt}`,
        at: Date.parse(current.consensusObservedAt),
        kind: "model",
        title: ru ? "Model consensus пересчитан" : "Model consensus recalculated",
        detail:
          `${directionLabel(before.consensusDirection)} → ${directionLabel(current.consensusDirection)}` +
          (providerDelta ? ` · providers ${providerDelta > 0 ? "+" : ""}${providerDelta}` : ""),
        live: models.consensusStatus === "LIVE",
        before: replaySnapshot(before),
        after: replaySnapshot(current),
      });
    }

    if (current.safetyObservedAt && current.safetyObservedAt !== before.safetyObservedAt) {
      const scoreDelta =
        current.safetyScore != null && before.safetyScore != null
          ? current.safetyScore - before.safetyScore
          : null;
      next.push({
        id: `safety-${symbol}-${current.safetyObservedAt}`,
        at: Date.parse(current.safetyObservedAt),
        kind: "risk",
        title: ru ? "Risk gate пересчитан" : "Risk gate recalculated",
        detail:
          `${before.safetyVerdict ?? "—"} → ${current.safetyVerdict ?? "—"}` +
          (scoreDelta == null ? "" : ` · score ${scoreDelta >= 0 ? "+" : ""}${scoreDelta.toFixed(1)}`),
        live: safety.trustedBySymbol[symbol] === true,
        before: replaySnapshot(before),
        after: replaySnapshot(current),
      });
    }

    if (
      current.decisionObservedAt > 0 &&
      current.decisionObservedAt !== before.decisionObservedAt
    ) {
      next.push({
        id: `decision-${symbol}-${current.decisionObservedAt}`,
        at: current.decisionObservedAt,
        kind: "decision",
        title:
          current.decisionState === before.decisionState
            ? (ru
                ? `Решение подтверждено: ${stateLabel(current.decisionState)}`
                : `Decision retained: ${stateLabel(current.decisionState)}`)
            : (ru
                ? `Решение изменилось: ${stateLabel(before.decisionState)} → ${stateLabel(current.decisionState)}`
                : `Decision changed: ${stateLabel(before.decisionState)} → ${stateLabel(current.decisionState)}`),
        detail: snapshot.nextTrigger
          ?? (ru ? "Новый decision observation сохранён." : "New decision observation persisted."),
        live: snapshot.isLive,
        before: replaySnapshot(before),
        after: replaySnapshot(current),
      });
    }

    if (next.length) {
      setEvents((existing) => {
        const merged = [...next, ...existing];
        const seen = new Set<string>();
        return merged
          .filter((event) => {
            if (seen.has(event.id)) return false;
            seen.add(event.id);
            return true;
          })
          .sort((a, b) => b.at - a.at)
          .slice(0, 10);
      });
    }
    previous.current = current;
  }, [
    current.consensusDirection,
    current.consensusObservedAt,
    current.decisionObservedAt,
    current.decisionState,
    current.fundingRate,
    current.price,
    current.priceObservedAt,
    current.providerCount,
    current.safetyObservedAt,
    current.safetyScore,
    current.safetyVerdict,
    market.statusBySymbol,
    models.consensusStatus,
    ru,
    safety.trustedBySymbol,
    snapshot.isLive,
    snapshot.nextTrigger,
    symbol,
  ]);

  const newest = events[0] ?? null;
  const selected = selectedId ? events.find((event) => event.id === selectedId) ?? null : null;

  return (
    <section className="veto-theatre">
      <div className="veto-theatre__head">
        <div>
          <div className="flex items-center gap-2">
            <span className="veto-theatre__beacon"><CircleDot /></span>
            <span className="veto-eyebrow">LIVE DECISION THEATRE</span>
          </div>
          <h3>{ru ? "Что реально изменилось — и что VETO сделал после этого." : "What actually changed — and what VETO did next."}</h3>
        </div>
        <EvidenceBadge
          label={newest?.live ? "LIVE EVENT STREAM" : "VERIFIED EVENTS"}
          observedAt={newest?.at ?? null}
          live={Boolean(newest?.live)}
        />
      </div>

      {events.length ? (
        <div className="veto-theatre__stream" aria-live="polite">
          {events.map((event, index) => {
            const Icon = KIND_ICON[event.kind];
            return (
              <article
                key={event.id}
                className="veto-theatre__event"
                data-kind={event.kind}
                data-newest={index === 0 ? "true" : "false"}
                data-selected={selectedId === event.id ? "true" : "false"}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedId((currentId) => currentId === event.id ? null : event.id)}
                onKeyDown={(keyboardEvent) => {
                  if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
                    keyboardEvent.preventDefault();
                    setSelectedId((currentId) => currentId === event.id ? null : event.id);
                  }
                }}
                aria-label={ru ? `Открыть Decision Replay: ${event.title}` : `Open Decision Replay: ${event.title}`}
              >
                <div className="veto-theatre__rail">
                  <span><Icon /></span>
                  <i />
                </div>
                <div className="veto-theatre__copy">
                  <div>
                    <strong>{event.title}</strong>
                    <time>{timeLabel(event.at)}</time>
                  </div>
                  <p>{event.detail}</p>
                </div>
                <span className="veto-theatre__status">{event.live ? "LIVE" : "VERIFIED"}</span>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="veto-theatre__empty">
          <Activity className="size-4" />
          <span>{ru ? "Ждём первое подтверждённое изменение." : "Waiting for the first verified change."}</span>
        </div>
      )}

      {selected ? (
        <DecisionReplay
          title={selected.title}
          at={selected.at}
          before={selected.before}
          after={selected.after}
          onClose={() => setSelectedId(null)}
        />
      ) : null}

      <p className="veto-theatre__footnote">
        {ru
          ? "Лента создаётся только из новых production observations в этой сессии. Она не генерирует события, чтобы заполнить интерфейс."
          : "The stream is created only from new production observations seen in this session. It never generates events just to fill the interface."}
      </p>
    </section>
  );
}
