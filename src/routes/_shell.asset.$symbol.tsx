import { DecisionContext } from "@/components/command/decision-context";
import { DecisionPayloadDetails } from "@/components/command/decision-payload-details";
import { DecisionMemoryPanel } from "@/components/intelligence/decision-memory-panel";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import {
  ASSETS,
  ASSET_CLASSES,
  coverageLabel,
  normalizeAssetSymbol,
  type AssetDefinition,
} from "@/domain/asset-catalog";
import { AssetIdentity, AssetMark } from "@/components/shared/asset-identity";
import { VetoGlyph } from "@/components/shared/veto-glyph";
import {
  DecisionHero,
  DecisionEvidence,
  DecisionPulse,
} from "@/components/command/decision-experience";
import { useDecisionRadar, useDecisionPulse } from "@/data/intelligence/use-veto-live";
import {
  useCrossAssetContext,
  type CrossAssetContextRow,
  type CrossAssetContextState,
} from "@/data/intelligence/use-cross-asset-context";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/asset/$symbol")({
  head: ({ params }) => ({
    meta: [{ title: params.symbol.toUpperCase() + " — VETO Market Intelligence" }],
  }),
  component: AssetIntelligencePage,
});
function AssetIntelligencePage() {
  const { symbol } = Route.useParams();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const asset = ASSETS[normalizeAssetSymbol(symbol)];
  if (!asset)
    return (
      <div className="veto-observatory">
        <div className="asset-page-top">
          <Link to="/markets">
            <ArrowLeft />
            {ru ? "Все рынки" : "All markets"}
          </Link>
        </div>
        <div className="intelligence-panel">
          <h1>{ru ? "Актив не найден" : "Asset not found"}</h1>
          <p className="panel-footnote">
            {ru ? "Выберите инструмент из каталога VETO." : "Choose an instrument from the VETO catalog."}
          </p>
        </div>
      </div>
    );
  return (
    <div className="veto-observatory">
      <div className="asset-page-top">
        <Link to="/markets">
          <ArrowLeft />
          {ru ? "Все рынки" : "All markets"}
        </Link>
        <span className="observatory-label">
          {ASSET_CLASSES.find((item) => item.id === asset.assetClass)?.[ru ? "ru" : "en"]} /{" "}
          {asset.symbol}
        </span>
      </div>
      {asset.coverage === "LIVE_DECISION" ? <LiveAsset asset={asset} /> : <ContextAsset asset={asset} />}
    </div>
  );
}
function DecisionHydration({ symbol }: { symbol: string }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  return (
    <section
      className="decision-hero decision-hero--unavailable"
      aria-busy="true"
      aria-live="polite"
      aria-label={ru ? "Синхронизация решения VETO" : "Syncing VETO decision"}
    >
      <header className="decision-hero-top">
        <AssetIdentity symbol={symbol} size={42} />
        <div className="observation-state">
          <i />
          {ru ? "Синхронизация" : "Syncing"}
        </div>
      </header>
      <div className="decision-hero-body">
        <div className="decision-verdict">
          <div className="observatory-label">{ru ? "ТЕКУЩЕЕ РЕШЕНИЕ" : "CURRENT DECISION"}</div>
          <div className="decision-verdict-line">
            <span className="decision-verdict-word">{ru ? "ЗАГРУЗКА" : "LOADING"}</span>
          </div>
          <p className="decision-thesis">
            {ru
              ? "Загружаем последнее подтверждённое evidence. Отсутствие данных ещё не зафиксировано."
              : "Loading the latest trusted evidence. Data has not been declared unavailable."}
          </p>
        </div>
        <div className="decision-orbit" aria-hidden="true">
          <span className="decision-orbit-inner" />
          <span className="decision-orbit-axis" />
          <VetoGlyph name="evidence" />
          <small>VETO / SYNC</small>
        </div>
      </div>
    </section>
  );
}
function LiveAsset({ asset }: { asset: AssetDefinition }) {
  const radar = useDecisionRadar([asset.symbol]);
  const snapshot = radar.snapshots[0]!;
  const events = useDecisionPulse(radar.snapshots);
  const { locale } = useI18n();
  const ru = locale === "ru";
  const unresolvedHydration = snapshot.hydrating && snapshot.state === "UNAVAILABLE";
  return (
    <>
      <div className="decision-workspace-grid">
        {unresolvedHydration ? <DecisionHydration symbol={asset.symbol} /> : <DecisionHero snapshot={snapshot} />}
        <DecisionPulse events={events} live={snapshot.isLive} />
      </div>
      {unresolvedHydration ? null : (
        <>
          <DecisionEvidence snapshot={snapshot} />
          <DecisionPayloadDetails snapshot={snapshot} />
        </>
      )}
      <DecisionMemoryPanel symbol={snapshot.symbol} />
      <DecisionContext symbol={snapshot.symbol} />
      <div className="context-explanation">
        <section className="intelligence-panel">
          <div className="observatory-label">DECISION CONTEXT</div>
          <h2>{ru ? "Решение с учётом вашего риска" : "Bring your risk into the decision"}</h2>
          <p>
            {ru
              ? "Проверьте размер, корреляции портфеля и условия исполнения перед сделкой."
              : "Review size, portfolio correlations and execution conditions before a trade."}
          </p>
          <Link className="radar-open mt-4" to="/terminal/$symbol" params={{ symbol: asset.symbol }}>
            {ru ? "Открыть проверку сделки" : "Open trade review"}
            <ArrowUpRight />
          </Link>
        </section>
        <section className="intelligence-panel">
          <div className="observatory-label">VETO MEMORY</div>
          <h2>{ru ? "Что произошло после решения" : "What happened after the decision"}</h2>
          <p>
            {ru
              ? "Журнал хранит наблюдаемые исходы и отдельно показывает неподтверждённые результаты."
              : "The journal retains observed outcomes and distinguishes unresolved results."}
          </p>
          <Link className="radar-open mt-4" to="/journal">
            {ru ? "Открыть журнал решений" : "Open decision journal"}
            <ArrowUpRight />
          </Link>
        </section>
      </div>
    </>
  );
}

