import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PublicNav } from "@/components/public/public-nav";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { useI18n } from "@/lib/i18n";
import type { ResearchResult, ResearchSymbol } from "@/domain/charts-paper-research";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";

type Journal = {
  observedAt: number;
  roundTripCostBps: number;
  markets: {
    symbol: ResearchSymbol;
    state: "CURRENT" | "STALE" | "PENDING";
    rows: ResearchResult[];
  }[];
};

export const Route = createFileRoute("/market-research")({
  head: () => ({meta: [
    {title: "Paper Research | VETO Charts"},
    {name: "description", content: "Prospective research on BTC, ETH and SOL using Hyperliquid data."},
  ]}),
  component: MarketResearch,
});

const percent = (bps: number | null) => bps === null ? "—" : (bps >= 0 ? "+" : "") + (bps / 100).toFixed(3) + "%";

function MarketResearch() {
  const ru = useI18n().locale === "ru";
  const [journal, setJournal] = useState<Journal | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  useEffect(() => {
    let stopped = false;
    let controller: AbortController | null = null;
    async function refresh() {
      if (document.hidden || controller) return;
      const request = new AbortController();
      controller = request;
      const timeout = window.setTimeout(() => request.abort(), 10_000);
      try {
        const response = await fetch("/api/charts-paper-research", {signal: request.signal, credentials: "omit"});
        if (!response.ok) throw Error("JOURNAL_UNAVAILABLE");
        const next = await response.json() as Journal;
        if (!stopped) {
          setJournal(next);
          setStatus("ready");
        }
      } catch {
        if (!stopped) setStatus("unavailable");
      } finally {
        window.clearTimeout(timeout);
        controller = null;
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 20_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const date = (ms: number) => new Date(ms).toLocaleString(ru ? "ru-RU" : "en-GB", {
    timeZone: "UTC", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }) + " UTC";
  const labels = {
    UP_TREND: ru ? "Восходящий режим по закрытым свечам" : "Uptrend on settled bars",
    DOWN_TREND: ru ? "Нисходящий режим по закрытым свечам" : "Downtrend on settled bars",
    RANGE: ru ? "Боковой режим по закрытым свечам" : "Range on settled bars",
    WIDE_SPREAD: ru ? "Спред в стакане шире 12 б. п." : "Order book spread above 12 bps",
  };
  const cost = journal?.roundTripCostBps ?? 10;

  return <div className="min-h-screen bg-[#0a0a0c] text-[#f5f5f6]">
    <PublicNav/>
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-10 sm:px-8">
      <Link to="/veto-charts" className="inline-block pb-5 text-sm text-[#d9acb5] underline">
        {ru ? "Открыть графики" : "Open charts"}
      </Link>
      <h1 className="text-3xl font-semibold sm:text-4xl">{ru ? "Проверка решений в Paper" : "Paper Research"}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/75">
        {ru
          ? "BTC, ETH и SOL · бессрочные контракты Hyperliquid. VETO фиксирует решение по закрытым свечам и свежему стакану, затем проверяет результат на следующей полностью будущей свече 5M."
          : "BTC, ETH and SOL · Hyperliquid perpetuals. VETO records a decision using settled candles and a fresh order book, then measures it on the next wholly future 5M bar."}
      </p>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/65">
        {ru
          ? `Сравнение с контрольным лонгом в том же окне. При WAIT и VETO результат фильтра равен нулю. Расчёт предполагает ${cost} б. п. совокупных расходов на вход и выход.`
          : `Compared with a reference long in the same window. WAIT and VETO have zero filter return. The simulation assumes ${cost} bps of total round-trip costs.`}
      </p>
      {status !== "ready" && <p role="status" className="mt-6 rounded-lg border border-white/15 p-4 text-sm">
        {status === "loading" ? (ru ? "Загружаю журнал…" : "Loading journal…")
          : (ru ? "Источник журнала недоступен. Последняя загруженная выборка может устареть." : "Journal unavailable. Any last loaded sample may be stale.")}
      </p>}
      <div className="mt-8 grid min-w-0 gap-4 lg:grid-cols-3">
        {journal?.markets.map(market => {
          const latest = market.rows[0];
          const chartHref = chartLinkForMarketContext(market.symbol, "5m", "changes");
          const finished = market.rows.filter(row => row.baseline_bps !== null && row.filtered_bps !== null);
          const average = (key: "baseline_bps" | "filtered_bps") => finished.length
            ? finished.reduce((sum, row) => sum + (row[key] ?? 0), 0) / finished.length : null;
          const current = market.state === "CURRENT" && status === "ready"
            && Date.now() - journal.observedAt < 45_000;
          return <section key={market.symbol} data-paper-market={market.symbol}
            className="min-w-0 rounded-xl border border-white/15 bg-[#141417] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{market.symbol}</h2>
              <span className="text-xs text-white/65">
                {current ? (ru ? "Свежие наблюдения" : "Current observations")
                  : latest ? (ru ? "История" : "History") : (ru ? "Ожидает данных" : "Awaiting data")}
              </span>
            </div>
            {latest && <div className="mt-2">
              <strong data-paper-decision>{latest.decision}</strong>
              <p className="mt-1 text-sm text-white/75">{labels[latest.reason]}</p>
              <p className="mt-1 text-xs text-white/65">{date(latest.close_ms)} · {formatVetoPrice(latest.close_price)} USD</p>
            </div>}
            <div className="mt-4 border-y border-white/10 py-3 text-xs">
              <p className="text-white/70">{ru ? "Завершённые окна в выборке" : "Completed windows in sample"} · {finished.length}</p>
              <dl className="mt-2 grid grid-cols-2 gap-2">
                <div><dt>{ru ? "Фильтр, среднее" : "Filter, mean"}</dt><dd data-paper-filter>{percent(average("filtered_bps"))}</dd></div>
                <div><dt>{ru ? "Контроль, среднее" : "Reference, mean"}</dt><dd>{percent(average("baseline_bps"))}</dd></div>
              </dl>
            </div>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed">
              {market.rows.slice(0, 6).map(row => <li key={row.close_ms} className="flex flex-wrap justify-between gap-x-2">
                <span>{date(row.close_ms)} · {row.decision}</span>
                <span className="text-white/75">{row.filtered_bps === null
                  ? (ru ? "Ожидает расчёта" : "Pending")
                  : percent(row.filtered_bps) + " / " + percent(row.baseline_bps)}</span>
              </li>)}
            </ol>
            {chartHref && <a href={localizedPublicHref(chartHref, ru ? "ru" : "en")}
              className="mt-3 inline-flex min-h-11 items-center rounded-md border border-white/20 px-3 text-xs font-semibold hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2"
              aria-label={(ru ? "Сравнить текущие закрытые свечи 5M · " : "Compare current settled 5M bars · ") + market.symbol}>
              {ru ? "Сравнить свечи 5M в Charts" : "Compare 5M bars in Charts"} ↗
            </a>}
          </section>;
        })}
      </div>
    </main>
  </div>;
}
