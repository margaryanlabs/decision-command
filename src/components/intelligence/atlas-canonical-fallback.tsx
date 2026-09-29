import { useDataHealth } from "@/data/intelligence/use-data-health";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";
import { continuityModeEnabled } from "@/lib/continuity-mode";

export function AtlasCanonicalFallback() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const health = useDataHealth();
  const radar = useDecisionRadar();
  const contextRows = health.rows.filter((row) => row.dataset === "context");
  const liveRows = contextRows.filter((row) => row.effectiveStatus === "LIVE");

  if (!contextRows.length) return null;

  return (
    <section className="product-card">
      <header>
        <span>CANONICAL CONTEXT FALLBACK</span>
        <h2>
          {ru
            ? continuityModeEnabled ? "Проверенный контекст VETO из канонических read-models" : "Что VETO реально наблюдает, даже когда проекция карты недоступна"
            : continuityModeEnabled ? "Verified VETO context from canonical read models" : "What VETO actually observes when the rich map projection is unavailable"}
        </h2>
      </header>
      <p className="product-note">
        {ru
          ? "Это fail-closed представление canonical data health и live decision state. Координаты событий и потоки капитала здесь не синтезируются."
          : "This is a fail-closed view of canonical data health and live decision state. Event coordinates and capital flows are never synthesized here."}
      </p>

      <div className="product-metrics">
        <div>
          <small>{ru ? "Контекст LIVE" : "Context LIVE"}</small>
          <strong>{liveRows.length}/{contextRows.length}</strong>
        </div>
        <div>
          <small>{ru ? "Решения в радаре" : "Radar decisions"}</small>
          <strong>{radar.snapshots.length}</strong>
        </div>
        <div>
          <small>{ru ? "Источник" : "Source"}</small>
          <strong>{health.transport}</strong>
        </div>
      </div>

      <div className="product-table-wrap mt-4">
        <table>
          <caption className="sr-only">Canonical context availability</caption>
          <thead>
            <tr>
              <th>{ru ? "Актив" : "Asset"}</th>
              <th>{ru ? "Контекст" : "Context"}</th>
              <th>{ru ? "Решение" : "Decision"}</th>
              <th>{ru ? "Наблюдалось" : "Observed"}</th>
            </tr>
          </thead>
          <tbody>
            {contextRows.map((row) => (
              <tr key={`${row.dataset}:${row.instrument_id}`}>
                <td>{row.instrument_id}</td>
                <td>{row.effectiveStatus}</td>
                <td>{radar.bySymbol[row.instrument_id]?.state ?? (continuityModeEnabled ? "CONTEXT" : "UNAVAILABLE")}</td>
                <td>{row.observed_at ? new Date(row.observed_at).toISOString() : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
