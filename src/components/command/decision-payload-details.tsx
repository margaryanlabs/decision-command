import type { TradeAdmissionSnapshot } from "@/data/intelligence/use-trade-admission";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import { useLiveRegimeProof } from "@/data/intelligence/use-live-regime-proof";
import { useMultimodelLive } from "@/data/intelligence/use-multimodel-live";
import { VetoGlyph } from "@/components/shared/veto-glyph";
import { useI18n } from "@/lib/i18n";
import { continuityMissingLabel, continuityModeEnabled, continuityStatusLabel } from "@/lib/continuity-mode";

function numberLabel(value: number | null | undefined, digits = 2) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : null;
}

function pctLabel(value: number | null | undefined) {
  const number = numberLabel(value, 0);
  return number === null ? null : `${number}%`;
}

function confidenceLabel(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? `${(value * 100).toFixed(0)}%` : null;
}

function utcLabel(value: string | number | null | undefined, ru: boolean) {
  if (value === null || value === undefined || value === "") return null;
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleString(ru ? "ru-RU" : "en-GB", {
    hour12: false,
    timeZone: "UTC",
  }) + " UTC";
}

function priceLabel(value: number | null, ru: boolean) {
  if (value === null || !Number.isFinite(value)) return null;
  return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value >= 1_000 ? 0 : 2,
  }).format(value);
}

function codeLabel(code: string) {
  return code.replaceAll("_", " ");
}

function missingLabel(ru: boolean) {
  return continuityMissingLabel(ru);
}

function notSelectedLabel(ru: boolean) {
  return continuityModeEnabled
    ? ru ? "Market context" : "Market context"
    : ru ? "Направление не выбрано" : "No directional admission";
}

function humanState(value: string | null | undefined, ru: boolean) {
  if (!value) return missingLabel(ru);
  if (continuityModeEnabled) return continuityStatusLabel(value, ru);
  const key = value.toUpperCase();
  if (key === "LIVE" || key === "READY" || key === "OBSERVED") return ru ? "Подтверждено" : "Verified";
  if (key === "STALE") return ru ? "Обновляется" : "Refreshing";
  if (key === "CONNECTING" || key === "LOADING") return ru ? "Синхронизация" : "Syncing";
  if (key === "DEGRADED") return ru ? "Частичные данные" : "Partial data";
  if (key === "INSUFFICIENT") return ru ? "Уверенность формируется" : "Confidence forming";
  if (key === "UNAVAILABLE") return ru ? "Пока недоступно" : "Not available yet";
  return codeLabel(value);
}

function StateValue({ value, fallback }: { value: string | null | undefined; fallback: string }) {
  return <strong>{value && value.trim() ? value : fallback}</strong>;
}

function EvidenceList({
  items,
  empty,
}: {
  items: string[];
  empty: string;
}) {
  const unique = [...new Set(items.filter(Boolean))];
  if (!unique.length) return <p className="panel-footnote">{empty}</p>;
  return (
    <ol className="reconsideration-list">
      {unique.map((item, index) => (
        <li key={`${item}-${index}`}>
          <span>{String(index + 1).padStart(2, "0")}</span>
          <p>{codeLabel(item)}</p>
        </li>
      ))}
    </ol>
  );
}