function contextValue(row: CrossAssetContextRow | undefined, ru: boolean) {
  if (!row) return null;
  const value = Number(row.value);
  if (!Number.isFinite(value)) return null;
  if (row.unit === "percent") return `${value.toFixed(2)}%`;
  if (row.unit === "usd_per_barrel")
    return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2,
    }).format(value) + (ru ? " / барр." : " / bbl");
  return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 4 }).format(value);
}

function contextStateLabel(state: CrossAssetContextState, ru: boolean) {
  if (state === "LOADING") return ru ? "ЗАГРУЗКА" : "LOADING";
  if (state === "LIVE") return "LIVE";
  if (state === "STALE") return "STALE";
  if (state === "ERROR") return "ERROR";
  return ru ? "НУЖЕН ИСТОЧНИК" : "SOURCE REQUIRED";
}

function ContextAsset({ asset }: { asset: AssetDefinition }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const context = useCrossAssetContext();
  const row = context.bySymbol[asset.symbol];
  const state = context.stateFor(asset.symbol);
  const observedValue = contextValue(row, ru);
  const observedAt = row
    ? new Date(row.observed_at).toLocaleDateString(ru ? "ru-RU" : "en-GB", { timeZone: "UTC" })
    : null;
  const hasObservedContext = Boolean(row && observedValue);
  const stateLabel = contextStateLabel(state, ru);
  return (
    <>
      <section className="asset-context-hero">
        <div>
          <div className="observatory-label">VETO / ASSET INTELLIGENCE</div>
          <h1>
            {asset.name}
            <span>{asset.symbol}</span>
          </h1>
          <span className="radar-coverage">{stateLabel}</span>
          <p className="mt-5">
            {hasObservedContext
              ? ru
                ? "Ниже показано реально наблюдаемое cross-asset значение. Это context-only evidence и не выдаётся за самостоятельный торговый допуск."
                : "A real observed cross-asset value is shown below. It is context-only evidence and is not presented as standalone trade admission."
              : state === "LOADING"
                ? ru
                  ? "Загружаем доступный подтверждённый cross-asset context."
                  : "Loading available verified cross-asset context."
                : state === "ERROR"
                  ? ru
                    ? "Источник не ответил. UI показывает ошибку явно и не подменяет её пустыми значениями."
                    : "The source request failed. The UI exposes the error instead of hiding it behind empty values."
                  : ru
                    ? "Для этого инструмента пока нет разрешённого production market-data source. VETO не подставляет proxy, mock или чужую цену."
                    : "No permitted production market-data source is configured for this instrument yet. VETO does not substitute a proxy, mock, or unrelated price."}
          </p>
        </div>
        <div className="asset-context-emblem">
          <AssetMark symbol={asset.symbol} size={94} />
        </div>
      </section>
      <section className="intelligence-panel mt-5">
        <div className="intelligence-panel-heading">
          <span>00</span>
          <h2>{ru ? "Наблюдаемое значение" : "Observed context"}</h2>
          <VetoGlyph name="lineage" />
        </div>
        {hasObservedContext ? (
          <div className="asset-factor-grid">
            <div className="asset-factor-card">
              <VetoGlyph name="evidence" />
              <span>{ru ? "Значение" : "Value"}</span>
              <strong>{observedValue}</strong>
            </div>
            <div className="asset-factor-card">
              <VetoGlyph name="quality" />
              <span>{ru ? "Состояние" : "State"}</span>
              <strong>{stateLabel}</strong>
            </div>
            <div className="asset-factor-card">
              <VetoGlyph name="lineage" />
              <span>{ru ? "Источник" : "Source"}</span>
              <strong>{row.provider.toUpperCase()} · {row.series_id}</strong>
            </div>
            <div className="asset-factor-card">
              <VetoGlyph name="regime" />
              <span>AS OF</span>
              <strong>{observedAt}</strong>
            </div>
          </div>
        ) : (
          <p className="panel-footnote">{stateLabel}</p>
        )}
      </section>
      <section className="intelligence-panel mt-5">
        <div className="intelligence-panel-heading">
          <span>01</span>
          <h2>{ru ? "Какие данные нужны решению" : "Evidence this decision needs"}</h2>
          <VetoGlyph name="evidence" />
        </div>
        <div className="asset-factor-grid">
          {asset.factors.map((factor) => (
            <div key={factor} className="asset-factor-card">
              <VetoGlyph name="evidence" />
              <span>{factor}</span>
              <span>{hasObservedContext ? (ru ? "КОНТЕКСТ" : "CONTEXT") : stateLabel}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="context-explanation">
        <section className="intelligence-panel">
          <div className="observatory-label">ACTIVATION PATH</div>
          <h2>{ru ? "От источника к решению" : "From source to decision"}</h2>
          <ol>
            <li>{ru ? "Подтверждённый источник и права на данные" : "Verified source and data rights"}</li>
            <li>{ru ? "Идентичность инструмента и торговая сессия" : "Instrument identity and market session"}</li>
            <li>{ru ? "Проверка на исторических данных" : "Asset-specific historical validation"}</li>
            <li>{ru ? "Свежие данные и допуск VETO" : "Fresh evidence and VETO admission"}</li>
          </ol>
        </section>
        <section className="intelligence-panel">
          <div className="observatory-label">ASSET-SPECIFIC INTELLIGENCE</div>
          <h2>{ru ? "У каждого рынка — своя модель" : "Every market has its own model"}</h2>
          <p>
            {ru
              ? "VETO учитывает устройство конкретного рынка: отчётность компаний, кривую ставок, запасы сырья или денежную политику. Наличие context-значения не открывает торговый допуск."
              : "VETO respects each market’s structure: company fundamentals, yield curves, commodity inventories or monetary policy. An observed context value does not open trading admission."}
          </p>
          <Link className="radar-open mt-4" to="/markets">
            {ru ? "Вернуться к карте рынков" : "Back to the market radar"}
            <ArrowUpRight />
          </Link>
        </section>
      </div>
    </>
  );
}
