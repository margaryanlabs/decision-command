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
  const [refreshKey, setRefreshKey] = useState(0);
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const tick = () => setClock(Date.now());
    const interval = window.setInterval(tick, 10_000);
    const offline = () => tick();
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
    const canObserve = () => document.visibilityState === "visible" && navigator.onLine;
    setState({result:null,loading:eligible && canObserve()});
    if (!eligible) return;
    let closed = false;
    let controller: AbortController | null = null;
    const pause = () => {
      const previous = controller;
      controller = null;
      previous?.abort();
      setClock(Date.now());
      setState({result:null,loading:false});
    };
    const load = async () => {
      if (closed || controller || !canObserve()) return;
      const pending = new AbortController();
      controller = pending;
      const isCurrent = () => !closed && controller === pending && canObserve();
      setState(previous => previous.result ? previous : {result:null,loading:true});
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
        if (!parsed && isCurrent()) {
          // Public Hyperliquid direct observation; no Binance/Bybit browser
          // requests and no fabricated "all venues connected" when server is off.
          parsed = await collectVetoDerivatives(symbol, Date.now(), fetch, ["Hyperliquid"]);
        }
        if (isCurrent()) {
          const now = Date.now();
          setClock(now);
          setState({result:parsed ? parseDerivativesEnvelope(parsed, symbol, now) : null,loading:false});
        }
      } catch {
        if (isCurrent()) {
          setClock(Date.now());
          setState({result:null,loading:false});
        }
      } finally {
        if (controller === pending) controller = null;
      }
    };
    void load();
    const poll = window.setInterval(() => void load(), 30_000);
    const reconcile = () => { if (canObserve()) void load(); else pause(); };
    document.addEventListener("visibilitychange", reconcile);
    window.addEventListener("online", reconcile);
    window.addEventListener("offline", reconcile);
    return () => {
      closed = true; controller?.abort(); controller = null; window.clearInterval(poll);
      document.removeEventListener("visibilitychange", reconcile);
      window.removeEventListener("online", reconcile);
      window.removeEventListener("offline", reconcile);
    };
  }, [symbol, eligible, refreshKey]);
  // A tab left open during network loss must not keep advertising old OI as LIVE.
  const active=eligible&&(typeof document==="undefined"||document.visibilityState==="visible")&&(typeof navigator==="undefined"||navigator.onLine);
  const result = active && state.result && parseDerivativesEnvelope(state.result, symbol, clock)
    ? state.result : null;
  const funding = summarizeVetoFunding(result, clock);
  return <section className="v67-derivatives" data-v67-derivatives
    data-v67-evidence-state={!eligible ? "NOT_APPLICABLE"
      : result?.rows.length ? (result.unavailable.length ? "PARTIAL" : "OBSERVED")
      : "UNAVAILABLE"}>
    <div className="v67-derivatives-head">
      <strong>{ru?"VETO / ДЕРИВАТИВЫ":"VETO / DERIVATIVES"}</strong>
      <span>{!eligible ? (ru ? "НЕДОСТУПНО" : "NOT APPLICABLE")
        : !active ? (ru?"ПАУЗА":"PAUSED")
        : state.loading ? (ru ? "ЗАГРУЗКА" : "LOADING")
        : result?.rows.length ? (ru ? "ПОДТВЕРЖДЁННЫЙ СРЕЗ" : "VERIFIED SNAPSHOT")
        : (ru ? "НЕТ АКТУАЛЬНЫХ ДАННЫХ" : "CURRENT DATA UNAVAILABLE")}</span>
    </div>
    <p>{ru
      ? "Открытый интерес, funding и цена маркировки по подключённым биржам. Данные обновляются автоматически."
      : "Open interest, funding and mark price across connected venues. Automatically refreshed."}</p>
    {!eligible ? <p className="v67-derivatives-muted">{ru
      ? "Выберите BTC, ETH или SOL perpetual, чтобы изучить позиции и финансирование."
      : "Select BTC, ETH or SOL perpetual to review positioning and funding."}</p>
      : !result?.rows.length ? <div className="v67-derivatives-recovery" role="status">
          <p className="v67-derivatives-muted">{!active
            ? (ru ? "Обновления приостановлены до возвращения в активную вкладку с сетью." : "Updates are paused until this tab is visible and online.")
            : state.loading ? (ru ? "Проверяем источники деривативов." : "Checking derivatives sources.")
            : (ru ? "Нет подтверждённого среза. Повторная проверка идёт автоматически." : "No verified snapshot. Automatic retry is active.")}</p>
          <button type="button" disabled={!active || state.loading}
            onClick={() => setRefreshKey(value => value + 1)}>
            {ru ? "Обновить сейчас" : "Retry now"}
          </button>
        </div>
      : <div className="v67-derivatives-rows">
          {result.rows.map(row =>
            <article key={row.venue} className="v67-derivatives-row">
              <header>
                <strong>{row.venue}</strong>
                <small>{row.instrument} · {row.quote}</small>
              </header>
              <div className="v67-derivatives-stats">
                <div><span>{ru?"Открытый интерес":"Open interest"} · {row.quote}</span><b>{money(row.openInterestNotional)}</b></div>
                <div><span>Funding / {row.fundingPeriod === "1h" ? "1h" : (ru ? "период биржи" : "venue period")}</span>
                  <b data-v67-rate={row.fundingRate > 0 ? "positive" : row.fundingRate < 0 ? "negative" : "neutral"}>
                    {pct(row.fundingRate)}
                  </b></div>
                <div><span>{ru ? "Расчётная цена (Mark)" : "Mark price"}</span><b>{money(row.markPrice)}</b></div>
              </div>
              <small className="v67-derivatives-provenance">
                {row.timeProvenance === "EXCHANGE" ? (ru ? "Биржевое время" : "Exchange time") :
                  (ru ? "Время получения, не время биржи" : "Received time, not exchange time")}
                {" · "}{new Date(row.observedAt).toISOString().slice(11,19)} UTC · {Math.max(0,Math.floor((clock-row.observedAt)/1000))}{ru?" с":"s"}
                </small>
              <details className="v67-derivatives-source-detail">
                <summary>{ru ? "Источник наблюдения" : "Observation source"}</summary>
                <code>{row.source}</code>
              </details>
            </article>)}
        </div>}
    {!!result?.unavailable.length && <details className="v67-derivatives-sources">
      <summary>{ru ? "Покрытие бирж и ограничения" : "Venue coverage and limits"}</summary>
      <p>{ru ? "Дополнительные площадки пока не участвуют в расчёте: " :
        "Additional venues are not included in this calculation: "}
        {result.unavailable.join(", ")}.</p>
      <p>{ru ? "VETO не объединяет несовместимые контракты и не подменяет их данными другой биржи." :
        "VETO does not merge incompatible contracts or substitute another venue's quotes."}</p>
    </details>}
    {!!result?.rows.length && <div className="v67-funding-insight" data-v67-funding={funding.state}>
      <strong>{ru?"VETO / СТАВКИ ФИНАНСИРОВАНИЯ":"VETO / FUNDING CONTEXT"}</strong>
      <p>{funding.state === "SINGLE" ? (ru
        ? "Funding по выбранной площадке наблюдается; межбиржевая оценка активируется при подключении следующих источников."
        : "Funding is observed for this venue; cross-venue comparison activates when further sources are connected.")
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
    <details className="v67-derivatives-sources">
      <summary>{ru ? "Методика расчёта" : "Calculation methodology"}</summary>
      <p>{ru
        ? "OI разных контрактов не суммируется. Funding разных периодов сравнивается только по знаку. Это рыночный контекст, а не команда на сделку. Исторические данные не изменяются."
        : "OI of different contracts is not summed. Different funding periods are compared only by sign. This is market context, not an order. Historical history remains unchanged."}</p>
    </details>
  </section>;
}
