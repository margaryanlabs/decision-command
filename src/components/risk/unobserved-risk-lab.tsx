import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Calculator, EyeOff, LockKeyhole, Radio, ShieldAlert } from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import type { MarketConnectionState } from "@/data/market/types";
import type { MarketSnapshot, TradeSide } from "@/domain/trading";
import { fmtCompact, fmtPct, fmtPrice, toneFor } from "@/lib/format";

type MarketFeed = {
  markets: MarketSnapshot[];
  provider: string;
  connection: MarketConnectionState;
  updatedAt: number;
};

type SandboxVerdict = "STRUCTURE CLEAR" | "REVIEW INPUTS" | "BLOCK STRUCTURE";

const verdictTone = (verdict: SandboxVerdict): "pos" | "warn" | "neg" =>
  verdict === "STRUCTURE CLEAR" ? "pos" : verdict === "REVIEW INPUTS" ? "warn" : "neg";
const verdictLabel = (verdict: SandboxVerdict, ru: boolean) =>
  verdict === "STRUCTURE CLEAR"
    ? (ru ? "Структура выглядит безопасно" : "Structure looks controlled")
    : verdict === "REVIEW INPUTS"
      ? (ru ? "Проверьте параметры" : "Review the inputs")
      : (ru ? "Структура слишком рискованна" : "Structure is too aggressive");

function NumericInput({
  label,
  value,
  min,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  step: number;
  suffix: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="label-xs">{label}</span>
      <div className="mt-1.5 flex h-11 items-center rounded-xl border border-hairline bg-[#09090b] px-3 focus-within:border-primary/35">
        <input
          type="number"
          value={value}
          min={min}
          step={step}
          onChange={(event) => onChange(Number(event.target.value))}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        <span className="ml-2 text-[10px] text-muted-foreground">{suffix}</span>
      </div>
    </label>
  );
}

