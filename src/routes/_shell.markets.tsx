import { useMemo, useState, type ComponentType } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Banknote,
  Bitcoin,
  Building2,
  ChartCandlestick,
  CircleDollarSign,
  Coins,
  DatabaseZap,
  Factory,
  Globe2,
  Landmark,
  LineChart,
  Radar,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Waves,
} from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { LiveMarkets } from "@/components/markets/live-markets";
import { MarketSafetyPanel } from "@/components/markets/market-safety-panel";
import { MarketStateStrip } from "@/components/markets/market-state-strip";
import { MarketStateHistoryPanel } from "@/components/markets/market-state-history-panel";
import { VenueHealthIncidents } from "@/components/markets/venue-health-incidents";
import { VenueReliabilityMatrix } from "@/components/markets/venue-reliability-matrix";
import { VenueReliabilityHistory } from "@/components/markets/venue-reliability-history";
import { DependencyStatusCallout } from "@/components/system/dependency-status-callout";
import { useMarketSafety } from "@/data/intelligence/use-market-safety";
import { useTradeAdmission, type TradeAdmissionSnapshot } from "@/data/intelligence/use-trade-admission";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/markets")({
  head: () => ({
    meta: [
      { title: "VETO Markets — Global Market Decision Intelligence" },
      {
        name: "description",
        content:
          "One VETO decision language across crypto, stocks, indices, real assets, currencies, rates and RWA — with explicit coverage and no fabricated signals.",
      },
      { property: "og:title", content: "VETO Markets — One intelligence layer across global markets" },
    ],
  }),
  component: MarketsPage,
});

type MarketClass = "all" | "crypto" | "stocks" | "indices" | "real" | "fx" | "rates" | "rwa";
type Coverage = "LIVE_DECISION" | "MODULE_READY" | "CONTEXT_ONLY" | "RESEARCH";
type MarketItem = {
  symbol: string;
  name: string;
  marketClass: Exclude<MarketClass, "all">;
  coverage: Coverage;
  noteEn: string;
  noteRu: string;
  terminal?: boolean;
};

type DecisionView = {
  action: "ENTER LONG" | "ENTER SHORT" | "WAIT" | "VETO";
  confidence: number;
  observedAt: string;
};

