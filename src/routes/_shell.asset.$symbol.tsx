import { DecisionContext } from "@/components/command/decision-context";
import { DecisionPayloadDetails } from "@/components/command/decision-payload-details";
import { DecisionMemoryPanel } from "@/components/intelligence/decision-memory-panel";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import {
  ASSETS,
  ASSET_CLASSES,
  normalizeAssetSymbol,
  type AssetDefinition,
} from "@/domain/asset-catalog";
import { AssetIdentity, AssetMark } from "@/components/shared/asset-identity";
import { VetoGlyph } from "@/components/shared/veto-glyph";
import {
  DecisionHero,
  DecisionEvidence,
  DecisionProofPanel,
  DecisionPulse,
  priceLabel,
} from "@/components/command/decision-experience";
import { useDecisionRadar, useDecisionPulse } from "@/data/intelligence/use-veto-live";
import {
  useAssetObservations,
  type AssetObservation,
  type AssetObservationState,
} from "@/data/market/use-asset-observations";
import {researchInstrument} from "@/domain/veto-global-instrument-registry";
import { VetoMultiAssetResearch } from "@/components/markets/veto-multi-asset-research";
import { useI18n } from "@/lib/i18n";
import { chartsProductSite } from "@/lib/veto-charts-public-seo";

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
              ? "Загружаем последние подтверждённые данные."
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
  const commercialHref = (path: string) => locale === "en" ? path : `${path}?lang=${encodeURIComponent(locale)}`;
  const unresolvedHydration = snapshot.hydrating && snapshot.state === "UNAVAILABLE";
  return (
    <>
      <div className="decision-workspace-grid">
        {unresolvedHydration ? <DecisionHydration symbol={asset.symbol} /> : <DecisionHero snapshot={snapshot} />}
        <DecisionProofPanel snapshot={snapshot} />
      </div>
      {unresolvedHydration ? null : (
        <details className="deep-evidence-disclosure asset-decision-details">
          <summary>
            <span>{ru ? "Полный разбор актива" : "Full asset analysis"}</span>
            <small>{ru ? "Доказательства и история" : "Evidence and history"}</small>
          </summary>
          <div className="deep-evidence-stack">
            <DecisionEvidence snapshot={snapshot} />
            <DecisionPulse events={events} live={snapshot.isLive} />
            <DecisionPayloadDetails snapshot={snapshot} />
          </div>
        </details>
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
          {chartsProductSite ? <a className="radar-open mt-4" href={commercialHref("/veto-charts")}>
            {ru ? "Открыть терминал" : "Open trading terminal"}<ArrowUpRight />
          </a> : <Link className="radar-open mt-4" to="/terminal/$symbol" params={{ symbol: asset.symbol }}>
            {ru ? "Открыть проверку сделки" : "Open trade review"}<ArrowUpRight />
          </Link>}
        </section>
        <section className="intelligence-panel">
          <div className="observatory-label">VETO MEMORY</div>
          <h2>{ru ? "Что произошло после решения" : "What happened after the decision"}</h2>
          <p>
            {ru
              ? "Журнал хранит наблюдаемые исходы и отдельно показывает неподтверждённые результаты."
              : "The journal retains observed outcomes and distinguishes unresolved results."}
          </p>
          {chartsProductSite ? <a className="radar-open mt-4" href={commercialHref("/account")}>
            {ru ? "Открыть кабинет VETO" : "Open VETO account"}<ArrowUpRight />
          </a> : <Link className="radar-open mt-4" to="/journal">
            {ru ? "Открыть журнал решений" : "Open decision journal"}<ArrowUpRight />
          </Link>}
        </section>
      </div>
    </>
  );
}

function observationValue(observation: AssetObservation, ru: boolean) {
  const value = observation.value;
  if (value === null || !Number.isFinite(value)) return null;
  if (observation.unit === "usd") return priceLabel(value, ru);
  if (observation.unit === "percent") return `${value.toFixed(2)}%`;
  if (observation.unit === "usd_per_barrel") {
    return `${new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2,
    }).format(value)}${ru ? " / барр." : " / bbl"}`;
  }
  return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 4 }).format(value);
}

function observationStateLabel(state: AssetObservationState, ru: boolean) {
  if (state === "LOADING") return ru ? "Подключаем данные" : "Connecting data";
  if (state === "LIVE") return ru ? "Живой контекст" : "Live context";
  if (state === "STALE") return ru ? "Обновляется" : "Refreshing";
  if (state === "ERROR") return ru ? "Источник временно недоступен" : "Source temporarily unavailable";
  return ru ? "Источник ещё не подключён" : "Source not connected yet";
}

