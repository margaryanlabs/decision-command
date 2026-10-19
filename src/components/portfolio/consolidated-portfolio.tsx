import { AssetIdentity } from "@/components/shared/asset-identity";
import { Activity, DatabaseZap, RefreshCw, ShieldAlert, Waves } from "lucide-react";
import { Meter, Panel, Stat, SurfaceState, Tag } from "@/components/shared/primitives";
import { FactorExposurePanel } from "@/components/portfolio/factor-exposure-panel";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import {
  aggregateAssetExposure,
  buildCrossVenueWarnings,
  simulateVenueOutages,
} from "@/domain/cross-venue-risk";
import { useI18n } from "@/lib/i18n";
import { fmtPrice, fmtSigned, fmtUsd, toneFor } from "@/lib/format";

const riskLabel = (risk: string, ru: boolean) =>
  risk === "CRITICAL"
    ? ru
      ? "Критический"
      : "Critical"
    : risk === "HIGH" || risk === "ELEVATED"
      ? ru
        ? "Повышенный"
        : "Elevated"
      : ru
        ? "Контролируемый"
        : "Controlled";
const venueStateLabel = (connected: boolean, configured: boolean, ru: boolean) =>
  connected
    ? ru
      ? "Подключено"
      : "Connected"
    : configured
      ? ru
        ? "Требует проверки"
        : "Needs attention"
      : ru
        ? "Не подключено"
        : "Not connected";
const exposureStateLabel = (duplicate: boolean, hedged: boolean, ru: boolean) =>
  duplicate
    ? ru
      ? "Повторная экспозиция"
      : "Repeated exposure"
    : hedged
      ? ru
        ? "Хеджировано"
        : "Hedged"
      : ru
        ? "Одна позиция"
        : "Single position";

const riskTone = (risk: string): "pos" | "warn" | "neg" =>
  risk === "CRITICAL" ? "neg" : risk === "HIGH" || risk === "ELEVATED" ? "warn" : "pos";