const MARKET_ITEMS: MarketItem[] = [
  { symbol: "BTC", name: "Bitcoin", marketClass: "crypto", coverage: "LIVE_DECISION", noteEn: "Full VETO admission + live market context", noteRu: "Полный VETO admission + live-контекст", terminal: true },
  { symbol: "ETH", name: "Ethereum", marketClass: "crypto", coverage: "LIVE_DECISION", noteEn: "Primary decision universe", noteRu: "Основной decision universe", terminal: true },
  { symbol: "SOL", name: "Solana", marketClass: "crypto", coverage: "LIVE_DECISION", noteEn: "Primary decision universe", noteRu: "Основной decision universe", terminal: true },
  { symbol: "BNB", name: "BNB", marketClass: "crypto", coverage: "CONTEXT_ONLY", noteEn: "Liquidity and history gated", noteRu: "Ограничено ликвидностью и историей" },
  { symbol: "XRP", name: "XRP", marketClass: "crypto", coverage: "CONTEXT_ONLY", noteEn: "Liquidity and history gated", noteRu: "Ограничено ликвидностью и историей" },
  { symbol: "AAVE", name: "Aave", marketClass: "crypto", coverage: "CONTEXT_ONLY", noteEn: "DeFi intelligence path exists", noteRu: "Есть контур DeFi intelligence" },

  { symbol: "NVDA", name: "NVIDIA", marketClass: "stocks", coverage: "CONTEXT_ONLY", noteEn: "Equity module contract — feed not activated", noteRu: "Контракт equity-модуля — feed ещё не активирован" },
  { symbol: "AAPL", name: "Apple", marketClass: "stocks", coverage: "CONTEXT_ONLY", noteEn: "Equity module contract — feed not activated", noteRu: "Контракт equity-модуля — feed ещё не активирован" },
  { symbol: "MSFT", name: "Microsoft", marketClass: "stocks", coverage: "CONTEXT_ONLY", noteEn: "Equity module contract — feed not activated", noteRu: "Контракт equity-модуля — feed ещё не активирован" },
  { symbol: "AMZN", name: "Amazon", marketClass: "stocks", coverage: "CONTEXT_ONLY", noteEn: "Equity module contract — feed not activated", noteRu: "Контракт equity-модуля — feed ещё не активирован" },
  { symbol: "META", name: "Meta", marketClass: "stocks", coverage: "CONTEXT_ONLY", noteEn: "Equity module contract — feed not activated", noteRu: "Контракт equity-модуля — feed ещё не активирован" },
  { symbol: "GOOGL", name: "Alphabet", marketClass: "stocks", coverage: "CONTEXT_ONLY", noteEn: "Equity module contract — feed not activated", noteRu: "Контракт equity-модуля — feed ещё не активирован" },

  { symbol: "SPX", name: "S&P 500", marketClass: "indices", coverage: "CONTEXT_ONLY", noteEn: "Cross-asset context today; decision feed next", noteRu: "Сейчас cross-asset контекст; decision feed следующим этапом" },
  { symbol: "NDX", name: "Nasdaq 100", marketClass: "indices", coverage: "CONTEXT_ONLY", noteEn: "Cross-asset context today; decision feed next", noteRu: "Сейчас cross-asset контекст; decision feed следующим этапом" },
  { symbol: "DAX", name: "DAX", marketClass: "indices", coverage: "RESEARCH", noteEn: "Market-data integration queued", noteRu: "Интеграция market data в очереди" },
  { symbol: "N225", name: "Nikkei 225", marketClass: "indices", coverage: "RESEARCH", noteEn: "Market-data integration queued", noteRu: "Интеграция market data в очереди" },

  { symbol: "XAU", name: "Gold", marketClass: "real", coverage: "MODULE_READY", noteEn: "Dedicated gold factor model exists; licensed feed required", noteRu: "Отдельная gold-factor модель готова; нужен licensed feed" },
  { symbol: "XAG", name: "Silver", marketClass: "real", coverage: "CONTEXT_ONLY", noteEn: "Dedicated commodity feed not activated", noteRu: "Отдельный commodity feed ещё не активирован" },
  { symbol: "WTI", name: "WTI Crude Oil", marketClass: "real", coverage: "CONTEXT_ONLY", noteEn: "Oil module contract — context only", noteRu: "Контракт oil-модуля — пока context only" },
  { symbol: "COPPER", name: "Copper", marketClass: "real", coverage: "CONTEXT_ONLY", noteEn: "Industrial-metals context only", noteRu: "Пока только контекст industrial metals" },

  { symbol: "EURUSD", name: "EUR / USD", marketClass: "fx", coverage: "CONTEXT_ONLY", noteEn: "FX module contract — macro context only", noteRu: "Контракт FX-модуля — пока macro context" },
  { symbol: "USDJPY", name: "USD / JPY", marketClass: "fx", coverage: "CONTEXT_ONLY", noteEn: "FX module contract — macro context only", noteRu: "Контракт FX-модуля — пока macro context" },
  { symbol: "GBPUSD", name: "GBP / USD", marketClass: "fx", coverage: "RESEARCH", noteEn: "FX feed integration queued", noteRu: "Интеграция FX feed в очереди" },

  { symbol: "US2Y", name: "US Treasury 2Y", marketClass: "rates", coverage: "CONTEXT_ONLY", noteEn: "Rates context via macro layer", noteRu: "Контекст ставок через macro layer" },
  { symbol: "US10Y", name: "US Treasury 10Y", marketClass: "rates", coverage: "CONTEXT_ONLY", noteEn: "Rates context via macro layer", noteRu: "Контекст ставок через macro layer" },
  { symbol: "US30Y", name: "US Treasury 30Y", marketClass: "rates", coverage: "RESEARCH", noteEn: "Curve intelligence expansion queued", noteRu: "Расширение curve intelligence в очереди" },

  { symbol: "TBILL-RWA", name: "Tokenized Treasuries", marketClass: "rwa", coverage: "RESEARCH", noteEn: "Risk/quality framework only — no execution", noteRu: "Только risk/quality framework — без исполнения" },
  { symbol: "GOLD-RWA", name: "Tokenized Gold", marketClass: "rwa", coverage: "RESEARCH", noteEn: "Reserve and redemption verification required", noteRu: "Нужна проверка резервов и redemption" },
  { symbol: "RE-CREDIT", name: "Private Credit / Real Estate", marketClass: "rwa", coverage: "RESEARCH", noteEn: "Legal, liquidity and counterparty model planned", noteRu: "Планируется модель legal/liquidity/counterparty risk" },
];