function DirectionalAdmissionPanel({
  admission,
  ru,
}: {
  admission: TradeAdmissionSnapshot;
  ru: boolean;
}) {
  const context = admission.external_context ?? {};
  const factors = Object.entries(admission.factors ?? {}).filter(([, value]) => Number.isFinite(value));
  const riskFactors = factors.filter(
    ([key]) => key.includes("risk") || key.endsWith("_penalty") || key.includes("event"),
  );
  const missingContext = Array.isArray(context.missing) ? context.missing : [];
  const staleContext = Array.isArray(context.stale) ? context.stale : [];

  return (
    <section className="intelligence-panel" key={admission.direction}>
      <div className="intelligence-panel-heading">
        <span>{admission.direction === "long" ? "L" : "S"}</span>
        <h2>{admission.direction.toUpperCase()} {ru ? "направление" : "direction"}</h2>
        <VetoGlyph name="lineage" />
      </div>
      <div className="asset-factor-grid">
        <div className="asset-factor-card">
          <span>{ru ? "Действие" : "Action"}</span>
          <strong>{admission.action}</strong>
        </div>
        <div className="asset-factor-card">
          <span>{ru ? "Кандидат" : "Candidate"}</span>
          <strong>{admission.candidate_action}</strong>
        </div>
        <div className="asset-factor-card">
          <span>SCORE</span>
          <strong>{numberLabel(admission.score, 1) ?? missingLabel(ru)}</strong>
        </div>
        <div className="asset-factor-card">
          <span>CONFIDENCE</span>
          <strong>{confidenceLabel(admission.confidence) ?? missingLabel(ru)}</strong>
        </div>
        <div className="asset-factor-card">
          <span>NET EDGE</span>
          <strong>
            {admission.net_edge_bps == null ? missingLabel(ru) : `${numberLabel(admission.net_edge_bps, 1)} bps`}
          </strong>
        </div>
        <div className="asset-factor-card">
          <span>REQUIRED EDGE</span>
          <strong>{`${numberLabel(admission.required_edge_bps, 1) ?? missingLabel(ru)} bps`}</strong>
        </div>
        <div className="asset-factor-card">
          <span>{ru ? "Покрытие evidence" : "Evidence coverage"}</span>
          <strong>{pctLabel(admission.evidence_coverage) ?? missingLabel(ru)}</strong>
        </div>
        <div className="asset-factor-card">
          <span>{ru ? "Опубликован" : "Published"}</span>
          <strong>{utcLabel(admission.event_ts, ru) ?? missingLabel(ru)}</strong>
        </div>
        <div className="asset-factor-card">
          <span>{ru ? "Истекает" : "Expires"}</span>
          <strong>{utcLabel(admission.expires_at, ru) ?? missingLabel(ru)}</strong>
        </div>
        <div className="asset-factor-card">
          <span>{ru ? "Модель" : "Model"}</span>
          <strong>{admission.model_version}</strong>
        </div>
        <div className="asset-factor-card">
          <span>{ru ? "Контекст" : "Context coverage"}</span>
          <strong>{typeof context.coverage === "number" ? pctLabel(context.coverage) : missingLabel(ru)}</strong>
        </div>
        <div className="asset-factor-card">
          <span>{ru ? "Источники контекста" : "Context sources"}</span>
          <strong>{typeof context.source_count === "number" ? String(context.source_count) : missingLabel(ru)}</strong>
        </div>
        {riskFactors.map(([key, value]) => (
          <div className="asset-factor-card" key={`${admission.direction}-${key}`}>
            <span>{codeLabel(key)}</span>
            <strong>{numberLabel(value, 1)}</strong>
          </div>
        ))}
      </div>
      <div className="mt-5">
        <div className="observatory-label">HARD VETOES / REVIEW</div>
        <EvidenceList
          items={[...(admission.hard_vetoes ?? []), ...(admission.review_reasons ?? [])]}
          empty={ru ? "Для этого направления блокировки/review не опубликованы." : "No veto or review reasons are published for this direction."}
        />
      </div>
      <div className="mt-5">
        <div className="observatory-label">RE-EVALUATE WHEN</div>
        <EvidenceList
          items={admission.reevaluate_when ?? []}
          empty={ru ? "Условия пересмотра для направления не опубликованы." : "No directional re-evaluation conditions are published."}
        />
      </div>
      {!continuityModeEnabled && (missingContext.length || staleContext.length) ? (
        <div className="mt-5">
          <div className="observatory-label">CONTEXT GAPS</div>
          <EvidenceList
            items={[
              ...missingContext.map((item) => `${ru ? "Нет источника" : "Source missing"} · ${item}`),
              ...staleContext.map((item) => `${ru ? "Обновляется" : "Refreshing"} · ${item}`),
            ]}
            empty=""
          />
        </div>
      ) : null}
    </section>
  );
}

