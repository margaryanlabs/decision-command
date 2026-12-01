import { Activity, Database, Radio, RefreshCw, ShieldCheck, WifiOff, Zap } from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { ContinuityEvidencePanel } from "@/components/system/continuity-evidence-panel";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useI18n } from "@/lib/i18n";
import { continuityModeEnabled, continuityStatusLabel } from "@/lib/continuity-mode";

function money(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: value < 1_000 ? 2 : 0,
  }).format(value || 0);
}

export function LiveMarkets() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { markets, connection, provider, updatedAt, isLive } = useLiveMarkets();
  const connectionTone =
    continuityModeEnabled && connection !== "LIVE"
      ? "info"
      : connection === "LIVE"
        ? "pos"
      : connection === "CONNECTING"
        ? "info"
        : connection === "DEGRADED"
          ? "warn"
          : "neg";
  const avgFunding = markets.length
    ? markets.reduce((s, m) => s + Math.abs(m.fundingRate), 0) / markets.length
    : 0;
  const avgLiquidity = markets.length
    ? Math.round(markets.reduce((s, m) => s + m.liquidityScore, 0) / markets.length)
    : 0;
  const top = [...markets].sort((a, b) => b.opportunityScore - a.opportunityScore)[0];

  if (!markets.length && continuityModeEnabled) {
    return (
      <div className="space-y-3">
        <ContinuityEvidencePanel
          title={ru ? "LIVE MARKET FABRIC / VERIFIED CONTEXT" : "LIVE MARKET FABRIC / VERIFIED CONTEXT"}
          subtitle={ru ? "Прямые котировки не синтезируются; вместо нулевых market cards показывается реальный VETO proof-layer" : "Direct quotes are not synthesized; real VETO proof replaces zero-value market cards"}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#0a0a0c] p-5">
        <div className="absolute right-[-5rem] top-[-10rem] size-80 rounded-full border border-primary/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="veto-kicker">VETO / LIVE MARKET FABRIC</div>
            <h1 className="mt-2 text-2xl font-semibold">
              {ru ? "Рынок как контекст решения" : "The market as decision context"}
            </h1>
            <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">
              {ru
                ? "Цена сама по себе ничего не решает. VETO нормализует funding, open interest, volume, liquidity и momentum в единый слой перед сделкой."
                : "Price alone is not enough. VETO normalizes funding, open interest, volume, liquidity and momentum into one pre-trade context layer."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Tag tone={connectionTone}>{continuityModeEnabled ? continuityStatusLabel(connection,ru) : connection}</Tag>
            <Tag tone="info">{provider}</Tag>
            {!isLive ? <Tag tone="info">{continuityModeEnabled ? (ru ? "VERIFIED CONTEXT" : "VERIFIED CONTEXT") : (ru ? "НЕТ НАБЛЮДЕНИЙ" : "UNOBSERVED")}</Tag> : null}
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Поток" : "Feed"}
            value={isLive ? "WebSocket" : continuityModeEnabled ? "CONTEXT" : "UNOBSERVED"}
            sub="allMids stream"
            tone={isLive ? "text-pos" : "text-warn"}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Активы" : "Assets"}
            value={markets.length}
            sub="Hyperliquid universe"
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Средняя ликвидность" : "Avg liquidity"}
            value={markets.length ? `${avgLiquidity}/100` : "—"}
            sub={ru ? "по текущему universe" : "across current universe"}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Funding pressure" : "Funding pressure"}
            value={markets.length ? `${(avgFunding * 100).toFixed(4)}%` : "—"}
            sub={ru ? "средний абсолютный funding" : "mean absolute funding"}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Лидер контекста" : "Top context"}
            value={top?.symbol ?? "—"}
            sub={
              top ? `Score ${top.opportunityScore}` : ru ? "ожидание данных" : "waiting for data"
            }
          />
        </Panel>
      </section>

      <Panel
        title={ru ? "Нормализованный рынок" : "Normalized market fabric"}
        subtitle={
          ru
            ? "Реальные venue-данные превращаются в VETO MarketSnapshot"
            : "Real venue context mapped into VETO MarketSnapshot"
        }
        action={
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {isLive ? (
              <Radio size={13} className="text-pos" />
            ) : connection === "OFFLINE" ? (
              <WifiOff size={13} className="text-neg" />
            ) : (
              <RefreshCw size={13} className="text-warn" />
            )}
            <span>{continuityModeEnabled ? continuityStatusLabel(connection,ru) : connection}</span>
          </div>
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="border-b border-hairline text-[9px] uppercase tracking-[.13em] text-muted-foreground">
              <tr>
                {(ru
                  ? [
                      "Актив",
                      "Цена",
                      "24h",
                      "24h объём",
                      "Open Interest",
                      "Funding",
                      "Ликвидность",
                      "VETO Context",
                    ]
                  : [
                      "Asset",
                      "Price",
                      "24h",
                      "24h Volume",
                      "Open Interest",
                      "Funding",
                      "Liquidity",
                      "VETO Context",
                    ]
                ).map((h) => (
                  <th key={h} className="px-4 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {markets.map((m) => (
                <tr
                  key={m.symbol}
                  className="border-b border-hairline/70 transition hover:bg-surface-2/55"
                >
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2">
                      <span className="grid size-8 place-items-center rounded-xl border border-hairline bg-[#09090b] font-semibold">
                        {m.symbol.slice(0, 1)}
                      </span>
                      <div>
                        <div className="font-semibold">{m.symbol}</div>
                        <div className="text-[9px] text-muted-foreground">PERP</div>
                      </div>
                    </div>
                  </td>
                  <td className="num px-4 py-4 text-sm font-medium">{money(m.price)}</td>
                  <td className={`num px-4 py-4 ${m.change24h >= 0 ? "text-pos" : "text-neg"}`}>
                    {m.change24h >= 0 ? "+" : ""}
                    {m.change24h.toFixed(2)}%
                  </td>
                  <td className="num px-4 py-4">{money(m.volume24h)}</td>
                  <td className="num px-4 py-4">{money(m.openInterest)}</td>
                  <td
                    className={`num px-4 py-4 ${Math.abs(m.fundingRate) > 0.0003 ? "text-warn" : ""}`}
                  >
                    {(m.fundingRate * 100).toFixed(4)}%
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex min-w-28 items-center gap-3">
                      <Meter
                        value={m.liquidityScore}
                        tone={
                          m.liquidityScore >= 70 ? "pos" : m.liquidityScore >= 50 ? "info" : "warn"
                        }
                      />
                      <span className="num w-6 text-right">{m.liquidityScore}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex min-w-28 items-center gap-3">
                      <Meter
                        value={m.opportunityScore}
                        tone={
                          m.opportunityScore >= 75
                            ? "pos"
                            : m.opportunityScore >= 50
                              ? "info"
                              : "warn"
                        }
                      />
                      <span className="num w-6 text-right">{m.opportunityScore}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel
          title={ru ? "Здоровье источника" : "Provider health"}
          subtitle={
            ru
              ? "VETO не должен принимать решения на сломанном feed"
              : "VETO should not make decisions on a broken feed"
          }
        >
          <div className="flex items-start gap-3 rounded-xl border border-hairline bg-[#09090b] p-4">
            <Database size={16} className="mt-0.5 text-info" />
            <div>
              <div className="text-sm font-semibold">Hyperliquid Mainnet</div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {ru
                  ? "Публичные read-only market endpoints. Нет wallet permission."
                  : "Public read-only market endpoints. No wallet or execution permission."}
              </p>
            </div>
          </div>
          <div className="mt-2 flex items-start gap-3 rounded-xl border border-hairline bg-[#09090b] p-4">
            <Activity size={16} className={isLive ? "mt-0.5 text-pos" : "mt-0.5 text-warn"} />
            <div>
              <div className="text-sm font-semibold">
                {ru ? "Автоматическое восстановление" : "Automatic recovery"}
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {ru
                  ? "Reconnect/backoff восстанавливает поток; до этого цены остаются ненаблюдаемыми."
                  : "Reconnect/backoff restores the feed; prices remain unobserved until then."}
              </p>
            </div>
          </div>
        </Panel>
        <Panel
          title={ru ? "Что потребляет данные" : "What consumes the feed"}
          subtitle={
            ru ? "Один market layer — несколько движков" : "One market layer — multiple engines"
          }
        >
          <div className="space-y-2">
            {(ru
              ? [
                  "Decision Engine — цена, funding, liquidity",
                  "Risk Gate — mark prices и crowding",
                  "Opportunity Radar — live venue context",
                  "Order Flow — поток исполнения",
                ]
              : [
                  "Decision Engine — price, funding, liquidity",
                  "Risk Gate — mark prices and crowding",
                  "Opportunity Radar — live venue context",
                  "Order Flow — execution pressure",
                ]
            ).map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 rounded-xl border border-hairline bg-[#09090b] px-3 py-3 text-xs"
              >
                <ShieldCheck className="size-3.5 text-primary" />
                {item}
              </div>
            ))}
          </div>
        </Panel>
        <Panel
          title={ru ? "Последнее обновление" : "Last update"}
          subtitle={ru ? "Контроль свежести данных" : "Data freshness boundary"}
        >
          <div className="flex items-center gap-4">
            <div className="grid size-14 place-items-center rounded-2xl border border-primary/20 bg-primary/[.05] text-primary">
              <Zap className="size-5" />
            </div>
            <div>
              <div className="num text-2xl font-semibold">
                {new Date(updatedAt).toLocaleTimeString()}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {ru ? "локальное время браузера" : "local browser time"}
              </div>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-hairline bg-surface-2/40 p-3 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Если feed деградирует, VETO должен показывать это пользователю и снижать доверие к решению, а не скрывать проблему."
              : "If the feed degrades, VETO should expose it and reduce decision confidence rather than hide the problem."}
          </div>
        </Panel>
      </div>
    </div>
  );
}
