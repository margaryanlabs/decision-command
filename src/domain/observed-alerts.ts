import type { LedgerSummary } from "@/domain/consolidated-ledger";
import type { ConsolidatedRiskSnapshot } from "@/domain/consolidated-risk";
import type { AggregatedAssetExposure, VenueOutageImpact } from "@/domain/cross-venue-risk";
import type { VenueRoutingDecision } from "@/domain/venue-routing";

export type VetoAlert = {
  id: string;
  severity: "info" | "warn" | "critical";
  title: string;
  reason: string;
  action: string;
  source: "PORTFOLIO" | "INFRA" | "ROUTING" | "LEDGER";
};

export function buildObservedAlerts(input: {
  risk: ConsolidatedRiskSnapshot;
  assets: AggregatedAssetExposure[];
  outages: VenueOutageImpact[];
  routing: VenueRoutingDecision;
  ledger: LedgerSummary;
  ru?: boolean;
}): VetoAlert[] {
  const { risk, assets, outages, routing, ledger, ru = false } = input;
  const alerts: VetoAlert[] = [];

  const duplicates = assets.filter((asset) => asset.sameDirectionDuplicate);
  for (const asset of duplicates.slice(0, 3)) {
    alerts.push({
      id: `duplicate:${asset.symbol}`,
      severity: asset.grossUsd > Math.max(1, risk.equityUsd) ? "critical" : "warn",
      title: ru ? `${asset.symbol}: дублированный directional risk` : `${asset.symbol}: duplicated directional risk`,
      reason: ru
        ? `Одинаковая направленность распределена по ${asset.venues.length} площадкам. Gross ${Math.round(asset.grossUsd).toLocaleString()} USD.`
        : `Same-direction exposure is spread across ${asset.venues.length} venues. Gross $${Math.round(asset.grossUsd).toLocaleString()}.`,
      action: ru ? "Оценивайте позиции как один общий риск-объект перед увеличением экспозиции." : "Treat the positions as one risk object before adding exposure.",
      source: "PORTFOLIO",
    });
  }

  const worstOutage = outages[0];
  if (worstOutage && worstOutage.trappedExposurePct >= 20) {
    alerts.push({
      id: `outage:${worstOutage.venue}`,
      severity: worstOutage.trappedExposurePct >= 50 ? "critical" : "warn",
      title: ru ? `${worstOutage.venue}: инфраструктурная концентрация` : `${worstOutage.venue}: infrastructure concentration`,
      reason: ru
        ? `Недоступность площадки затронет ${worstOutage.trappedExposurePct.toFixed(0)}% текущего gross exposure.`
        : `A venue outage would affect ${worstOutage.trappedExposurePct.toFixed(0)}% of current gross exposure.`,
      action: ru ? "Не наращивайте зависимость от этой площадки без резервного маршрута." : "Avoid increasing dependency without a viable backup route.",
      source: "INFRA",
    });
  }

  if (routing.degraded) {
    alerts.push({
      id: `routing:${routing.symbol}`,
      severity: routing.ranked.length < 2 ? "critical" : "warn",
      title: ru ? `${routing.symbol}: routing confidence снижена` : `${routing.symbol}: routing confidence reduced`,
      reason: ru ? "Недостаточно независимых здоровых котировок или лучший venue score слишком низкий." : "Too few independent healthy quotes or the best venue score is too low.",
      action: ru ? "Не используйте один источник цены как единственную истину." : "Do not rely on a single venue quote as the source of truth.",
      source: "ROUTING",
    });
  }

  if (risk.marginUtilizationPct >= 50) {
    alerts.push({
      id: "margin-utilization",
      severity: risk.marginUtilizationPct >= 70 ? "critical" : "warn",
      title: ru ? "Высокое использование маржи" : "High margin utilization",
      reason: ru ? `${risk.marginUtilizationPct.toFixed(1)}% consolidated equity используется как margin.` : `${risk.marginUtilizationPct.toFixed(1)}% of consolidated equity is committed as margin.`,
      action: ru ? "Проверьте liquidation distance и свободный collateral до нового решения." : "Review liquidation distance and free collateral before the next decision.",
      source: "PORTFOLIO",
    });
  }

  if (ledger.feesUsd > 0 && Math.abs(ledger.netPnlUsd) > 0) {
    const drag = ledger.feesUsd / Math.max(1, Math.abs(ledger.realizedPnlUsd) + Math.abs(ledger.fundingUsd)) * 100;
    if (drag >= 15) {
      alerts.push({
        id: "fee-drag",
        severity: drag >= 30 ? "warn" : "info",
        title: ru ? "Комиссии заметно влияют на результат" : "Fees are materially affecting outcomes",
        reason: ru ? `Fee load составляет примерно ${drag.toFixed(0)}% от наблюдаемого gross outcome base.` : `Fee load is roughly ${drag.toFixed(0)}% of the observed gross outcome base.`,
        action: ru ? "Сравните turnover и качество исполнения между площадками." : "Compare turnover and execution quality across venues.",
        source: "LEDGER",
      });
    }
  }

  if (!alerts.length) {
    alerts.push({
      id: "system-normal",
      severity: "info",
      title: ru ? "Материальных VETO-alerts не обнаружено" : "No material VETO alerts detected",
      reason: ru ? "Текущие наблюдаемые portfolio, venue и routing ограничения находятся ниже alert thresholds." : "Observed portfolio, venue and routing constraints are below alert thresholds.",
      action: ru ? "Продолжайте review-first процесс перед любым новым риском." : "Continue the review-first process before adding new risk.",
      source: "PORTFOLIO",
    });
  }

  const weight = { critical: 3, warn: 2, info: 1 } as const;
  return alerts.sort((a, b) => weight[b.severity] - weight[a.severity]);
}