export function UnobservedRiskLab({ ru, live }: { ru: boolean; live: MarketFeed }) {
  const [symbol, setSymbol] = useState("BTC");
  const [side, setSide] = useState<TradeSide>("LONG");
  const [equity, setEquity] = useState(100_000);
  const [notional, setNotional] = useState(10_000);
  const [stopPct, setStopPct] = useState(2);
  const [leverage, setLeverage] = useState(2);
  const selected = live.markets.find((market) => market.symbol === symbol) ?? live.markets[0];
  const safeEquity = Math.max(0, equity);
  const safeNotional = Math.max(0, notional);
  const safeStopPct = Math.max(0, stopPct);
  const safeLeverage = Math.max(1, leverage);
  const riskUsd = safeNotional * (safeStopPct / 100);
  const riskPct = safeEquity > 0 ? (riskUsd / safeEquity) * 100 : 100;
  const exposurePct = safeEquity > 0 ? (safeNotional / safeEquity) * 100 : 100;
  const marginRequired = safeNotional / safeLeverage;
  const verdict: SandboxVerdict =
    !selected?.price || safeEquity <= 0 || riskPct > 2 || exposurePct > 50 || safeLeverage > 5
      ? "BLOCK STRUCTURE"
      : riskPct > 1 || exposurePct > 25 || safeLeverage > 3
        ? "REVIEW INPUTS"
        : "STRUCTURE CLEAR";
  const observed = live.connection === "LIVE";
  const providerLabel = `${live.provider.toUpperCase()} · ${observed ? (ru ? "живые данные" : "live") : live.connection === "CONNECTING" ? (ru ? "подключается" : "connecting") : (ru ? "ожидаем данные" : "waiting")}`;
  const missingLayers = [
    ru ? "Текущая экспозиция и portfolio heat" : "Current exposure and portfolio heat",
    ru ? "Корреляционные кластеры" : "Correlation clusters",
    ru ? "Drawdown и поведенческий baseline" : "Drawdown and behavioral baseline",
    ru
      ? "Liquidation proximity и venue concentration"
      : "Liquidation proximity and venue concentration",
  ];

  return (
    <div className="veto-risk-workspace veto-risk-workspace--lab space-y-3 rise">
      <section className="overflow-hidden rounded-[1.6rem] border border-white/[.08] bg-[#08090b]">
        <div className="grid xl:grid-cols-[minmax(0,1.2fr)_380px]">
          <div className="p-5 sm:p-6 lg:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="veto-kicker">VETO / RISK LAB</span>
              <Tag tone="info">{ru?"РУЧНОЙ СЦЕНАРИЙ":"MANUAL SCENARIO"}</Tag>
              <Tag tone={observed ? "pos" : "warn"}>{providerLabel}</Tag>
            </div>
            <h1 className="mt-5 max-w-4xl text-3xl font-semibold leading-tight tracking-[-.045em] sm:text-4xl">
              {ru
                ? "Портфель не наблюдается. Можно проверить структуру сделки — но не утверждать риск."
                : "Portfolio is not observed. Test trade structure, but do not approve portfolio risk."}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "VETO использует только введённые вручную капитал, размер, stop и плечо. Корреляция, drawdown и существующие позиции остаются заблокированы до read-only подключения."
                : "VETO uses only manually entered equity, size, stop and leverage. Correlation, drawdown and existing positions remain locked until a read-only account is connected."}
            </p>
            <Link
              to="/account"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground"
            >
              {ru ? "Подключить read-only портфель" : "Connect read-only portfolio"}
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="border-t border-white/[.07] bg-white/[.018] p-5 sm:p-6 xl:border-l xl:border-t-0">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="label-xs">{ru ? "ОЦЕНКА СЦЕНАРИЯ" : "SCENARIO CHECK"}</div>
                <div className="mt-3 text-2xl font-semibold tracking-[-.035em]">{verdictLabel(verdict,ru)}</div>
              </div>
              <Tag tone={verdictTone(verdict)}>{riskPct.toFixed(2)}% {ru?"риск":"risk"}</Tag>
            </div>
            <Meter
              value={Math.min(100, riskPct * 50)}
              tone={verdictTone(verdict)}
              className="mt-5"
            />
            <p className="mt-4 text-[11px] leading-5 text-muted-foreground">
              {ru
                ? "Это оценка введённой структуры, а не разрешение на сделку. Без портфеля финальный verdict всегда недоступен."
                : "This evaluates the entered structure, not permission to trade. A final verdict is unavailable without the portfolio."}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-4">
          <Stat
            label={`${selected?.symbol ?? "—"} / USD`}
            value={selected?.price ? `$${fmtPrice(selected.price)}` : "—"}
            sub={providerLabel}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Ручной капитал" : "Manual equity"}
            value={fmtCompact(safeEquity)}
            sub={ru?"ручной ввод":"manual input"}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Риск до stop" : "Risk to stop"}
            value={fmtCompact(riskUsd)}
            sub={`${riskPct.toFixed(2)}% ${ru ? "капитала" : "of equity"}`}
            tone={riskPct > 2 ? "text-neg" : riskPct > 1 ? "text-warn" : "text-pos"}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Доля позиции" : "Position exposure"}
            value={`${exposurePct.toFixed(1)}%`}
            sub={`${safeLeverage.toFixed(1)}× leverage`}
            tone={exposurePct > 50 ? "text-neg" : exposurePct > 25 ? "text-warn" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Требуемая маржа" : "Required margin"}
            value={fmtCompact(marginRequired)}
            sub={ru ? "без учёта venue fees" : "venue fees excluded"}
          />
        </Panel>
      </section>

      <section className="grid gap-3 2xl:grid-cols-[.95fr_1.05fr]">
        <Panel
          title={ru ? "КАЛЬКУЛЯТОР СТРУКТУРЫ" : "STRUCTURE CALCULATOR"}
          subtitle={
            ru
              ? "Все значения, кроме market price, введены вручную"
              : "All values except market price are manual inputs"
          }
          action={<Calculator className="size-4 text-primary" />}
        >
          <div className="flex gap-1 overflow-x-auto pb-1">
            {live.markets.slice(0, 8).map((market) => (
              <button
                key={market.symbol}
                type="button"
                onClick={() => setSymbol(market.symbol)}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold ${market.symbol === selected?.symbol ? "border-primary/35 bg-primary/[.08] text-primary" : "border-hairline hover:bg-white/[.025]"}`}
              >
                {market.symbol}
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(["LONG", "SHORT"] as TradeSide[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setSide(value)}
                className={`h-10 rounded-xl border text-xs font-semibold ${side === value ? (value === "LONG" ? "border-pos/30 bg-pos/[.06] text-pos" : "border-neg/30 bg-neg/[.06] text-neg") : "border-hairline"}`}
              >
                {value}
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <NumericInput
              label={ru ? "Капитал" : "Equity"}
              value={equity}
              min={0}
              step={1_000}
              suffix="USD"
              onChange={setEquity}
            />
            <NumericInput
              label={ru ? "Размер позиции" : "Position size"}
              value={notional}
              min={0}
              step={1_000}
              suffix="USD"
              onChange={setNotional}
            />
            <NumericInput
              label="Stop distance"
              value={stopPct}
              min={0}
              step={0.1}
              suffix="%"
              onChange={setStopPct}
            />
            <NumericInput
              label="Leverage"
              value={leverage}
              min={1}
              step={0.5}
              suffix="×"
              onChange={setLeverage}
            />
          </div>
          <div className="mt-4 rounded-xl border border-white/[.07] bg-black/15 p-3 text-[10px] leading-5 text-muted-foreground">
            {ru
              ? `${side} ${selected?.symbol ?? "—"}: расчёт предполагает исполнение по текущей reference price и полный выход на stop. Slippage, fees и gap risk не включены.`
              : `${side} ${selected?.symbol ?? "—"}: calculation assumes entry at the current reference price and a full exit at the stop. Slippage, fees and gap risk are excluded.`}
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel
            title={ru ? "РЫНОЧНЫЙ ОРИЕНТИР" : "MARKET REFERENCE"}
            subtitle={`${providerLabel} · ${new Date(live.updatedAt).toLocaleTimeString()}`}
            action={<Radio className={`size-4 ${observed ? "text-pos" : "text-warn"}`} />}
            bodyClassName="p-0"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-xs">
                <thead>
                  <tr className="border-b border-hairline text-left">
                    {[
                      ru ? "Актив" : "Asset",
                      "Price",
                      "24H",
                      "Funding",
                      ru ? "Источник" : "Source",
                    ].map((head) => (
                      <th key={head} className="label-xs px-4 py-3 font-normal">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {live.markets.slice(0, 6).map((market) => (
                    <tr
                      key={market.symbol}
                      className="border-b border-hairline hover:bg-white/[.02]"
                    >
                      <td className="num px-4 py-3 font-semibold">{market.symbol}</td>
                      <td className="num px-4 py-3">${fmtPrice(market.price)}</td>
                      <td className={`num px-4 py-3 ${toneFor(market.change24h)}`}>
                        {fmtPct(market.change24h)}
                      </td>
                      <td className="num px-4 py-3">{(market.fundingRate * 100).toFixed(4)}%</td>
                      <td className="px-4 py-3">
                        <Tag tone={observed ? "pos" : "warn"}>
                          {observed ? (ru?"Live":"Live") : (ru?"Обновляется":"Refreshing")}
                        </Tag>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel
            title={ru ? "ЧТО СТАНЕТ ДОСТУПНО ПОСЛЕ ПОДКЛЮЧЕНИЯ" : "WHAT UNLOCKS AFTER CONNECTION"}
            subtitle={
              ru
                ? "Откроются только из наблюдаемого портфеля"
                : "Unlocked only by an observed portfolio"
            }
            action={<EyeOff className="size-4 text-muted-foreground" />}
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {missingLayers.map((layer) => (
                <div
                  key={layer}
                  className="flex gap-3 rounded-xl border border-white/[.07] bg-black/15 p-3"
                >
                  <LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <span className="text-xs leading-5 text-muted-foreground">{layer}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2 rounded-xl border border-warn/20 bg-warn/[.035] p-3 text-xs leading-5 text-muted-foreground">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warn" />
              <span>
                {ru
                  ? "Sandbox никогда не создаёт зелёное разрешение на исполнение."
                  : "The sandbox never creates a green execution approval."}
              </span>
            </div>
          </Panel>
        </div>
      </section>
    </div>
  );
}
