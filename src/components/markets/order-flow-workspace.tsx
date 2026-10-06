import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Crosshair,
  Eye,
  Radio,
  Scale,
  ShieldAlert,
  Waves,
} from "lucide-react";
import { EmptyState, Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { ContinuityEvidencePanel } from "@/components/system/continuity-evidence-panel";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useOrderFlow } from "@/data/market/use-order-flow";
import { applyOrderFlowToDecision } from "@/domain/decision-flow";
import { derivePersonalBehaviorBaseline } from "@/domain/personal-behavior";
import {
  assessDecision,
  type DecisionDraft,
  type MarketSnapshot,
  type TradeSide,
} from "@/domain/trading";
import { useI18n } from "@/lib/i18n";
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

function usd(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value || 0);
}

export function OrderFlowWorkspace() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const live = useLiveMarkets();
  const account = useHyperliquidAccount();
  const [symbol, setSymbol] = useState("SOL");
  const [side, setSide] = useState<TradeSide>("LONG");

  const market = live.markets.find((item) => item.symbol === symbol) ?? live.markets[0] ?? FALLBACK;
  const flow = useOrderFlow(market.symbol);
  const baseline = useMemo(
    () => derivePersonalBehaviorBaseline(account.snapshot),
    [account.snapshot],
  );
  const accountObserved = Boolean(account.valid && account.snapshot && account.snapshot.accountValue > 0);
  const equity = account.snapshot?.accountValue ?? 0;
  const referenceSize = accountObserved
    ? Math.max(500, Math.min(baseline.profile.medianPositionUsd, equity * 0.08))
    : 0;

  const draft: DecisionDraft = useMemo(
    () => ({
      symbol: market.symbol,
      side,
      entry: market.price,
      stop: side === "LONG" ? market.price * 0.96 : market.price * 1.04,
      target: side === "LONG" ? market.price * 1.08 : market.price * 0.92,
      sizeUsd: referenceSize,
      leverage: accountObserved ? Math.max(1, Math.min(baseline.profile.medianLeverage, 3)) : 1,
      portfolioEquity: equity,
      strategy: "Order-flow confirmation",
      thesis: "Directional setup requires alignment between structure and aggressive execution flow.",
      invalidation: "Flow turns persistently adverse while price loses the defined invalidation level.",
    }),
    [accountObserved, baseline.profile.medianLeverage, equity, market, referenceSize, side],
  );

  const base = useMemo(
    () => (accountObserved ? assessDecision(draft, market, baseline.profile) : null),
    [accountObserved, baseline.profile, draft, market],
  );
  const impact = useMemo(
    () => (base ? applyOrderFlowToDecision(base, side, flow) : null),
    [base, flow, side],
  );

  const flowTone =
    flow.flowLabel === "BUY-DOMINANT" ? "pos" : flow.flowLabel === "SELL-DOMINANT" ? "neg" : "info";
  const impactTone =
    impact?.alignment === "SUPPORTIVE" ? "pos" : impact?.alignment === "ADVERSE" ? "neg" : "info";
  const directionalFit = side === "LONG" ? flow.pressureScore - 50 : 50 - flow.pressureScore;
  const executionState =
    Math.abs(directionalFit) < 5 ? "BALANCED" : directionalFit > 0 ? "ALIGNED" : "FIGHTING FLOW";

  if (!live.markets.length && continuityModeEnabled) {
    return (
      <div className="veto-flow-workspace space-y-3 rise">
        <ContinuityEvidencePanel
          title={ru ? "ORDER FLOW / VERIFIED CONTEXT" : "ORDER FLOW / VERIFIED CONTEXT"}
          subtitle={ru ? "Live execution-flow не подменяется; вместо пустой заглушки показывается реальный decision/outcome контекст" : "Live execution flow is never fabricated; verified decision/outcome context replaces the empty placeholder"}
        />
      </div>
    );
  }

  return (
    <div className="veto-flow-workspace space-y-3 rise">
      <section className="relative overflow-hidden rounded-[1.6rem] border border-white/[.08] bg-[#08090b] shadow-[0_24px_80px_rgba(0,0,0,.24)]">
        <div className="absolute -right-28 -top-36 size-[30rem] rounded-full border border-primary/10" />
        <div className="absolute right-16 top-10 size-36 rounded-full border border-white/[.035]" />
        <div className="relative grid gap-6 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-end xl:p-7">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="veto-kicker">VETO / ORDER FLOW INTELLIGENCE</span>
              <Tag tone={live.isLive ? "pos" : "warn"}>{live.isLive ? "OBSERVED TRADES" : "SAFE MODE"}</Tag>
              <Tag tone={accountObserved ? "info" : "neutral"}>
                {accountObserved ? "PERSONAL BASELINE" : "PUBLIC DATA ONLY"}
              </Tag>
            </div>
            <h1 className="mt-5 max-w-4xl text-3xl font-semibold leading-tight tracking-[-.045em] sm:text-4xl">
              {ru
                ? "Смотрите не на свечу — смотрите, кто забирает ликвидность и насколько это подтверждает ваше решение."
                : "Don’t just watch the candle. See who is taking liquidity and whether it confirms your decision."}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "CVD, taker pressure и крупные prints используются как evidence layer исполнения. VETO больше не подмешивает demo-портфель или synthetic behavior в Decision Quality."
                : "CVD, taker pressure and large prints act as execution evidence. VETO no longer mixes a demo portfolio or synthetic behavior into Decision Quality."}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[.07] bg-white/[.02] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="label-xs">EXECUTION STATE</div>
                <div className="mt-2 text-2xl font-semibold tracking-[-.035em]">{executionState}</div>
              </div>
              <Radio className={live.isLive ? "size-5 text-pos" : "size-5 text-warn"} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Stat label="Pressure" value={`${flow.pressureScore}/100`} />
              <Stat label="CVD" value={`${flow.cvdUsd >= 0 ? "+" : ""}${usd(flow.cvdUsd)}`} tone={flow.cvdUsd >= 0 ? "text-pos" : "text-neg"} />
            </div>
          </div>
        </div>
      </section>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <div className="flex gap-1 rounded-xl border border-hairline bg-surface p-1">
          {live.markets.map((item) => (
            <button
              key={item.symbol}
              type="button"
              onClick={() => setSymbol(item.symbol)}
              className={`rounded-lg px-3 py-2 text-xs transition ${
                item.symbol === market.symbol
                  ? "bg-surface-3 text-foreground shadow-[inset_0_0_0_1px_rgba(255,255,255,.04)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.symbol}
            </button>
          ))}
        </div>
        <div className="ml-auto flex gap-1 rounded-xl border border-hairline bg-surface p-1">
          <button
            type="button"
            onClick={() => setSide("LONG")}
            className={`rounded-lg border px-3 py-1.5 text-xs ${
              side === "LONG" ? "border-pos/30 bg-pos/[.08] text-pos" : "border-transparent"
            }`}
          >
            LONG
          </button>
          <button
            type="button"
            onClick={() => setSide("SHORT")}
            className={`rounded-lg border px-3 py-1.5 text-xs ${
              side === "SHORT" ? "border-neg/30 bg-neg/[.08] text-neg" : "border-transparent"
            }`}
          >
            SHORT
          </button>
        </div>
      </div>

      {!live.markets.length ? (
        <EmptyState
          title={ru ? "Поток исполнения ждёт market feed" : "Order flow is waiting for market data"}
          hint={
            ru
              ? "VETO сохраняет безопасный режим до первого market snapshot."
              : "VETO remains in safe mode until the first market snapshot."
          }
        />
      ) : null}

      {!accountObserved ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-info/20 bg-info/[.025] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <Eye className="mt-0.5 size-4 shrink-0 text-info" />
            <div>
              <div className="text-sm font-semibold">
                {ru ? "Order Flow наблюдается, персональный Decision Score заблокирован" : "Order Flow is observed; personal Decision Score is locked"}
              </div>
              <p className="mt-1 max-w-3xl text-xs leading-5 text-muted-foreground">
                {ru
                  ? "Раньше этот экран использовал demo behavior и фиктивный equity. Теперь VETO показывает только честный публичный flow, пока не подключён read-only портфель."
                  : "This screen previously used demo behavior and synthetic equity. VETO now shows only honest public flow until a read-only portfolio is connected."}
              </p>
            </div>
          </div>
          <Link
            to="/account"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-info/10 px-3 py-2 text-xs font-semibold text-info"
          >
            {ru ? "Подключить портфель" : "Connect portfolio"}
            <ArrowRight className="size-3.5" />
          </Link>
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-3.5">
          <Stat label={ru ? "Покупки" : "Buy notional"} value={usd(flow.buyNotional)} tone="text-pos" />
        </Panel>
        <Panel bodyClassName="p-3.5">
          <Stat label={ru ? "Продажи" : "Sell notional"} value={usd(flow.sellNotional)} tone="text-neg" />
        </Panel>
        <Panel bodyClassName="p-3.5">
          <Stat
            label="1s Delta"
            value={`${flow.deltaUsd >= 0 ? "+" : ""}${usd(flow.deltaUsd)}`}
            tone={flow.deltaUsd >= 0 ? "text-pos" : "text-neg"}
          />
        </Panel>
        <Panel bodyClassName="p-3.5">
          <Stat
            label="Session CVD"
            value={`${flow.cvdUsd >= 0 ? "+" : ""}${usd(flow.cvdUsd)}`}
            tone={flow.cvdUsd >= 0 ? "text-pos" : "text-neg"}
          />
        </Panel>
        <Panel bodyClassName="p-3.5">
          <Stat
            label={ru ? "Крупные prints" : "Large trade share"}
            value={`${Math.round(flow.largeTradeShare * 100)}%`}
            sub="$25k+ prints"
          />
        </Panel>
      </section>

      <div className="grid gap-3 xl:grid-cols-[1.06fr_.94fr]">
        <Panel
          title={ru ? "АГРЕССИВНЫЙ ПОТОК" : "AGGRESSIVE FLOW"}
          subtitle={`${market.symbol} · taker execution pressure`}
          action={<Tag tone={flowTone}>{flow.flowLabel}</Tag>}
        >
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="label-xs">PRESSURE SCORE</div>
              <div className="num mt-2 text-6xl font-semibold tracking-[-.06em]">{flow.pressureScore}</div>
              <p className="mt-1 text-xs text-muted-foreground">50 balanced · 100 buy dominant · 0 sell dominant</p>
            </div>
            {flow.pressureScore >= 50 ? (
              <ArrowUpRight className="size-9 text-pos" />
            ) : (
              <ArrowDownRight className="size-9 text-neg" />
            )}
          </div>
          <div className="mt-6">
            <div className="mb-2 flex justify-between text-xs text-muted-foreground">
              <span>Sell pressure</span>
              <span>Buy pressure</span>
            </div>
            <Meter
              value={flow.pressureScore}
              tone={flow.pressureScore >= 58 ? "pos" : flow.pressureScore <= 42 ? "neg" : "info"}
              className="h-2"
            />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={ru ? "Доля buy" : "Buy share"} value={`${(flow.buyShare * 100).toFixed(1)}%`} />
            <Stat label={ru ? "Prints / batch" : "Prints / batch"} value={flow.tradeCount} />
            <Stat label="Trade side" value={side} tone={side === "LONG" ? "text-pos" : "text-neg"} />
            <Stat label="Alignment" value={executionState} />
          </div>
        </Panel>

        <Panel
          title={ru ? "ВЛИЯНИЕ НА РЕШЕНИЕ" : "DECISION IMPACT"}
          subtitle={
            accountObserved
              ? ru
                ? "Observed behavior + real equity + execution flow"
                : "Observed behavior + real equity + execution flow"
              : ru
                ? "Заблокировано без наблюдаемого портфеля"
                : "Locked without an observed portfolio"
          }
          action={<Tag tone={accountObserved ? impactTone : "neutral"}>{accountObserved ? impact?.alignment : "LOCKED"}</Tag>}
        >
          {accountObserved && base && impact ? (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="label-xs">Base score</div>
                  <div className="num mt-1 text-4xl font-semibold">{base.decisionScore}</div>
                </div>
                <div>
                  <div className="label-xs">Flow-adjusted</div>
                  <div
                    className={`num mt-1 text-4xl font-semibold ${
                      impact.adjustment > 0 ? "text-pos" : impact.adjustment < 0 ? "text-neg" : ""
                    }`}
                  >
                    {impact.adjustedDecisionScore}
                  </div>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-hairline bg-[#09090b] p-3">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <Activity size={13} />
                  Score impact {impact.adjustment > 0 ? "+" : ""}
                  {impact.adjustment}
                </div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{impact.explanation}</p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Stat label="Observed equity" value={usd(equity)} />
                <Stat label="Behavior sample" value={baseline.sampleSize} sub={baseline.dataQuality} />
              </div>
            </>
          ) : (
            <div className="grid min-h-48 place-items-center rounded-xl border border-dashed border-white/[.09] bg-white/[.015] p-6 text-center">
              <div>
                <ShieldAlert className="mx-auto size-6 text-muted-foreground" />
                <div className="mt-3 text-sm font-semibold">NO SYNTHETIC SCORE</div>
                <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-muted-foreground">
                  {ru
                    ? "VETO не будет придумывать equity, median size или behavioral baseline ради красивого числа."
                    : "VETO will not invent equity, median size or a behavioral baseline just to display a score."}
                </p>
              </div>
            </div>
          )}
          <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
            {ru
              ? "Flow adjustment ограничен ±15 пунктами и не может сам по себе превратить плохой setup в разрешённый."
              : "Flow adjustment is capped at ±15 points and cannot turn a bad setup into an approved one by itself."}
          </p>
        </Panel>
      </div>

      <section className="grid gap-3 lg:grid-cols-3">
        <Panel title="Flow pressure" action={<Waves className="size-4 text-primary" />}>
          <div className="num text-4xl font-semibold">{flow.pressureScore}</div>
          <Meter
            value={flow.pressureScore}
            tone={flow.pressureScore >= 58 ? "pos" : flow.pressureScore <= 42 ? "neg" : "info"}
            className="mt-3"
          />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {ru ? "Кто агрессивно забирает ликвидность прямо сейчас." : "Who is aggressively taking liquidity right now."}
          </p>
        </Panel>
        <Panel title="Execution alignment" action={<Scale className="size-4 text-info" />}>
          <div className="text-2xl font-semibold">{accountObserved ? impact?.alignment : executionState}</div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Совпадает ли текущий aggressive flow с выбранным направлением сделки."
              : "Whether current aggressive flow aligns with the selected trade direction."}
          </p>
        </Panel>
        <Panel title="VETO principle" action={<Crosshair className="size-4 text-primary" />}>
          <div className="text-lg font-semibold">{ru ? "Evidence, не предсказание" : "Evidence, not prediction"}</div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Сильный CVD не отменяет плохую структуру сделки. Поток отвечает на вопрос «как сейчас исполняют», а не «куда обязательно пойдёт цена»."
              : "Strong CVD cannot rescue a bad trade structure. Flow answers how the market is executing now, not where price must go next."}
          </p>
        </Panel>
      </section>
    </div>
  );
}