const portfolioEvidenceLabel = (status: string, ru: boolean) => {
  if (status === "FRESH") return ru ? "Портфель подтверждён" : "Portfolio verified";
  if (status === "REFRESHING") return ru ? "Портфель обновляется" : "Portfolio refreshing";
  if (status === "DEGRADED")
    return ru ? "Часть портфеля требует обновления" : "Part of the portfolio needs refresh";
  if (status === "STALE") return ru ? "Портфель требует обновления" : "Portfolio needs refresh";
  return ru ? "Портфель не подтверждён" : "Portfolio not verified";
};
export function ConsolidatedPortfolio() {
  const { locale } = useI18n(),
    ru = locale === "ru",
    state = useConsolidatedAccounts(),
    { risk } = state;
  const positions = state.accounts.flatMap((a) => a.positions),
    assets = aggregateAssetExposure(state.accounts),
    duplicates = assets.filter((a) => a.sameDirectionDuplicate),
    outages = simulateVenueOutages(state.accounts),
    crossWarnings = buildCrossVenueWarnings(state.accounts),
    worstOutage = outages[0];
  const pressure = Math.min(
    100,
    Math.round(risk.grossLeverage * 18 + risk.venueConcentrationPct * 0.35 + duplicates.length * 9),
  );
  const venueCards = ["hyperliquid", "binance", "bybit", "okx"].map((venue) => {
    const account = state.accounts.find((a) => a.venue === venue),
      server = state.serverAccounts.find((a) => a.venue === venue);
    return {
      venue,
      account,
      configured: venue === "hyperliquid" ? state.hyper.valid : Boolean(server?.configured),
      error: venue === "hyperliquid" ? state.hyper.error : server?.error,
    };
  });
  return (
    <div className="institutional-portfolio portfolio-control-workspace space-y-4">
      <section id="veto-portfolio-overview" className="portfolio-capital-hero veto-ds-workspace-hero relative overflow-hidden rounded-[1.6rem] border border-hairline bg-[#08090b] p-5 md:p-7">
        <div className="absolute -right-28 -top-36 size-[32rem] rounded-full border border-primary/10" />
        <div className="relative grid gap-7 xl:grid-cols-[1fr_360px] xl:items-center">
          <div>
            <div className="veto-kicker">VETO / PORTFOLIO CONTROL</div>
            <h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.035em] md:text-4xl">
              {ru
                ? "Портфель — один риск-объект, даже если он разбросан по четырём биржам."
                : "Your portfolio is one risk object, even when it is scattered across four venues."}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "VETO схлопывает одинаковые активы, показывает дублирование и инфраструктурную концентрацию до следующего решения."
                : "VETO collapses duplicate assets and exposes infrastructure concentration before the next decision."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Tag tone={riskTone(risk.riskLevel)}>{riskLabel(risk.riskLevel, ru)}</Tag>
              <Tag tone={duplicates.length ? "warn" : "pos"}>
                {duplicates.length} {ru ? "повторных экспозиций" : "repeated exposures"}
              </Tag>
              <Tag tone={state.liveVenues ? "pos" : "neutral"}>
                {state.liveVenues}/4 {ru ? "площадок со снимками" : "venues with snapshots"}
              </Tag>
              <Tag
                tone={
                  state.portfolioEvidenceStatus === "FRESH"
                    ? "pos"
                    : state.portfolioEvidenceStatus === "REFRESHING"
                      ? "info"
                      : "warn"
                }
              >
                {portfolioEvidenceLabel(state.portfolioEvidenceStatus, ru)}
              </Tag>
            </div>
          </div>
          <div className="rounded-2xl border border-hairline bg-background/60 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <span className="veto-kicker">{ru ? "НАГРУЗКА ПОРТФЕЛЯ" : "PORTFOLIO PRESSURE"}</span>
              <Waves className="size-4 text-primary" />
            </div>
            <div className="mt-5 flex items-end justify-between">
              <div>
                <div className="num text-5xl font-semibold tracking-[-.06em]">{pressure}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {ru ? "/100 совокупная нагрузка" : "/100 composite exposure pressure"}
                </div>
              </div>
              <Tag tone={state.portfolioEvidenceStatus === "STALE" || state.portfolioEvidenceStatus === "UNAVAILABLE" ? "warn" : pressure >= 70 ? "neg" : pressure >= 45 ? "warn" : "pos"}>
                {state.portfolioEvidenceStatus === "STALE" || state.portfolioEvidenceStatus === "UNAVAILABLE"
                  ? (ru ? "Последний снимок" : "Last known")
                  : pressure >= 70
                  ? ru
                    ? "Снизить риск"
                    : "Reduce risk"
                  : pressure >= 45
                    ? ru
                      ? "Проверить"
                      : "Review"
                    : ru
                      ? "Под контролем"
                      : "Controlled"}
              </Tag>
            </div>
            <Meter
              value={pressure}
              tone={pressure >= 70 ? "neg" : pressure >= 45 ? "warn" : "pos"}
              className="mt-5"
            />
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Stat
                label="Worst outage"
                value={worstOutage ? `${worstOutage.trappedExposurePct.toFixed(1)}%` : "—"}
              />
              <Stat
                label="Venue concentration"
                value={`${risk.venueConcentrationPct.toFixed(1)}%`}
              />
            </div>
          </div>
        </div>
      </section>
      {state.portfolioEvidenceStatus !== "FRESH" ? (
        <section className="space-y-3">
          <SurfaceState
            state={state.portfolioEvidenceStatus === "UNAVAILABLE" ? "empty" : "degraded"}
            title={
              state.portfolioEvidenceStatus === "UNAVAILABLE"
                ? ru
                  ? "Нет подтверждённого portfolio evidence"
                  : "No verified portfolio evidence yet"
                : ru
                  ? "Показан последний подтверждённый снимок портфеля"
                  : "Showing the last confirmed portfolio snapshot"
            }
            detail={
              state.portfolioEvidenceStatus === "UNAVAILABLE"
                ? ru
                  ? "VETO не подставляет нулевой balance или risk. Подключите read-only источник либо дождитесь его проверки."
                  : "VETO does not substitute a zero balance or risk. Connect a read-only source or wait for verification."
                : ru
                  ? "Текущая свежесть одного или нескольких account sources временно не подтверждена. Значения ниже — last known evidence для обзора; новый paper order не будет допущен, пока портфель не обновится."
                  : "Freshness of one or more account sources is temporarily unconfirmed. Values below are last-known evidence for review; a new paper order will not be admitted until the portfolio refreshes."
            }
          />
          {state.technicalErrors.length ? (
            <details className="workspace-disclosure">
              <summary>{ru ? "Техническая диагностика" : "Technical diagnostics"}</summary>
              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-white/[.07] bg-black/30 p-3 text-[10px] leading-5 text-muted-foreground">
                {state.technicalErrors.join("\n")}
              </pre>
            </details>
          ) : null}
        </section>
      ) : null}
      <section className="portfolio-capital-strip grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Panel bodyClassName="p-4">
          <Stat label={ru ? "Капитал" : "Equity"} value={fmtUsd(risk.equityUsd)} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat label="Gross exposure" value={fmtUsd(risk.grossExposureUsd)} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Net exposure"
            value={fmtSigned(risk.netExposureUsd)}
            tone={toneFor(risk.netExposureUsd)}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Gross leverage"
            value={`${risk.grossLeverage.toFixed(2)}×`}
            tone={risk.grossLeverage >= 3 ? "text-warn" : "text-pos"}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Venue concentration"
            value={`${risk.venueConcentrationPct.toFixed(1)}%`}
            tone={
              risk.venueConcentrationPct >= 70
                ? "text-neg"
                : risk.venueConcentrationPct >= 45
                  ? "text-warn"
                  : "text-pos"
            }
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Unrealized P&L"
            value={fmtSigned(risk.unrealizedPnlUsd)}
            tone={toneFor(risk.unrealizedPnlUsd)}
          />
        </Panel>
      </section>
      <FactorExposurePanel positions={positions} ru={ru} />
      <section id="veto-portfolio-exposure" className="portfolio-risk-stage grid gap-3 xl:grid-cols-[1.35fr_.65fr]">
        <Panel
          title={ru ? "Карта экспозиции" : "Exposure map"}
          subtitle={
            ru
              ? "Одинаковый актив считается единым риском"
              : "Same asset collapsed into one risk object"
          }
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-hairline text-left">
                  {(ru
                    ? ["Актив", "Площадки", "Long", "Short", "Gross", "Net", "P&L", "Статус"]
                    : ["Asset", "Venues", "Long", "Short", "Gross", "Net", "P&L", "State"]
                  ).map((h) => (
                    <th key={h} className="label-xs px-4 py-3 font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {assets.length ? (
                  assets.map((a) => (
                    <tr
                      key={a.symbol}
                      className="border-b border-hairline last:border-0 hover:bg-surface-2/40"
                    >
                      <td className="px-4 py-3">
                        <AssetIdentity symbol={a.symbol} size={28} compact />
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{a.venues.join(" · ")}</td>
                      <td className="num px-4 py-3 text-pos">{fmtUsd(a.longUsd, 0)}</td>
                      <td className="num px-4 py-3 text-neg">{fmtUsd(a.shortUsd, 0)}</td>
                      <td className="num px-4 py-3">{fmtUsd(a.grossUsd, 0)}</td>
                      <td className={`num px-4 py-3 ${a.netUsd >= 0 ? "text-pos" : "text-neg"}`}>
                        {fmtSigned(a.netUsd)}
                      </td>
                      <td className={`num px-4 py-3 ${toneFor(a.unrealizedPnlUsd)}`}>
                        {fmtSigned(a.unrealizedPnlUsd)}
                      </td>
                      <td className="px-4 py-3">
                        <Tag
                          tone={
                            a.sameDirectionDuplicate
                              ? "warn"
                              : a.duplicateExposure
                                ? "info"
                                : "neutral"
                          }
                        >
                          {exposureStateLabel(a.sameDirectionDuplicate, a.duplicateExposure, ru)}
                        </Tag>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                      {ru ? "Нет позиций для агрегации." : "No positions to aggregate."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel
          title={ru ? "Если venue исчезнет" : "If a venue disappears"}
          subtitle={
            ru
              ? "Сколько gross exposure окажется недоступно"
              : "How much gross exposure becomes trapped"
          }
        >
          <div className="space-y-2">
            {outages.length ? (
              outages.map((o, i) => (
                <div
                  key={o.venue}
                  className={`rounded-xl border p-3 ${i === 0 ? "border-warn/25 bg-warn/[.035]" : "border-hairline bg-[#09090b]"}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold capitalize">{o.venue}</span>
                    <Tag tone={riskTone(o.severity)}>{riskLabel(o.severity, ru)}</Tag>
                  </div>
                  <div className="mt-3 flex items-end justify-between">
                    <div>
                      <div className="num text-2xl font-semibold">
                        {o.trappedExposurePct.toFixed(1)}%
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {fmtUsd(o.trappedExposureUsd, 0)}{" "}
                        {ru ? "под риском доступности" : "availability exposure"}
                      </div>
                    </div>
                    <div className="max-w-[45%] text-right text-[10px] text-muted-foreground">
                      {o.affectedSymbols.slice(0, 5).join(" · ") || "—"}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-xs text-muted-foreground">
                {ru
                  ? "Нет подключённой площадки для такой проверки."
                  : "No connected venue is available for this check."}
              </div>
            )}
          </div>
        </Panel>
      </section>
      <section id="veto-portfolio-venues" className="portfolio-infrastructure-stage grid gap-3 lg:grid-cols-[1.15fr_.85fr]">
        <Panel
          title={ru ? "Подключения площадок" : "Venue connections"}
          subtitle={
            ru ? "Состояние read-only источников" : "State of every read-only account source"
          }
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {venueCards.map((v) => (
              <div key={v.venue} className="rounded-xl border border-hairline bg-[#09090b] p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="grid size-8 place-items-center rounded-lg border border-hairline bg-surface-2">
                      <DatabaseZap className="size-4 text-primary" />
                    </span>
                    <span className="text-sm font-semibold capitalize">{v.venue}</span>
                  </div>
                  <Tag tone={v.account ? "pos" : v.configured ? "warn" : "neutral"}>
                    {venueStateLabel(Boolean(v.account), v.configured, ru)}
                  </Tag>
                </div>
                {v.account ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <span className="text-muted-foreground">Equity</span>
                    <span className="num text-right">{fmtUsd(v.account.equityUsd)}</span>
                    <span className="text-muted-foreground">Positions</span>
                    <span className="num text-right">{v.account.positions.length}</span>
                  </div>
                ) : (
                  <p className="mt-3 text-[11px] leading-4 text-muted-foreground">
                    {v.configured
                      ? ru
                        ? "Источник требует обновления. Детали доступны в технической диагностике."
                        : "This source needs refresh. Details are available in Technical diagnostics."
                      : ru
                        ? "Добавьте read-only server credentials."
                        : "Add read-only server credentials."}
                  </p>
                )}
              </div>
            ))}
          </div>
          <button
            onClick={() => void state.refreshServerAccounts()}
            className="mt-3 flex items-center gap-2 rounded-xl border border-hairline bg-surface px-3 py-2 text-xs hover:bg-surface-2"
          >
            <RefreshCw className="size-3.5" />
            {ru ? "Обновить подключения" : "Refresh connections"}
          </button>
        </Panel>
        <Panel
          title={ru ? "Что требует внимания" : "What needs attention"}
          subtitle={
            ru
              ? "Факторы, способные изменить следующее решение"
              : "Factors that can change the next decision"
          }
        >
          <div className="space-y-2">
            {crossWarnings.map((warning, i) => (
              <div
                key={`${warning}-${i}`}
                className={`rounded-lg border px-3 py-2 text-xs ${warning.startsWith("No ") ? "border-pos/20 bg-pos/[.04] text-pos" : "border-warn/20 bg-warn/[.04] text-warn"}`}
              >
                {warning}
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
              <Activity className="size-4 text-info" />
              <div className="mt-2 label-xs">Long exposure</div>
              <div className="num mt-1 text-xl">{fmtUsd(risk.longExposureUsd, 0)}</div>
            </div>
            <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
              <ShieldAlert className="size-4 text-neg" />
              <div className="mt-2 label-xs">Short exposure</div>
              <div className="num mt-1 text-xl">{fmtUsd(risk.shortExposureUsd, 0)}</div>
            </div>
          </div>
        </Panel>
      </section>
      <div id="veto-portfolio-positions" className="veto-portfolio-positions-anchor">
      <Panel
        className="portfolio-positions-ledger"
        title={ru ? "Открытые позиции — все площадки" : "Open positions — all venues"}
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-hairline text-left">
                {(ru
                  ? [
                      "Площадка",
                      "Рынок",
                      "Сторона",
                      "Notional",
                      "Вход",
                      "Mark",
                      "Плечо",
                      "Ликвидация",
                      "P&L",
                    ]
                  : [
                      "Venue",
                      "Market",
                      "Side",
                      "Notional",
                      "Entry",
                      "Mark",
                      "Lev",
                      "Liquidation",
                      "P&L",
                    ]
                ).map((h) => (
                  <th key={h} className="label-xs px-4 py-3 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {positions.length ? (
                positions.map((p, i) => (
                  <tr
                    key={`${p.venue}-${p.symbol}-${i}`}
                    className="border-b border-hairline last:border-0 hover:bg-surface-2/40"
                  >
                    <td className="px-4 py-3 capitalize text-muted-foreground">{p.venue}</td>
                    <td className="px-4 py-3">
                      <AssetIdentity symbol={p.symbol} size={28} compact />
                    </td>
                    <td className="px-4 py-3">
                      <Tag tone={p.side === "LONG" ? "pos" : "neg"}>{p.side}</Tag>
                    </td>
                    <td className="num px-4 py-3">{fmtUsd(p.notionalUsd, 0)}</td>
                    <td className="num px-4 py-3">${fmtPrice(p.entryPrice)}</td>
                    <td className="num px-4 py-3">
                      {p.markPrice ? `$${fmtPrice(p.markPrice)}` : "—"}
                    </td>
                    <td className="num px-4 py-3">{p.leverage.toFixed(1)}×</td>
                    <td className="num px-4 py-3 text-warn">
                      {p.liquidationPrice ? `$${fmtPrice(p.liquidationPrice)}` : "—"}
                    </td>
                    <td className={`num px-4 py-3 ${toneFor(p.unrealizedPnlUsd)}`}>
                      {fmtSigned(p.unrealizedPnlUsd)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-muted-foreground">
                    {ru ? "Нет подключённых позиций." : "No connected positions."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
      </div>
    </div>
  );
}
