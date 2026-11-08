import { useEffect, useState } from "react";
import {
  collectVetoDerivatives, parseDerivativesEnvelope, summarizeVetoFunding,
  type DerivativesEnvelope,
} from "@/data/market/veto-derivatives-context";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import "./veto-derivatives-panel.css";

type LoadState = { result: DerivativesEnvelope | null; loading: boolean };
const money = (n: number) => n >= 1e9 ? (n / 1e9).toFixed(2) + "B"
  : n >= 1e6 ? (n / 1e6).toFixed(2) + "M"
  : n >= 1e3 ? (n / 1e3).toFixed(1) + "K"
  : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
const pct = (n: number) => (n * 100).toFixed(4) + "%";

export function VetoDerivativesPanel({
  symbol, market, enabled, ru,
}: {
  symbol: string; market: VetoMarket | null; enabled: boolean; ru: boolean;
}) {
  const [state, setState] = useState<LoadState>({result:null,loading:false});
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const tick = () => setClock(Date.now());
    const interval = window.setInterval(tick, 10_000);
    const offline = () => { tick(); setState({result:null,loading:false}); };
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const eligible = enabled && !!market && market.coin === symbol && market.kind === "perp" &&
    (symbol === "BTC" || symbol === "ETH" || symbol === "SOL");
  useEffect(() => {
    setState({result:null,loading:eligible});
    if (!eligible) return;
    let closed = false;
    let busy = false;
    let controller: AbortController | null = null;
    const load = async () => {
      if (closed || busy || document.visibilityState === "hidden" || !navigator.onLine) return;
      busy = true;
      const pending = new AbortController();
      controller = pending;
      try {
        let parsed: DerivativesEnvelope | null = null;
        try {
          const timeout = window.setTimeout(() => pending.abort(), 6_000);
          try {
            const res = await fetch("/api/charts-derivatives?symbol=" + symbol, {
              method: "GET", cache: "no-store", credentials: "omit", signal: pending.signal,
              headers: { Accept: "application/json" },
            });
            if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
              const body = await res.text();
              if (body.length <= 30_000)
                parsed = parseDerivativesEnvelope(JSON.parse(body) as unknown, symbol, Date.now());
            }
          } finally { window.clearTimeout(timeout); }
        } catch { /* Static Vite preview has no server route. */ }
        if (!parsed && !closed) {
          // Public Hyperliquid direct observation; no Binance/Bybit browser
          // requests and no fabricated "all venues connected" when server is off.
          parsed = await collectVetoDerivatives(symbol, Date.now(), fetch, ["Hyperliquid"]);
        }
        if (!closed && parsed)
          setState({result:parseDerivativesEnvelope(parsed, symbol, Date.now()),loading:false});
      } catch {
        if (!closed) setState({result:null,loading:false});
      } finally {
        busy = false;
        if (controller === pending) controller = null;
      }
    };
    void load();
    const poll = window.setInterval(() => void load(), 30_000);
    const resume = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      closed = true; controller?.abort(); window.clearInterval(poll);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [symbol, eligible]);
  // A tab left open during network loss must not keep advertising old OI as LIVE.
  const result = state.result && parseDerivativesEnvelope(state.result, symbol, clock)
    ? state.result : null;
  const funding = summarizeVetoFunding(result);
  return <section className="v67-derivatives" data-v67-derivatives
    data-v67-evidence-state={!eligible ? "NOT_APPLICABLE"
      : result?.rows.length ? (result.unavailable.length ? "PARTIAL" : "OBSERVED")
      : "UNAVAILABLE"}>
    <div className="v67-derivatives-head">
      <strong>VETO / DERIVATIVES</strong>
      <span>{!eligible ? (ru ? "НЕДОСТУПНО" : "NOT APPLICABLE")
        : state.loading ? (ru ? "ЗАГРУЗКА" : "LOADING")
        : result?.rows.length ? (result.unavailable.length ? "PARTIAL" : "OBSERVED")
        : "UNAVAILABLE"}</span>
    </div>
    <p>{ru
      ? "Наблюдаемые OI и funding разных бирж. Только текущие рыночные данные, не прогноз и не решение движка VETO."
      : "Observed OI and funding across venues. Current market context only; not a forecast or VETO Engine verdict."}</p>
    {!eligible ? <p className="v67-derivatives-muted">{ru
      ? "Доступно для проверенных BTC, ETH, SOL perpetual только в LIVE, не в Time Machine."
      : "Verified BTC, ETH, SOL perpetual markets in LIVE only, never historical Replay."}</p>
      : !result?.rows.length ? <p className="v67-derivatives-muted">{ru
          ? "Не удалось подтвердить данные. Показатели не подставляются."
          : "No verifiable provider data. Values are withheld."}</p>
      : <div className="v67-derivatives-rows">
          {result.rows.map(row =>
            <article key={row.venue} className="v67-derivatives-row">
              <header>
                <strong>{row.venue}</strong>
                <small>{row.instrument} · {row.quote}</small>
              </header>
              <div className="v67-derivatives-stats">
                <div><span>OI {row.quote}</span><b>{money(row.openInterestNotional)}</b></div>
                <div><span>Funding / {row.fundingPeriod === "1h" ? "1h" : (ru ? "период биржи" : "venue period")}</span>
                  <b data-v67-rate={row.fundingRate > 0 ? "positive" : row.fundingRate < 0 ? "negative" : "neutral"}>
                    {pct(row.fundingRate)}
                  </b></div>
                <div><span>{ru ? "Mark price" : "Mark price"}</span><b>{money(row.markPrice)}</b></div>
              </div>
              <small className="v67-derivatives-provenance">
                {row.timeProvenance === "EXCHANGE" ? (ru ? "Биржевое время" : "Exchange time") :
                  (ru ? "Время получения, не время биржи" : "Received time, not exchange time")}
                {" · "}{new Date(row.observedAt).toISOString().slice(11,19)} UTC
                {" · "}{row.source}
              </small>
            </article>)}
        </div>}
    {!!result?.unavailable.length && <p className="v67-derivatives-muted">
      {ru ? "Нет подтверждённых данных: " : "Unverified venues: "}
      {result.unavailable.join(", ")}.
    </p>}
    {!!result?.rows.length && <div className="v67-funding-insight" data-v67-funding={funding.state}>
      <strong>VETO / FUNDING CONTEXT</strong>
      <p>{funding.state === "SINGLE" ? (ru
        ? "Одна подтверждённая биржа. Межбиржевой вывод пока невозможен."
        : "One verified venue. Cross-venue context unavailable.")
        : funding.state === "POSITIVE" ? (ru
          ? "Положительный funding на всех проверенных площадках."
          : "Positive funding on all verified venues.")
        : funding.state === "NEGATIVE" ? (ru
          ? "Отрицательный funding на всех проверенных площадках."
          : "Negative funding on all verified venues.")
        : funding.state === "DIVERGENT" ? (ru
          ? "Знаки funding расходятся между площадками."
          : "Funding signs diverge across venues.")
        : funding.state === "MIXED" ? (ru
          ? "Нет однозначного совпадения знаков funding."
          : "No uniform funding sign across venues.")
        : (ru ? "Недостаточно источников." : "Insufficient evidence.")}</p>
      <small>{ru ? "Наблюдения: " : "Observed venues: "}{funding.observed}
        {" · +"}{funding.positive}{" / −"}{funding.negative}{" / 0 "}{funding.flat}
        {" · "}{ru
          ? "Сравнивается только знак, не величина или период. Не торговый сигнал."
          : "Signs only, not rates or periods. Not a trading signal."}</small>
    </div>}
    <p className="v67-derivatives-disclaimer">{ru
      ? "OI по площадкам не суммируется: разные контракты и валюты котировки. Funding с различными интервалами не сравнивается напрямую. Никаких торговых рекомендаций. Исторические выводы не меняются."
      : "No aggregated cross-venue OI: contracts and quote units differ. Funding intervals may differ. Not trading advice. Historical evidence is unchanged."}</p>
  </section>;
}
