import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, RefreshCw, ShieldCheck } from "lucide-react";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { EmptyState, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import { reconstructTrades } from "@/domain/trade-reconstruction";
import { fmtPrice, fmtSigned, fmtUsd, toneFor } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/journal/$trade")({
  head: () => ({
    meta: [
      { title: "Trade Reconstruction — VETO" },
      {
        name: "description",
        content: "Observed trade reconstruction from connected execution evidence.",
      },
    ],
  }),
  component: TradeReplay,
});

function durationLabel(minutes: number, ru: boolean) {
  if (minutes < 60) return `${Math.round(minutes)} ${ru ? "мин" : "min"}`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(1)} ${ru ? "ч" : "h"}`;
  return `${(minutes / 1440).toFixed(1)} ${ru ? "д" : "d"}`;
}

function TradeReplay() {
  const { trade: id } = Route.useParams();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const ledger = useConsolidatedLedger();
  const trades = reconstructTrades(ledger.hyper.snapshot?.fills ?? []);
  const trade = trades.find((item) => item.id === id);

  if (!trade) {
    const syncing = ledger.ledgerStatus === "LOADING";
    return (
      <div className="veto-journal-detail-workspace space-y-4">
        <Link
          to="/journal"
          className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          {ru ? "Назад в журнал" : "Back to journal"}
        </Link>
        <EmptyState
          title={
            syncing
              ? (ru ? "Синхронизируем исполнения" : "Syncing executions")
              : (ru ? "Сделка не найдена в подключённых данных" : "Trade not found in connected data")
          }
          hint={
            syncing
              ? (ru ? "VETO собирает последние fills и восстанавливает закрытые циклы позиции." : "VETO is loading the latest fills and reconstructing closed position cycles.")
              : (ru ? "Эта страница больше не использует demo history. Подключите Hyperliquid read-only evidence или откройте сделку из живого журнала." : "This page no longer uses demo history. Connect Hyperliquid read-only evidence or open a trade from the live journal.")
          }
        />
      </div>
    );
  }

  const entry = trade.averageEntry;
  const exit = trade.averageExit;
  const favorable = trade.side === "LONG" ? exit >= entry : exit <= entry;
  const executionDeltaPct = entry > 0 ? ((exit - entry) / entry) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/journal"
            className="grid size-9 place-items-center rounded-xl border border-hairline hover:bg-surface-2"
            aria-label={ru ? "Назад в журнал" : "Back to journal"}
          >
            <ArrowLeft className="size-4" />
          </Link>
          <AssetIdentity symbol={trade.coin} size={38} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold">{trade.coin}</h1>
              <Tag tone={trade.side === "LONG" ? "pos" : "neg"}>{trade.side}</Tag>
              <Tag tone="info">{ru ? "Восстановлено из fills" : "Reconstructed from fills"}</Tag>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {new Date(trade.openedAt).toLocaleString()} → {new Date(trade.closedAt).toLocaleString()}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void ledger.refreshLedger()}
          className="inline-flex items-center gap-2 rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2"
        >
          <RefreshCw className={`size-3.5 ${ledger.ledgerStatus === "LOADING" ? "animate-spin" : ""}`} />
          {ru ? "Обновить evidence" : "Refresh evidence"}
        </button>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Panel bodyClassName="p-4"><Stat label={ru ? "Средний вход" : "Avg entry"} value={fmtPrice(entry)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Средний выход" : "Avg exit"} value={fmtPrice(exit)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Входной notional" : "Entry notional"} value={fmtUsd(trade.entryNotional, 0)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Net P&L" : "Net P&L"} value={fmtSigned(trade.netPnl)} tone={toneFor(trade.netPnl)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Доходность входа" : "Return on entry"} value={`${trade.returnOnEntryPct >= 0 ? "+" : ""}${trade.returnOnEntryPct.toFixed(2)}%`} tone={toneFor(trade.returnOnEntryPct)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Длительность" : "Duration"} value={durationLabel(trade.durationMin, ru)} /></Panel>
      </section>

      <div className="grid gap-3 xl:grid-cols-[1.25fr_.75fr]">
        <Panel
          title={ru ? "Наблюдаемое исполнение" : "Observed execution"}
          subtitle={ru ? "Только факты из подключённых fills — без синтетического графика" : "Connected fills only — no synthetic market chart"}
        >
          <div className="rounded-2xl border border-hairline bg-black/20 p-5">
            <div className="grid gap-5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
              <div>
                <div className="label-xs">{ru ? "ВХОД" : "ENTRY"}</div>
                <div className="num mt-2 text-3xl font-semibold">{fmtPrice(entry)}</div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {fmtUsd(trade.entryNotional, 0)} · {trade.scaleIns} {ru ? "добавлений" : "scale-ins"}
                </div>
              </div>
              <ArrowUpRight className={`hidden size-5 sm:block ${favorable ? "text-pos" : "text-neg"}`} />
              <div className="sm:text-right">
                <div className="label-xs">{ru ? "ВЫХОД" : "EXIT"}</div>
                <div className={`num mt-2 text-3xl font-semibold ${favorable ? "text-pos" : "text-neg"}`}>{fmtPrice(exit)}</div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {executionDeltaPct >= 0 ? "+" : ""}{executionDeltaPct.toFixed(2)}% price move · {trade.scaleOuts} {ru ? "частичных выходов" : "scale-outs"}
                </div>
              </div>
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-hairline p-3"><div className="label-xs">FILLS</div><div className="num mt-2 text-xl">{trade.fillCount}</div></div>
            <div className="rounded-xl border border-hairline p-3"><div className="label-xs">{ru ? "КОМИССИИ" : "FEES"}</div><div className="num mt-2 text-xl">{fmtUsd(trade.fees)}</div></div>
            <div className="rounded-xl border border-hairline p-3"><div className="label-xs">{ru ? "REALIZED P&L" : "REALIZED P&L"}</div><div className={`num mt-2 text-xl ${toneFor(trade.realizedPnl) ?? ""}`}>{fmtSigned(trade.realizedPnl)}</div></div>
          </div>
        </Panel>

        <Panel
          title={ru ? "Что VETO может доказать" : "What VETO can prove"}
          subtitle={ru ? "Граница между наблюдаемым фактом и интерпретацией" : "Boundary between observed fact and interpretation"}
        >
          <div className="space-y-3 text-xs leading-5">
            {[
              ru ? "Время открытия и закрытия восстановлено из реальных fills." : "Open and close times are reconstructed from observed fills.",
              ru ? "Средние цены учитывают scale-in и scale-out." : "Average prices account for scale-ins and scale-outs.",
              ru ? "Realized P&L и комиссии приходят из execution evidence." : "Realized P&L and fees come from execution evidence.",
            ].map((item) => (
              <div key={item} className="flex gap-2 rounded-xl border border-pos/15 bg-pos/[.025] p-3">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-pos" />
                <span>{item}</span>
              </div>
            ))}
            <div className="rounded-xl border border-hairline bg-white/[.015] p-3 text-muted-foreground">
              {ru
                ? "VETO не придумывает стратегию, эмоциональное состояние, stop/TP или AI-review, если эти данные не были зафиксированы во время сделки."
                : "VETO does not invent strategy, emotional state, stop/TP or an AI review when those facts were not captured at trade time."}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
