import { Activity, BarChart3, Crosshair, Radio, Scale, Waves } from "lucide-react";
import { EmptyState, Meter, Panel, Sparkline, Stat, Tag } from "@/components/shared/primitives";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { ContinuityEvidencePanel } from "@/components/system/continuity-evidence-panel";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useMarketIntelligence } from "@/data/market/use-market-intelligence";
import { type MarketSnapshot } from "@/domain/trading";
import { useI18n } from "@/lib/i18n";
import { useActiveAsset } from "@/lib/active-asset-context";
import { continuityModeEnabled } from "@/lib/continuity-mode";

const FALLBACK: MarketSnapshot = {
  symbol: "BTC",
  price: 0,
  change24h: 0,
  volume24h: 0,
  openInterest: 0,
  fundingRate: 0,
  volatilityScore: 50,
  liquidityScore: 50,
  momentumScore: 50,
  smartMoneyScore: 50,
  opportunityScore: 50,
};
function money(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) < 1000 ? 2 : 0,
  }).format(value || 0);
}
function marketConnectionLabel(value:string,ru:boolean){
  if(value==="LIVE") return ru?"Рынок обновляется":"Market live";
  if(value==="CONNECTING") return ru?"Подключаем рынок":"Connecting market";
  if(value==="DEGRADED") return ru?"Рынок обновляется частично":"Market partially available";
  if(value==="OFFLINE") return ru?"Рынок временно недоступен":"Market temporarily unavailable";
  return ru?"Ожидаем данные":"Waiting for data";
}
function tone(score: number): "pos" | "info" | "warn" | "neg" {
  return score >= 75 ? "pos" : score >= 58 ? "info" : score >= 40 ? "warn" : "neg";
}

