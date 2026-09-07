import { DatabaseZap } from "lucide-react";
import { Panel, Tag } from "@/components/shared/primitives";
import { useDataHealth, type DataHealthStatus } from "@/data/intelligence/use-data-health";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { useI18n } from "@/lib/i18n";

const DATASETS = [
  { id: "market", en: "Market", ru: "Рынок" },
  { id: "features", en: "Features", ru: "Факторы" },
  { id: "regime", en: "Regime", ru: "Режим" },
  { id: "decision", en: "Decision", ru: "Решение" },
  { id: "history", en: "History", ru: "История" },
  { id: "context", en: "Context", ru: "Контекст" },
] as const;

type MatrixStatus = DataHealthStatus | "MISSING";

function statusTone(status: MatrixStatus) {
  if (status === "LIVE") return "pos" as const;
  if (status === "PENDING") return "info" as const;
  if (status === "DEGRADED") return "warn" as const;
  return "neg" as const;
}

function ageLabel(observedAt: string | null) {
  if (!observedAt) return "no timestamp";
  const observed = Date.parse(observedAt);
  if (!Number.isFinite(observed)) return "invalid time";
  const seconds = Math.max(0, Math.round((Date.now() - observed) / 1_000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3_600) return `${(seconds / 60).toFixed(1)}m`;
  return `${(seconds / 3_600).toFixed(1)}h`;
}

export function DataPlaneMatrix() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const health = useDataHealth();
  const expectedCells = PRODUCTION_DECISION_SYMBOLS.length * DATASETS.length;
  const cellRows = health.rows.filter(
    (row) =>
      PRODUCTION_DECISION_SYMBOLS.includes(row.instrument_id.toUpperCase() as (typeof PRODUCTION_DECISION_SYMBOLS)[number]) &&
      DATASETS.some((dataset) => dataset.id === row.dataset),
  );
  const liveCells = cellRows.filter((row) => row.effectiveStatus === "LIVE").length;
  const matrixStatus: MatrixStatus =
    health.transport !== "LIVE"
      ? "UNAVAILABLE"
      : liveCells === expectedCells
        ? "LIVE"
        : cellRows.some((row) => row.effectiveStatus === "DEGRADED" || row.effectiveStatus === "UNAVAILABLE")
          ? "DEGRADED"
          : "PENDING";

  return (
    <Panel
      title={ru ? "Data Plane Matrix" : "Data Plane Matrix"}
      subtitle={
        ru
          ? "Каждый production-инструмент × каждый канонический слой. Пустая ячейка означает MISSING, а не нулевой сигнал."
          : "Every production instrument × every canonical layer. An empty cell means MISSING, never a zero signal."
      }
      action={
        <div className="flex items-center gap-2">
          <DatabaseZap className="size-4 text-primary" />
          <Tag tone={statusTone(matrixStatus)}>{liveCells}/{expectedCells} LIVE</Tag>
        </div>
      }
      bodyClassName="p-0"
    >
      {health.transport !== "LIVE" ? (
        <div className="p-5 text-xs leading-5 text-muted-foreground">
          <div className="flex items-center gap-2">
            <Tag tone={health.transport === "CONNECTING" ? "info" : "neg"}>{health.transport}</Tag>
            <span className="font-semibold text-foreground">veto_data_health_latest</span>
          </div>
          <p className="mt-2">
            {health.error ?? (ru ? "Матрица ждёт persisted data-health evidence." : "Matrix is waiting for persisted data-health evidence.")}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-xs">
            <thead>
              <tr className="border-b border-hairline text-left">
                <th className="label-xs px-4 py-3 font-normal">{ru ? "Актив" : "Asset"}</th>
                {DATASETS.map((dataset) => (
                  <th key={dataset.id} className="label-xs px-3 py-3 font-normal">
                    {ru ? dataset.ru : dataset.en}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PRODUCTION_DECISION_SYMBOLS.map((symbol) => (
                <tr key={symbol} className="border-b border-hairline last:border-0">
                  <td className="px-4 py-3 font-mono font-semibold text-foreground">{symbol}</td>
                  {DATASETS.map((dataset) => {
                    const row = health.rows.find(
                      (item) => item.instrument_id.toUpperCase() === symbol && item.dataset === dataset.id,
                    );
                    const status: MatrixStatus = row?.effectiveStatus ?? "MISSING";
                    const detail = row
                      ? [row.source, row.detail, `observed ${ageLabel(row.observed_at)} ago`].filter(Boolean).join(" · ")
                      : ru
                        ? "Persisted health row отсутствует"
                        : "Persisted health row is absent";
                    return (
                      <td key={dataset.id} className="px-3 py-3" title={detail}>
                        <div className="flex min-w-[96px] flex-col items-start gap-1.5">
                          <Tag tone={statusTone(status)}>{status}</Tag>
                          <span className="font-mono text-[9px] text-muted-foreground">
                            {row ? ageLabel(row.observed_at) : "—"}
                          </span>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-4 py-3 text-[10px] text-muted-foreground">
            <span>
              {ru
                ? `${liveCells} из ${expectedCells} ожидаемых canonical data cells подтверждены LIVE.`
                : `${liveCells} of ${expectedCells} expected canonical data cells are confirmed LIVE.`}
            </span>
            <span>{ru ? "Наведи на ячейку → источник и detail" : "Hover a cell → source and detail"}</span>
          </div>
        </div>
      )}
    </Panel>
  );
}
