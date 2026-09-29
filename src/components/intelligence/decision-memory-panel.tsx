import { useDecisionMemory } from "@/data/intelligence/use-decision-memory";
import { ContinuityEvidencePanel } from "@/components/system/continuity-evidence-panel";
import { continuityModeEnabled } from "@/lib/continuity-mode";
import { useI18n } from "@/lib/i18n";

function signedBps(value: number) {
  return `${value > 0 ? "+" : ""}${value.toFixed(0)} bps`;
}

export function DecisionMemoryPanel({ symbol }: { symbol: string }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { memory, transport, expired, integrityRejected, error } = useDecisionMemory(symbol);

  return (
    <section className="intelligence-panel">
      <div className="intelligence-panel-heading">
        <span>MEM</span>
        <h2>{ru ? "Память похожих решений" : "Similar decision memory"}</h2>
      </div>

      {!memory ? (
        continuityModeEnabled ? (
          <div className="mt-3">
            <ContinuityEvidencePanel
              compactMode
              title={ru ? "Память / системный контекст" : "Memory / system context"}
              subtitle={ru ? "Если точного аналога нет, показывается проверенный closed-loop контекст VETO" : "When an exact analogue is absent, verified VETO closed-loop context is shown"}
            />
          </div>
        ) : (
          <div className="product-empty">
            <strong>
              {expired
                ? ru ? "Снимок памяти устарел" : "Decision memory snapshot expired"
                : integrityRejected
                  ? ru ? "Снимок отклонён проверкой целостности" : "Decision memory failed integrity checks"
                  : ru ? "Проверенной памяти пока нет" : "No validated decision memory yet"}
            </strong>
            <p className="panel-footnote">
              {error
                ? ru ? "Публичная модель чтения сейчас недоступна." : "The public read model is currently unavailable."
                : ru
                  ? `Источник: ${transport}. VETO не подставляет синтетические исторические аналоги.`
                  : `Source: ${transport}. VETO does not synthesize historical analogues.`}
            </p>
          </div>
        )
      ) : (
        <>
          <div className="product-metrics">
            <div>
              <small>{ru ? "Выборка" : "Sample"}</small>
              <strong>{memory.sample_size}</strong>
            </div>
            <div>
              <small>{ru ? "Положительные исходы" : "Positive outcomes"}</small>
              <strong>{memory.positive_outcome_share.toFixed(0)}%</strong>
            </div>
            <div>
              <small>{ru ? "Медианный исход" : "Median outcome"}</small>
              <strong>{signedBps(memory.median_outcome_bps)}</strong>
            </div>
            <div>
              <small>{ru ? "Средняя схожесть" : "Average similarity"}</small>
              <strong>{(memory.average_similarity * 100).toFixed(0)}%</strong>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {memory.analogues.map((analogue) => (
              <div key={analogue.state_id} className="asset-factor-card">
                <span>#{analogue.rank} · {analogue.period}</span>
                <span>{(analogue.similarity * 100).toFixed(0)}% {ru ? "схожесть" : "similar"}</span>
                <strong>{signedBps(analogue.signed_outcome_bps)}</strong>
              </div>
            ))}
          </div>

          <p className="panel-footnote mt-4">
            {ru
              ? `Только описательный исторический контекст · горизонт ${memory.outcome_horizon} · не даёт права на решение, риск или исполнение.`
              : `Descriptive historical context only · ${memory.outcome_horizon} horizon · grants no decision, risk, or execution authority.`}
          </p>
        </>
      )}
    </section>
  );
}