const CLASS_META: Array<{
  id: MarketClass;
  en: string;
  ru: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: "all", en: "All markets", ru: "Все рынки", icon: Globe2 },
  { id: "crypto", en: "Crypto", ru: "Крипто", icon: Bitcoin },
  { id: "stocks", en: "Stocks", ru: "Акции", icon: Building2 },
  { id: "indices", en: "Indices", ru: "Индексы", icon: LineChart },
  { id: "real", en: "Real assets", ru: "Реальные активы", icon: Factory },
  { id: "fx", en: "Currencies", ru: "Валюты", icon: Banknote },
  { id: "rates", en: "Rates & bonds", ru: "Ставки и облигации", icon: Landmark },
  { id: "rwa", en: "RWA", ru: "RWA", icon: Coins },
];

const compactUsd = (value?: number) => {
  if (!value) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value >= 1_000 ? 0 : 2,
    notation: value >= 1_000_000 ? "compact" : "standard",
  }).format(value);
};

function canonicalDecision(
  symbol: string,
  admission: ReturnType<typeof useTradeAdmission>,
): DecisionView | null {
  const longKey = admission.keyFor(symbol, "long");
  const shortKey = admission.keyFor(symbol, "short");
  const long = admission.byKey[longKey] as TradeAdmissionSnapshot | undefined;
  const short = admission.byKey[shortKey] as TradeAdmissionSnapshot | undefined;
  const trustedLong = Boolean(admission.trustedByKey[longKey] && long);
  const trustedShort = Boolean(admission.trustedByKey[shortKey] && short);
  const trusted = [trustedLong ? long : undefined, trustedShort ? short : undefined].filter(Boolean) as TradeAdmissionSnapshot[];
  if (!trusted.length) return null;

  const longEnter = trustedLong && long?.action === "ENTER_LONG";
  const shortEnter = trustedShort && short?.action === "ENTER_SHORT";
  const observedAt = trusted.reduce((latest, row) => (row.event_ts > latest ? row.event_ts : latest), trusted[0].event_ts);

  if (longEnter && shortEnter) {
    return { action: "WAIT", confidence: Math.max(long?.confidence || 0, short?.confidence || 0), observedAt };
  }
  if (longEnter && long) return { action: "ENTER LONG", confidence: long.confidence, observedAt };
  if (shortEnter && short) return { action: "ENTER SHORT", confidence: short.confidence, observedAt };
  if (trusted.some((row) => row.action === "VETO")) {
    return { action: "VETO", confidence: Math.max(...trusted.map((row) => row.confidence)), observedAt };
  }
  return { action: "WAIT", confidence: Math.max(...trusted.map((row) => row.confidence)), observedAt };
}

function MarketsPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [activeClass, setActiveClass] = useState<MarketClass>("all");
  const safety = useMarketSafety();
  const publicMarkets = useLiveMarkets(["BTC", "ETH", "SOL", "AAVE"]);
  const admission = useTradeAdmission();
  const showSafetyDiagnostic = safety.runtime === "LIVE" && safety.reasonCode !== "MARKET_SAFETY_FRESH";

  const decisions = useMemo(
    () => Object.fromEntries(["BTC", "ETH", "SOL"].map((symbol) => [symbol, canonicalDecision(symbol, admission)])),
    [admission.byKey, admission.trustedByKey, admission.status],
  );

  const visible = activeClass === "all" ? MARKET_ITEMS : MARKET_ITEMS.filter((item) => item.marketClass === activeClass);
  const liveDecisionCount = Object.values(decisions).filter(Boolean).length;

  return (
    <div className="space-y-5">
      <section className="veto-command-hero overflow-hidden p-5 md:p-7">
        <div className="relative z-[1] grid gap-8 xl:grid-cols-[1fr_420px] xl:items-end">
          <div>
            <div className="veto-eyebrow">VETO / GLOBAL MARKET DECISION INTELLIGENCE</div>
            <h1 className="veto-section-title mt-5 max-w-5xl text-4xl font-semibold md:text-6xl">
              {ru ? "Один язык решений для всех рынков." : "One decision language across global markets."}
            </h1>
            <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground md:text-base">
              {ru
                ? "Crypto, акции, индексы, реальные активы, валюты, ставки и RWA собраны в одну карту. VETO показывает решение только там, где evidence действительно готов; roadmap никогда не маскируется под live-сигнал."
                : "Crypto, stocks, indices, real assets, currencies, rates and RWA live on one map. VETO shows a decision only where evidence is actually ready; roadmap coverage is never disguised as a live signal."}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Tag tone="pos">{liveDecisionCount} LIVE DECISION{liveDecisionCount === 1 ? "" : "S"}</Tag>
              <Tag tone={publicMarkets.isLive ? "pos" : "warn"}>MARKET FEED {publicMarkets.connection}</Tag>
              <Tag tone="info">READ ONLY</Tag>
              <Tag tone="neutral">NO FABRICATED SIGNALS</Tag>
            </div>
          </div>

          <div className="veto-glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="veto-eyebrow">WORLD DECISION MAP</span>
              <Globe2 className="size-4 text-primary" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <WorldStat label={ru ? "Live decisions" : "Live decisions"} value={String(liveDecisionCount)} />
              <WorldStat label={ru ? "Классы активов" : "Asset classes"} value="7" />
              <WorldStat label={ru ? "Market safety" : "Market safety"} value={safety.runtime === "LIVE" ? safety.status : safety.runtime} />
              <WorldStat label={ru ? "Public feed" : "Public feed"} value={publicMarkets.isLive ? "LIVE" : publicMarkets.connection} />
            </div>
            <Link
              to="/live"
              className="mt-4 flex items-center justify-between rounded-xl border border-primary/15 bg-primary/[.045] px-4 py-3 text-xs font-semibold text-primary transition hover:bg-primary/[.075]"
            >
              <span>{ru ? "Открыть публичный BTC LIVE" : "Open public BTC LIVE"}</span>
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      {showSafetyDiagnostic && (
        <DependencyStatusCallout reasonCode={safety.reasonCode} label="MARKET SAFETY" publicFeedLive={publicMarkets.isLive} />
      )}

      <section className="veto-glass-panel rounded-2xl p-3 md:p-4">
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {CLASS_META.map(({ id, en, ru: ruLabel, icon: Icon }) => {
            const active = activeClass === id;
            return (
              <button
                key={id}
                onClick={() => setActiveClass(id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "border-primary/25 bg-primary/[.08] text-primary"
                    : "border-white/[.055] bg-black/10 text-muted-foreground hover:border-white/[.1] hover:text-foreground"
                }`}
              >
                <Icon className="size-3.5" />
                {ru ? ruLabel : en}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="veto-eyebrow">DECISION SURFACE</div>
            <h2 className="mt-2 text-2xl font-semibold md:text-3xl">
              {ru ? "Выберите рынок. VETO покажет уровень готовности." : "Choose a market. VETO shows what is actually ready."}
            </h2>
          </div>
          <div className="text-[11px] text-muted-foreground">
            {ru ? "ENTER / WAIT / VETO появляются только из trusted admission." : "ENTER / WAIT / VETO appear only from trusted admission."}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((item) => (
            <MarketCard
              key={item.symbol}
              item={item}
              ru={ru}
              price={publicMarkets.bySymbol[item.symbol]?.price}
              change24h={publicMarkets.bySymbol[item.symbol]?.change24h}
              decision={decisions[item.symbol] || null}
            />
          ))}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
        <div className="veto-glass-panel rounded-2xl p-5 md:p-6">
          <div className="flex items-center gap-2 text-primary"><Sparkles className="size-4" /><span className="veto-eyebrow">ONE VETO LANGUAGE</span></div>
          <h2 className="mt-4 text-2xl font-semibold">{ru ? "Сложность меняется. Интерфейс решения — нет." : "The factors change. The decision surface does not."}</h2>
          <div className="mt-5 grid gap-2 md:grid-cols-2">
            <Principle title="1 · DECISION" text={ru ? "ENTER / WAIT / REDUCE / EXIT / VETO" : "ENTER / WAIT / REDUCE / EXIT / VETO"} />
            <Principle title="2 · CURRENT THESIS" text={ru ? "Одна человеческая формулировка состояния." : "One human-readable statement of the current state."} />
            <Principle title="3 · WHAT CHANGED" text={ru ? "Только наблюдения, которые реально сдвинули evidence." : "Only observations that actually moved the evidence."} />
            <Principle title="4 · NEXT TRIGGER" text={ru ? "Что заставит VETO пересмотреть решение." : "What would make VETO reconsider the decision."} />
          </div>
        </div>

        <div className="veto-glass-panel rounded-2xl p-5 md:p-6">
          <div className="flex items-center gap-2 text-primary"><Radar className="size-4" /><span className="veto-eyebrow">SPECIALIZED FACTORS</span></div>
          <div className="mt-5 space-y-2">
            <FactorRow icon={Bitcoin} label="Crypto" text={ru ? "microstructure · derivatives · on-chain · Kronos" : "microstructure · derivatives · on-chain · Kronos"} />
            <FactorRow icon={Building2} label={ru ? "Акции" : "Stocks"} text={ru ? "earnings · valuation · options · sector · macro" : "earnings · valuation · options · sector · macro"} />
            <FactorRow icon={Factory} label={ru ? "Реальные активы" : "Real assets"} text={ru ? "curve · inventory · USD · rates · positioning" : "curve · inventory · USD · rates · positioning"} />
            <FactorRow icon={Banknote} label={ru ? "Валюты / ставки" : "FX / rates"} text={ru ? "policy · differentials · carry · inflation · liquidity" : "policy · differentials · carry · inflation · liquidity"} />
            <FactorRow icon={Coins} label="RWA" text={ru ? "reserve · liquidity · counterparty · legal · redemption" : "reserve · liquidity · counterparty · legal · redemption"} />
          </div>
        </div>
      </section>

      <section className="border-t border-white/[.06] pt-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="veto-eyebrow">MARKET INFRASTRUCTURE</div>
            <h2 className="mt-2 text-2xl font-semibold">{ru ? "Доверие к данным под картой решений." : "Data trust underneath the decision map."}</h2>
          </div>
          <div className="flex gap-2"><Tag tone="info">CROSS-VENUE</Tag><Tag tone="neutral">FAIL CLOSED</Tag></div>
        </div>
        <MarketStateStrip />
        <div className="mt-4 grid gap-4 xl:grid-cols-[1.18fr_.82fr]"><MarketStateHistoryPanel /><MarketSafetyPanel /></div>
        <div className="mt-4"><VenueReliabilityMatrix /></div>
        <div className="mt-4 grid gap-4 xl:grid-cols-[1.08fr_.92fr]"><VenueReliabilityHistory /><VenueHealthIncidents /></div>
        <div className="mt-4"><LiveMarkets /></div>
      </section>
    </div>
  );
}

function MarketCard({ item, ru, price, change24h, decision }: { item: MarketItem; ru: boolean; price?: number; change24h?: number; decision: DecisionView | null }) {
  const classMeta = CLASS_META.find((entry) => entry.id === item.marketClass)!;
  const Icon = classMeta.icon;
  const status = decision ? decision.action : item.coverage;
  const statusTone = decision?.action === "VETO" ? "text-destructive" : decision?.action.startsWith("ENTER") ? "text-emerald-400" : decision?.action === "WAIT" ? "text-amber-300" : "text-muted-foreground";

  const body = (
    <div className="group veto-glass-panel flex h-full min-h-[218px] flex-col rounded-2xl p-4 transition hover:-translate-y-0.5 hover:border-white/[.1]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl border border-white/[.065] bg-black/20 text-primary"><Icon className="size-4" /></span>
          <div><div className="text-sm font-semibold">{item.symbol}</div><div className="mt-0.5 text-[10px] text-muted-foreground">{item.name}</div></div>
        </div>
        <CoverageBadge coverage={item.coverage} decision={Boolean(decision)} />
      </div>

      <div className="mt-6 flex items-end justify-between gap-3">
        <div>
          <div className={`text-xl font-semibold tracking-tight ${statusTone}`}>{status.replaceAll("_", " ")}</div>
          {decision && <div className="mt-1 text-[10px] text-muted-foreground">{ru ? "Уверенность" : "Confidence"} · {Math.round(decision.confidence)} / 100</div>}
        </div>
        <div className="text-right">
          <div className="text-sm font-medium">{compactUsd(price)}</div>
          {typeof change24h === "number" && <div className={`mt-1 text-[10px] ${change24h >= 0 ? "text-emerald-400" : "text-destructive"}`}>{change24h >= 0 ? "+" : ""}{change24h.toFixed(2)}%</div>}
        </div>
      </div>

      <p className="mt-5 flex-1 text-[11px] leading-5 text-muted-foreground">{ru ? item.noteRu : item.noteEn}</p>
      <div className="mt-4 flex items-center justify-between border-t border-white/[.05] pt-3 text-[10px]">
        <span className="text-muted-foreground">{ru ? classMeta.ru : classMeta.en}</span>
        {item.terminal && decision ? <span className="inline-flex items-center gap-1 font-semibold text-primary">{ru ? "Открыть решение" : "Open decision"}<ArrowRight className="size-3" /></span> : <span className="text-muted-foreground">{coverageLabel(item.coverage, ru)}</span>}
      </div>
    </div>
  );

  if (item.terminal && decision) {
    return <Link to="/terminal/$symbol" params={{ symbol: item.symbol }}>{body}</Link>;
  }
  return body;
}

function CoverageBadge({ coverage, decision }: { coverage: Coverage; decision: boolean }) {
  if (decision) return <Tag tone="pos">LIVE</Tag>;
  if (coverage === "MODULE_READY") return <Tag tone="info">MODULE READY</Tag>;
  if (coverage === "CONTEXT_ONLY") return <Tag tone="warn">CONTEXT</Tag>;
  return <Tag tone="neutral">RESEARCH</Tag>;
}

function coverageLabel(coverage: Coverage, ru: boolean) {
  if (coverage === "LIVE_DECISION") return ru ? "Ожидаем trusted decision" : "Awaiting trusted decision";
  if (coverage === "MODULE_READY") return ru ? "Нужен production feed" : "Production feed required";
  if (coverage === "CONTEXT_ONLY") return ru ? "Без торгового решения" : "No trading decision";
  return ru ? "Не активировано" : "Not activated";
}

function WorldStat({ label, value }: { label: string; value: string }) {
  return <div className="veto-control-cell rounded-xl p-3"><div className="text-[9px] uppercase tracking-[.15em] text-muted-foreground">{label}</div><div className="mt-2 truncate text-sm font-semibold">{value}</div></div>;
}

function Principle({ title, text }: { title: string; text: string }) {
  return <div className="veto-control-cell rounded-xl p-4"><div className="text-[10px] font-semibold tracking-[.12em] text-primary">{title}</div><div className="mt-2 text-xs leading-5 text-muted-foreground">{text}</div></div>;
}

function FactorRow({ icon: Icon, label, text }: { icon: ComponentType<{ className?: string }>; label: string; text: string }) {
  return <div className="veto-control-cell flex items-center gap-3 rounded-xl p-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/[.06] bg-black/20 text-primary"><Icon className="size-4" /></span><div className="min-w-0"><div className="text-xs font-semibold">{label}</div><div className="mt-0.5 truncate text-[10px] text-muted-foreground">{text}</div></div></div>;
}