export function MarketIntelligence() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const live = useLiveMarkets();
  const { symbol, setSymbol } = useActiveAsset();
  const selected = live.markets.find((m) => m.symbol === symbol) ?? live.markets[0] ?? FALLBACK;
  const intel = useMarketIntelligence(selected.symbol, selected.fundingRate);
  const metrics = intel.metrics;
  const closes = intel.candles.map((c) => c.close);
  const bidDepth = intel.orderBook?.bids.slice(0, 5) ?? [];
  const askDepth = intel.orderBook?.asks.slice(0, 5) ?? [];
  const opportunity = metrics?.opportunityScore ?? selected.opportunityScore;

  if (!live.markets.length && continuityModeEnabled) {
    return (
      <div className="veto-opportunity-workspace space-y-3">
        <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#0a0a0c] p-5">
          <div className="veto-kicker">VETO / OPPORTUNITY RADAR</div>
          <h1 className="mt-2 text-2xl font-semibold">
            {ru ? "Рыночный контекст остаётся доступным." : "Market context remains available."}
          </h1>
          <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">
            {ru
              ? "Если прямой market feed временно не даёт наблюдение, интерфейс переключается на подтверждённый VETO evidence-layer без синтетических цен."
              : "If the direct market feed has no current observation, the interface switches to verified VETO evidence without synthetic prices."}
          </p>
        </section>
        <ContinuityEvidencePanel
          title={ru ? "OPPORTUNITY RADAR / VERIFIED CONTEXT" : "OPPORTUNITY RADAR / VERIFIED CONTEXT"}
          subtitle={ru ? "Реальные decision/outcome данные вместо нулевых котировок" : "Real decision/outcome evidence instead of zero-value quotes"}
        />
      </div>
    );
  }

  return (
    <div className="veto-opportunity-workspace space-y-3">
      <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#0a0a0c] p-5">
        <div className="absolute right-[-5rem] top-[-9rem] size-72 rounded-full border border-primary/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="veto-kicker">VETO / OPPORTUNITY RADAR</div>
            <h1 className="mt-2 text-2xl font-semibold">
              {ru
                ? "Ищите не монету. Ищите качественный контекст."
                : "Do not hunt coins. Hunt quality context."}
            </h1>
            <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">
              {ru
                ? "Opportunity Score не прогнозирует рост. Он измеряет, насколько текущая микроструктура, ликвидность, momentum и crowding пригодны для принятия решения."
                : "Opportunity Score does not predict direction. It measures how usable the current microstructure, liquidity, momentum and crowding are for a decision."}
            </p>
          </div>
          <div className="flex gap-2">
            <Tag tone={live.isLive ? "pos" : "warn"}>{marketConnectionLabel(live.connection,ru)}</Tag>
            <Tag tone="info">Hyperliquid</Tag>
          </div>
        </div>
      </section>

      <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1 rounded-xl border border-hairline bg-surface p-1">
          {live.markets.map((m) => (
            <button
              key={m.symbol}
              onClick={() => setSymbol(m.symbol)}
              className={`rounded-lg px-3 py-2 text-xs transition ${m.symbol === selected.symbol ? "bg-surface-3 text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <AssetIdentity symbol={m.symbol} size={22} compact />
            </button>
          ))}
        </div>
      </div>
      {!live.markets.length ? (
        <EmptyState
          title={
            ru
              ? "Opportunity Radar ждёт market feed"
              : "Opportunity Radar is waiting for market data"
          }
          hint={
            ru
              ? "До появления наблюдаемых котировок VETO не показывает цены и не допускает риск."
              : "Until observed quotes arrive, VETO shows no prices and admits no risk."
          }
        />
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-3.5">
          <Stat
            label={ru ? "Цена" : "Price"}
            value={selected.price ? money(selected.price) : "—"}
            sub={`${selected.change24h >= 0 ? "+" : ""}${selected.change24h.toFixed(2)}% 24h`}
            tone={selected.change24h >= 0 ? "text-pos" : "text-neg"}
          />
        </Panel>
        <Panel bodyClassName="p-3.5">
          <Stat
            label="Momentum"
            value={metrics ? `${metrics.momentumScore}/100` : "…"}
            sub={
              metrics
                ? `${metrics.trendPct >= 0 ? "+" : ""}${metrics.trendPct.toFixed(2)}% 4h trend`
                : ru
                  ? "Загрузка свечей"
                  : "Loading candles"
            }
          />
        </Panel>
        <Panel bodyClassName="p-3.5">
          <Stat
            label={ru ? "Ликвидность" : "Liquidity"}
            value={metrics ? `${metrics.liquidityScore}/100` : "…"}
            sub={
              metrics
                ? `${metrics.spreadBps.toFixed(2)} bps spread`
                : ru
                  ? "Загрузка L2"
                  : "Loading L2"
            }
          />
        </Panel>
        <Panel bodyClassName="p-3.5">
          <Stat
            label="Crowding"
            value={metrics ? `${metrics.crowdingScore}/100` : "…"}
            sub={`${(selected.fundingRate * 100).toFixed(4)}% funding`}
            tone={metrics && metrics.crowdingScore > 65 ? "text-warn" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-3.5">
          <Stat
            label="VETO Opportunity"
            value={opportunity}
            sub={ru ? "Вычисляется, не предсказывает" : "Computed, not predicted"}
            tone={`text-${tone(opportunity)}`}
          />
        </Panel>
      </section>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
        <Panel
          title={`${selected.symbol} / 15m ${ru ? "структура" : "structure"}`}
          subtitle={
            ru
              ? "Последние 24ч · Hyperliquid candleSnapshot"
              : "Last 24h · Hyperliquid candleSnapshot"
          }
          action={<BarChart3 size={14} className="text-info" />}
        >
          <div className="grid-noise relative h-72 rounded-xl border border-hairline bg-[#09090b] p-4">
            {closes.length > 1 ? (
              <Sparkline
                data={closes}
                tone={(closes.at(-1) ?? 0) >= (closes[0] ?? 0) ? "pos" : "neg"}
                className="h-full"
                height={250}
              />
            ) : (
              <div className="grid h-full place-items-center text-xs text-muted-foreground">
                {ru ? "Загрузка истории свечей…" : "Loading candle history…"}
              </div>
            )}
            <div className="absolute left-4 top-4 flex gap-2">
              <Tag tone="info">15M</Tag>
              {metrics ? (
                <Tag tone={metrics.trendPct >= 0 ? "pos" : "neg"}>
                  {metrics.trendPct >= 0 ? "+" : ""}
                  {metrics.trendPct.toFixed(2)}%
                </Tag>
              ) : null}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Realized vol"
              value={metrics ? `${metrics.realizedVolPct.toFixed(2)}%` : "…"}
            />
            <Stat label={ru ? "24h объём" : "24h volume"} value={money(selected.volume24h)} />
            <Stat label="Open interest" value={money(selected.openInterest)} />
            <Stat label="Funding" value={`${(selected.fundingRate * 100).toFixed(4)}%`} />
          </div>
        </Panel>
        <Panel
          title="L2 / Order Book"
          subtitle={ru ? "Top-5 уровней с каждой стороны" : "Top 5 levels per side"}
          action={<Radio size={13} className={intel.error ? "text-warn" : "text-pos"} />}
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="label-xs mb-2">Bids</div>
              <div className="space-y-1">
                {bidDepth.map((l) => (
                  <div
                    key={`${l.price}-${l.size}`}
                    className="grid grid-cols-2 rounded-lg bg-pos/[.05] px-2 py-1.5 text-[11px]"
                  >
                    <span className="num text-pos">{l.price}</span>
                    <span className="num text-right text-muted-foreground">
                      {l.size.toFixed(4)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="label-xs mb-2 text-right">Asks</div>
              <div className="space-y-1">
                {askDepth.map((l) => (
                  <div
                    key={`${l.price}-${l.size}`}
                    className="grid grid-cols-2 rounded-lg bg-neg/[.05] px-2 py-1.5 text-[11px]"
                  >
                    <span className="num text-neg">{l.price}</span>
                    <span className="num text-right text-muted-foreground">
                      {l.size.toFixed(4)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-4 border-t border-hairline pt-4">
            <div className="mb-1 flex justify-between text-xs">
              <span>Book imbalance</span>
              <span className="num">
                {metrics ? `${(metrics.orderBookImbalance * 100).toFixed(1)}%` : "…"}
              </span>
            </div>
            <Meter
              value={metrics ? 50 + metrics.orderBookImbalance * 50 : 50}
              tone={metrics && metrics.orderBookImbalance >= 0 ? "pos" : "neg"}
            />
            <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
              {ru
                ? "Положительное значение означает больше notional depth на bid-стороне."
                : "Positive values indicate more notional depth on the bid side."}
            </p>
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-4">
        <Panel title="Momentum" action={<Activity size={14} className="text-info" />}>
          <div className="num text-4xl font-semibold">{metrics?.momentumScore ?? "—"}</div>
          <Meter
            value={metrics?.momentumScore ?? 0}
            tone={metrics ? tone(metrics.momentumScore) : "info"}
            className="mt-3"
          />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {ru ? "15m trend + live book imbalance." : "15m trend + live book imbalance."}
          </p>
        </Panel>
        <Panel
          title={ru ? "Качество исполнения" : "Execution quality"}
          action={<Scale size={14} className="text-info" />}
        >
          <div className="num text-4xl font-semibold">{metrics?.liquidityScore ?? "—"}</div>
          <Meter
            value={metrics?.liquidityScore ?? 0}
            tone={metrics ? tone(metrics.liquidityScore) : "info"}
            className="mt-3"
          />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Spread и depth определяют, насколько рынок прощает реальное исполнение."
              : "Spread and depth determine how forgiving the venue is for real execution."}
          </p>
        </Panel>
        <Panel title="Crowding" action={<Waves size={14} className="text-warn" />}>
          <div className="num text-4xl font-semibold">{metrics?.crowdingScore ?? "—"}</div>
          <Meter
            value={metrics?.crowdingScore ?? 0}
            tone={metrics && metrics.crowdingScore > 65 ? "neg" : "warn"}
            className="mt-3"
          />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Funding + растянутое направленное движение. Высокий crowding ухудшает асимметрию."
              : "Funding plus extended directional movement. High crowding reduces asymmetry."}
          </p>
        </Panel>
        <Panel title="VETO context" action={<Crosshair size={14} className="text-primary" />}>
          <div className="num text-4xl font-semibold text-primary">{opportunity}</div>
          <Meter value={opportunity} tone={tone(opportunity)} className="mt-3" />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Не сигнал BUY/SELL. Индикатор качества среды для решения."
              : "Not a BUY/SELL signal. A measure of decision-environment quality."}
          </p>
        </Panel>
      </div>

      {intel.error ? (
        <details className="rounded-xl border border-warn/30 bg-warn/[.06] px-3 py-2 text-xs text-warn">
          <summary className="cursor-pointer font-medium">
            {ru ? "Микроструктура обновляется с ограничениями" : "Microstructure is refreshing with constraints"}
          </summary>
          <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
            {ru
              ? "Базовая цена и market context остаются доступны. Техническая причина скрыта здесь, чтобы не перегружать основной экран."
              : "Base price and market context remain available. The technical reason stays here so the primary screen remains clear."}
          </p>
          <code className="mt-2 block break-all text-[9px] text-muted-foreground">{intel.error}</code>
        </details>
      ) : null}
    </div>
  );
}
