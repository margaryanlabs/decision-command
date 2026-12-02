export type BehaviorEventType = "WIN" | "LOSS" | "OPEN" | "CLOSE" | "SIZE_CHANGE" | "LEVERAGE_CHANGE" | "STOP_MOVE";

export type BehaviorEvent = {
  id: string;
  at: string;
  symbol: string;
  type: BehaviorEventType;
  pnlUsd?: number;
  sizeUsd?: number;
  leverage?: number;
  note?: string;
};

export type BehaviorPatternKey = "REVENGE_TRADING" | "OVERTRADING" | "SIZE_ESCALATION" | "LEVERAGE_ESCALATION" | "STOP_WIDENING";

export type BehaviorPattern = {
  key: BehaviorPatternKey;
  label: string;
  score: number;
  confidence: number;
  active: boolean;
  evidence: string[];
  impact: string;
};

export type BehaviorReport = {
  score: number;
  state: "NORMAL" | "CAUTION" | "HIGH_RISK";
  patterns: BehaviorPattern[];
  timeline: BehaviorEvent[];
  recommendation: string;
};

function minutesBetween(a: string, b: string) {
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 60000;
}

export function analyzeBehavior(events: BehaviorEvent[], baseline: { medianSizeUsd: number; medianLeverage: number; maxTradesPerDay: number }): BehaviorReport {
  const sorted = [...events].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const losses = sorted.filter((event) => event.type === "LOSS");
  const opens = sorted.filter((event) => event.type === "OPEN");
  const sizeEvents = sorted.filter((event) => event.sizeUsd != null);
  const leverageEvents = sorted.filter((event) => event.leverage != null);
  const stopMoves = sorted.filter((event) => event.type === "STOP_MOVE");

  const revengeEvidence: string[] = [];
  for (const loss of losses) {
    const nextOpen = opens.find((open) => new Date(open.at).getTime() > new Date(loss.at).getTime());
    if (nextOpen && minutesBetween(loss.at, nextOpen.at) <= 15) {
      const sizeRatio = nextOpen.sizeUsd && baseline.medianSizeUsd ? nextOpen.sizeUsd / baseline.medianSizeUsd : 1;
      const leverageRatio = nextOpen.leverage && baseline.medianLeverage ? nextOpen.leverage / baseline.medianLeverage : 1;
      if (sizeRatio >= 1.3 || leverageRatio >= 1.4) {
        revengeEvidence.push(`${nextOpen.symbol} opened ${Math.round(minutesBetween(loss.at, nextOpen.at))}m after a loss with risk above baseline.`);
      }
    }
  }

  const maxSize = Math.max(0, ...sizeEvents.map((event) => event.sizeUsd ?? 0));
  const maxLeverage = Math.max(0, ...leverageEvents.map((event) => event.leverage ?? 0));
  const sizeRatio = baseline.medianSizeUsd > 0 ? maxSize / baseline.medianSizeUsd : 1;
  const leverageRatio = baseline.medianLeverage > 0 ? maxLeverage / baseline.medianLeverage : 1;

  const patterns: BehaviorPattern[] = [
    {
      key: "REVENGE_TRADING",
      label: "Revenge trading",
      score: Math.min(100, revengeEvidence.length * 34 + Math.max(0, losses.length - 1) * 12),
      confidence: revengeEvidence.length ? 87 : 38,
      active: revengeEvidence.length > 0,
      evidence: revengeEvidence.length ? revengeEvidence : ["No rapid post-loss risk escalation detected."],
      impact: "Historically associated with larger-than-baseline loss clusters.",
    },
    {
      key: "OVERTRADING",
      label: "Overtrading",
      score: Math.min(100, (opens.length / Math.max(1, baseline.maxTradesPerDay)) * 100),
      confidence: 78,
      active: opens.length >= baseline.maxTradesPerDay,
      evidence: [`${opens.length} new positions opened in the observed session.`],
      impact: "Higher trade frequency can reduce selectivity and increase fee drag.",
    },
    {
      key: "SIZE_ESCALATION",
      label: "Size escalation",
      score: Math.min(100, Math.max(0, sizeRatio - 1) * 70),
      confidence: sizeEvents.length >= 2 ? 91 : 62,
      active: sizeRatio >= 1.5,
      evidence: [`Peak size is ${(sizeRatio * 100).toFixed(0)}% of the 30-day median position size.`],
      impact: "Drawdown severity increases when conviction is expressed primarily through size.",
    },
    {
      key: "LEVERAGE_ESCALATION",
      label: "Leverage escalation",
      score: Math.min(100, Math.max(0, leverageRatio - 1) * 75),
      confidence: leverageEvents.length >= 2 ? 90 : 60,
      active: leverageRatio >= 1.6,
      evidence: [`Peak leverage is ${maxLeverage.toFixed(1)}x vs ${baseline.medianLeverage.toFixed(1)}x median.`],
      impact: "Leverage compresses decision time and raises liquidation sensitivity.",
    },
    {
      key: "STOP_WIDENING",
      label: "Stop widening",
      score: Math.min(100, stopMoves.length * 36),
      confidence: stopMoves.length ? 84 : 45,
      active: stopMoves.length >= 2,
      evidence: stopMoves.length ? stopMoves.map((event) => event.note ?? `${event.symbol} stop changed after entry.`) : ["No repeated stop widening detected."],
      impact: "Changing invalidation after entry can turn planned risk into discretionary loss expansion.",
    },
  ];

  const score = Math.round(patterns.reduce((sum, pattern) => sum + pattern.score, 0) / patterns.length);
  const state = score >= 66 ? "HIGH_RISK" : score >= 35 ? "CAUTION" : "NORMAL";
  const strongest = [...patterns].sort((a, b) => b.score - a.score)[0]!;

  return {
    score,
    state,
    patterns,
    timeline: [...sorted].reverse(),
    recommendation: strongest.active
      ? `Reduce discretionary risk until ${strongest.label.toLowerCase()} returns toward baseline.`
      : "Current behavior remains close to the established execution baseline.",
  };
}