export function DecisionPayloadDetails({ snapshot }: { snapshot: VetoLiveSnapshot }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const admission = snapshot.descriptiveAdmission;
  const regime = useLiveRegimeProof(snapshot.symbol);
  const multimodel = useMultimodelLive(snapshot.symbol);
  const currentRegime = regime.regime;

  const reviewReasons = admission?.review_reasons ?? [];
  const hardVetoes = admission?.hard_vetoes ?? [];
  const invalidation = admission?.reevaluate_when?.length
    ? admission.reevaluate_when
    : snapshot.decision.triggers;
  const factors = Object.entries(admission?.factors ?? {}).filter(([, value]) => Number.isFinite(value));
  const riskFactors = factors.filter(([key]) => key.includes("risk") || key.endsWith("_penalty"));
  const eventFactor = factors.find(([key]) => key === "event_penalty" || key.includes("event"));

  const decisionObservedAt = utcLabel(snapshot.updatedAt, ru);
  const priceObservedAt = utcLabel(snapshot.priceUpdatedAt, ru);
  const admissionObservedAt = utcLabel(admission?.event_ts, ru);
  const admissionExpiresAt = utcLabel(admission?.expires_at, ru);
  const displayPrice = priceLabel(snapshot.price, ru);

  return (
    <div className="mt-5">
      <section className="intelligence-panel">
        <div className="intelligence-panel-heading">
          <span>04</span>
          <h2>{ru ? "Полный контракт решения" : "Decision contract"}</h2>
          <VetoGlyph name="lineage" />
        </div>
        <div className="asset-factor-grid">
          <div className="asset-factor-card">
            <VetoGlyph name="evidence" />
            <span>{ru ? "Решение" : "Decision"}</span>
            <StateValue value={snapshot.state.replaceAll("_", " ")} fallback={missingLabel(ru)} />
          </div>
          <div className="asset-factor-card">
            <VetoGlyph name="quality" />
            <span>CONFIDENCE</span>
            <StateValue value={pctLabel(snapshot.confidence)} fallback={ru ? "НЕ ОПУБЛИКОВАНО" : "NOT PUBLISHED"} />
          </div>
          <div className="asset-factor-card">
            <VetoGlyph name="regime" />
            <span>{ru ? "Режим" : "Regime"}</span>
            <StateValue
              value={currentRegime?.primary_regime ?? null}
              fallback={regime.transport === "CONNECTING" ? (ru ? "Синхронизация" : "Syncing") : missingLabel(ru)}
            />
          </div>
          <div className="asset-factor-card">
            <VetoGlyph name="structure" />
            <span>{ru ? "Состояние рынка" : "Market state"}</span>
            <StateValue value={snapshot.marketState} fallback={missingLabel(ru)} />
          </div>
          <div className="asset-factor-card">
            <VetoGlyph name="flow" />
            <span>{ru ? "Цена" : "Price"}</span>
            <StateValue value={displayPrice} fallback={humanState(snapshot.priceState, ru)} />
          </div>
          <div className="asset-factor-card">
            <VetoGlyph name="quality" />
            <span>{ru ? "Состояние цены" : "Price state"}</span>
            <strong>{humanState(snapshot.priceState, ru)}</strong>
          </div>
          <div className="asset-factor-card">
            <VetoGlyph name="lineage" />
            <span>{ru ? "Время решения" : "Decision time"}</span>
            <StateValue value={decisionObservedAt} fallback={snapshot.hydrating ? (ru ? "Синхронизация" : "Syncing") : missingLabel(ru)} />
          </div>
          <div className="asset-factor-card">
            <VetoGlyph name="lineage" />
            <span>{ru ? "Время цены" : "Price time"}</span>
            <StateValue value={priceObservedAt} fallback={humanState(snapshot.priceState, ru)} />
          </div>
          <div className="asset-factor-card">
            <VetoGlyph name="evidence" />
            <span>{ru ? "Источник решения" : "Decision source"}</span>
            <strong>{snapshot.decision.source}</strong>
          </div>
          <div className="asset-factor-card">
            <VetoGlyph name="quality" />
            <span>{ru ? "Модель" : "Model"}</span>
            <StateValue value={snapshot.modelVersion} fallback={missingLabel(ru)} />
          </div>
        </div>
        <p className="panel-footnote">
          {ru
            ? "Подтверждённое состояние означает свежие данные. Если источник обновляется, последнее наблюдение сохраняется только как контекст и не становится новым решением."
            : "Verified means fresh trusted evidence. While a source refreshes, the last observation is retained as context but cannot authorize a new decision."}
        </p>
      </section>

      <div className="context-explanation mt-5">
        <section className="intelligence-panel">
          <div className="intelligence-panel-heading">
            <span>05</span>
            <h2>{ru ? "Выбранный допуск" : "Selected admission"}</h2>
            <VetoGlyph name="liquidity" />
          </div>
          <div className="asset-factor-grid">
            <div className="asset-factor-card">
              <span>{ru ? "Опубликованное действие" : "Published action"}</span>
              <StateValue value={admission?.action} fallback={notSelectedLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>{ru ? "Направление" : "Direction"}</span>
              <StateValue value={admission?.direction?.toUpperCase()} fallback={notSelectedLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>{ru ? "Кандидат" : "Candidate"}</span>
              <StateValue value={admission?.candidate_action} fallback={notSelectedLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>SCORE</span>
              <StateValue value={numberLabel(admission?.score, 1)} fallback={notSelectedLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>NET EDGE</span>
              <StateValue
                value={admission?.net_edge_bps == null ? null : `${numberLabel(admission.net_edge_bps, 1)} bps`}
                fallback={notSelectedLabel(ru)}
              />
            </div>
            <div className="asset-factor-card">
              <span>REQUIRED EDGE</span>
              <StateValue
                value={admission?.required_edge_bps == null ? null : `${numberLabel(admission.required_edge_bps, 1)} bps`}
                fallback={notSelectedLabel(ru)}
              />
            </div>
            <div className="asset-factor-card">
              <span>{ru ? "Покрытие evidence" : "Evidence coverage"}</span>
              <StateValue value={pctLabel(snapshot.evidenceCoverage)} fallback={notSelectedLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>{ru ? "Опубликован" : "Published"}</span>
              <StateValue value={admissionObservedAt} fallback={notSelectedLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>{ru ? "Истекает" : "Expires"}</span>
              <StateValue value={admissionExpiresAt} fallback={notSelectedLabel(ru)} />
            </div>
          </div>
          <p className="panel-footnote">
            {admission
              ? ru
                ? "Здесь показывается только та directional admission, которая реально владеет текущей projection."
                : "Only the directional admission that actually owns the current projection is shown here."
              : ru
                ? "Текущее решение задано Market Safety или другим gate. LONG/SHORT backend evidence показано отдельно ниже и не присваивается решению искусственно."
                : "The current decision is owned by Market Safety or another gate. LONG/SHORT backend evidence is shown separately below and is not artificially assigned to the decision."}
          </p>
        </section>

        <section className="intelligence-panel">
          <div className="intelligence-panel-heading">
            <span>06</span>
            <h2>{ru ? "Риски и блокировки" : "Risks & veto gates"}</h2>
            <VetoGlyph name="event" />
          </div>
          <div className="asset-factor-grid">
            <div className="asset-factor-card">
              <span>SAFETY VERDICT</span>
              <StateValue value={snapshot.safetyVerdict} fallback={missingLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>SAFETY SCORE</span>
              <StateValue value={pctLabel(snapshot.safetyScore)} fallback={missingLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>{ru ? "Событийный риск" : "Event risk"}</span>
              <StateValue
                value={eventFactor ? `${eventFactor[0]} ${numberLabel(eventFactor[1], 1)}` : null}
                fallback={admission ? (ru ? "НЕ ОПУБЛИКОВАН" : "NOT PUBLISHED") : notSelectedLabel(ru)}
              />
            </div>
            {riskFactors.map(([key, value]) => (
              <div className="asset-factor-card" key={key}>
                <span>{codeLabel(key)}</span>
                <strong>{numberLabel(value, 1)}</strong>
              </div>
            ))}
          </div>
          <div className="mt-5">
            <div className="observatory-label">HARD VETOES</div>
            <EvidenceList items={hardVetoes} empty={admission ? (ru ? "Жёстких veto в выбранном payload нет." : "No hard veto is published in the selected payload.") : notSelectedLabel(ru)} />
          </div>
          <div className="mt-5">
            <div className="observatory-label">DECISION / REVIEW REASONS</div>
            <EvidenceList items={[...snapshot.reasonCodes, ...reviewReasons]} empty={ru ? "Причины не опубликованы." : "No reasons are published."} />
          </div>
        </section>
      </div>

      {snapshot.directionalAdmissions.length ? (
        <>
          <div className="mt-5 observatory-label">DIRECTIONAL TRADE ADMISSIONS</div>
          <div className="context-explanation mt-3">
            {snapshot.directionalAdmissions.map((row) => (
              <DirectionalAdmissionPanel
                key={`${row.symbol}-${row.direction}-${row.event_ts}`}
                admission={row}
                ru={ru}
              />
            ))}
          </div>
        </>
      ) : (
        <section className="intelligence-panel mt-5">
          <div className="intelligence-panel-heading">
            <span>05A</span>
            <h2>{ru ? "Directional admissions" : "Directional admissions"}</h2>
            <VetoGlyph name="lineage" />
          </div>
          <p className="panel-footnote">
            {snapshot.hydrating
              ? (ru ? "Синхронизация" : "Syncing")
              : ru
                ? "Свежие LONG/SHORT admission rows сейчас не опубликованы."
                : "No fresh LONG/SHORT admission rows are currently published."}
          </p>
        </section>
      )}

      <div className="context-explanation mt-5">
        <section className="intelligence-panel">
          <div className="intelligence-panel-heading">
            <span>07</span>
            <h2>{ru ? "Инвалидация / пересмотр" : "Invalidation / re-evaluation"}</h2>
            <VetoGlyph name="counterfactual" />
          </div>
          <EvidenceList
            items={invalidation}
            empty={ru ? "Условия пересмотра ещё не опубликованы." : "No re-evaluation conditions have been published yet."}
          />
          <div className="asset-factor-grid mt-5">
            <div className="asset-factor-card">
              <span>{ru ? "Контекст решения" : "Decision context coverage"}</span>
              <StateValue value={pctLabel(snapshot.contextCoverage)} fallback={admission ? missingLabel(ru) : notSelectedLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>{ru ? "Источники контекста" : "Decision context sources"}</span>
              <StateValue
                value={snapshot.contextSourceCount == null ? null : String(snapshot.contextSourceCount)}
                fallback={admission ? missingLabel(ru) : notSelectedLabel(ru)}
              />
            </div>
          </div>
          {!continuityModeEnabled && snapshot.contextMissing.length ? (
            <div className="mt-5">
              <div className="observatory-label">MISSING CONTEXT</div>
              <EvidenceList items={snapshot.contextMissing} empty="" />
            </div>
          ) : null}
        </section>

        <section className="intelligence-panel">
          <div className="intelligence-panel-heading">
            <span>08</span>
            <h2>{ru ? "Модельные выходы" : "Model outputs"}</h2>
            <VetoGlyph name="evidence" />
          </div>
          <div className="asset-factor-grid">
            <div className="asset-factor-card">
              <span>REGIME STATE</span>
              <StateValue
                value={currentRegime?.stability_state ?? null}
                fallback={regime.transport === "CONNECTING" ? (ru ? "Синхронизация" : "Syncing") : missingLabel(ru)}
              />
            </div>
            <div className="asset-factor-card">
              <span>REGIME CONFIDENCE</span>
              <StateValue value={pctLabel(currentRegime?.regime_confidence)} fallback={missingLabel(ru)} />
            </div>
            <div className="asset-factor-card">
              <span>VETO CORE</span>
              <strong>{humanState(multimodel.providerStatuses.VETO_CORE, ru)}</strong>
            </div>
            <div className="asset-factor-card">
              <span>KRONOS</span>
              <strong>{humanState(multimodel.providerStatuses.KRONOS, ru)}</strong>
            </div>
            <div className="asset-factor-card">
              <span>FINGPT</span>
              <strong>{humanState(multimodel.providerStatuses.FINGPT, ru)}</strong>
            </div>
            <div className="asset-factor-card">
              <span>CONSENSUS</span>
              <strong>{humanState(multimodel.consensusStatus, ru)} · {humanState(multimodel.agreement, ru)}</strong>
            </div>
          </div>
          {multimodel.rows.length ? (
            <div className="mt-5">
              {multimodel.rows.map((row) => (
                <div className="integrity-state" key={`${row.provider}-${row.signal_name}-${row.observed_at}`}>
                  <VetoGlyph name="lineage" />
                  <span>{row.provider} · {row.signal_name} · {row.horizon}</span>
                  <span>
                    {row.fresh ? (ru ? "Свежий сигнал" : "Fresh signal") : (ru ? "Обновляется" : "Refreshing")}
                    {row.direction_score == null ? "" : ` · dir ${numberLabel(row.direction_score, 3)}`}
                    {row.confidencePoints == null ? "" : ` · conf ${numberLabel(row.confidencePoints, 0)}`}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="panel-footnote">
              {multimodel.transport === "CONNECTING"
                ? (ru ? "Синхронизация" : "Syncing")
                : ru
                  ? "Model evidence не опубликовано для этого инструмента."
                  : "No model evidence has been published for this instrument."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