function observationTime(observation: AssetObservation, ru: boolean) {
  if (observation.observedAt === null) return null;
  const date = new Date(observation.observedAt);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleString(ru ? "ru-RU" : "en-GB", {
    timeZone: "UTC",
    hour12: false,
  }) + " UTC";
}

function ContextAsset({ asset }: { asset: AssetDefinition }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const observations = useAssetObservations(asset.assetClass === "crypto" ? [asset.symbol] : []);
  const observation = observations.forAsset(asset);
  const observedValue = observationValue(observation, ru);
  const observedAt = observationTime(observation, ru);
  const hasObservedValue = Boolean(observedValue);
  const stateLabel = observationStateLabel(observation.state, ru);
  const lineage = observation.provider
    ? `${observation.provider.toUpperCase()}${observation.seriesId ? ` · ${observation.seriesId}` : ""}`
    : null;
  const factorState = hasObservedValue
    ? (ru ? "Отдельное evidence ещё не опубликовано" : "Factor evidence not published yet")
    : stateLabel;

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
            {hasObservedValue
              ? observation.kind === "market"
                ? ru
                  ? "Ниже показана реально наблюдаемая рыночная котировка. Она доступна как market evidence, но отдельный VETO decision admission для этого актива ещё не активирован."
                  : "A real observed market quote is shown below. It is available as market evidence, but standalone VETO decision admission for this asset is not active yet."
                : ru
                  ? "Ниже показано реально наблюдаемое cross-asset значение. Это context-only evidence и не выдаётся за самостоятельный торговый допуск."
                  : "A real observed cross-asset value is shown below. It is context-only evidence and is not presented as standalone trade admission."
              : observation.state === "LOADING"
                ? ru
                  ? "Загружаем доступное подтверждённое наблюдение."
                  : "Loading the available verified observation."
                : observation.state === "ERROR"
                  ? ru
                    ? "Источник не ответил или вернул невалидное наблюдение. UI показывает ошибку явно и не подменяет её пустыми значениями."
                    : "The source request failed or returned an invalid observation. The UI exposes the error instead of hiding it behind empty values."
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
          <h2>{ru ? "Наблюдаемое значение" : "Observed value"}</h2>
          <VetoGlyph name="lineage" />
        </div>
        {hasObservedValue ? (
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
              <strong>{lineage ?? stateLabel}</strong>
            </div>
            <div className="asset-factor-card">
              <VetoGlyph name="regime" />
              <span>AS OF</span>
              <strong>{observedAt ?? stateLabel}</strong>
            </div>
            {observation.change24h !== null ? (
              <div className="asset-factor-card">
                <VetoGlyph name="flow" />
                <span>24H</span>
                <strong>{`${observation.change24h > 0 ? "+" : ""}${observation.change24h.toFixed(2)}%`}</strong>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="panel-footnote">{stateLabel}</p>
        )}
      </section>
      {asset.assetClass !== "rates" && asset.assetClass !== "macro" && asset.assetClass !== "rwa" &&
        asset.assetClass !== "crypto" ? <VetoMultiAssetResearch asset={asset} ru={ru}/> : null}
      {(["equity","depositary_receipt"].includes(researchInstrument(asset)?.kind ?? "")) ? (
        <Link to="/invest" search={{ symbol: asset.symbol }}>
          {ru ? "Финансовая отчётность SEC" : "SEC financial statements"} <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      ) : null}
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
              <span>{factorState}</span>
            </div>
          ))}
        </div>
        <p className="panel-footnote">
          {hasObservedValue
            ? ru
              ? "Наблюдаемое значение выше не означает, что все отдельные факторы уже подтверждены. Каждый factor появляется только после собственного evidence."
              : "The observed value above does not mean every individual factor is already verified. Each factor appears only after its own evidence is published."
            : ru
              ? "Factor inputs появятся только после подключения разрешённых источников и их отдельной проверки."
              : "Factor inputs appear only after permitted sources are connected and independently verified."}
        </p>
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
              ? "VETO учитывает устройство конкретного рынка. Наличие наблюдаемой цены или context-значения само по себе не открывает торговый допуск."
              : "VETO respects each market’s structure. An observed price or context value alone does not open trading admission."}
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
