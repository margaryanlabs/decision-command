import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Bitcoin,
  Building2,
  Coins,
  Factory,
  Globe2,
  Landmark,
  LineChart,
  Radar,
  ShieldCheck,
} from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { useMarketSafety } from "@/data/intelligence/use-market-safety";
import { useTradeAdmission, type TradeAdmissionSnapshot } from "@/data/intelligence/use-trade-admission";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/asset/$symbol")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.symbol.toUpperCase()} — VETO Market Intelligence` },
      { name: "description", content: `VETO decision, coverage, evidence and specialized market intelligence for ${params.symbol.toUpperCase()}.` },
    ],
  }),
  component: AssetIntelligencePage,
});

type AssetClass = "crypto" | "stocks" | "indices" | "commodities" | "fx" | "rates" | "rwa";
type Coverage = "LIVE_DECISION" | "MODULE_READY" | "CONTEXT_ONLY" | "RESEARCH";
type AssetDefinition = {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  coverage: Coverage;
  factors: string[];
  noteEn: string;
  noteRu: string;
};

type ResolvedDecision = {
  action: "ENTER LONG" | "ENTER SHORT" | "WAIT" | "VETO";
  confidence: number;
  representative: TradeAdmissionSnapshot;
};

const ASSETS: Record<string, AssetDefinition> = Object.fromEntries(
  [
    asset("BTC", "Bitcoin", "crypto", "LIVE_DECISION", ["Market structure", "Spot flow", "Derivatives", "Liquidity", "On-chain", "Options", "Macro", "Kronos"], "Full VETO decision universe.", "Полный decision universe VETO."),
    asset("ETH", "Ethereum", "crypto", "LIVE_DECISION", ["Market structure", "Spot flow", "Derivatives", "Liquidity", "On-chain", "Options", "Macro", "Kronos"], "Primary VETO decision universe.", "Основной decision universe VETO."),
    asset("SOL", "Solana", "crypto", "LIVE_DECISION", ["Market structure", "Spot flow", "Derivatives", "Liquidity", "On-chain", "Ecosystem flow", "Macro", "Kronos"], "Primary VETO decision universe.", "Основной decision universe VETO."),
    asset("BNB", "BNB", "crypto", "CONTEXT_ONLY", ["Liquidity", "Derivatives", "Spot flow", "Exchange ecosystem", "On-chain"], "Liquidity and history gate must pass before VETO publishes a decision.", "Перед публикацией решения должны пройти проверки ликвидности и истории."),
    asset("XRP", "XRP", "crypto", "CONTEXT_ONLY", ["Liquidity", "Derivatives", "Spot flow", "Event risk", "On-chain"], "Liquidity and history gate must pass before VETO publishes a decision.", "Перед публикацией решения должны пройти проверки ликвидности и истории."),
    asset("AAVE", "Aave", "crypto", "CONTEXT_ONLY", ["DEX liquidity", "Lending stress", "Stablecoin flow", "CEX/DEX divergence", "On-chain"], "DeFi intelligence contract exists; decision admission is not active.", "Контур DeFi intelligence существует; admission решения ещё не активирован."),

    asset("NVDA", "NVIDIA", "stocks", "CONTEXT_ONLY", ["Earnings", "Valuation", "Options", "Institutional flow", "Sector regime", "Macro"], "Equity module contract exists; production equity feed is not active.", "Контракт equity-модуля существует; production feed акций ещё не активен."),
    asset("AAPL", "Apple", "stocks", "CONTEXT_ONLY", ["Earnings", "Valuation", "Options", "Institutional flow", "Sector regime", "Macro"], "Equity module contract exists; production equity feed is not active.", "Контракт equity-модуля существует; production feed акций ещё не активен."),
    asset("MSFT", "Microsoft", "stocks", "CONTEXT_ONLY", ["Earnings", "Valuation", "Options", "Institutional flow", "Sector regime", "Macro"], "Equity module contract exists; production equity feed is not active.", "Контракт equity-модуля существует; production feed акций ещё не активен."),
    asset("AMZN", "Amazon", "stocks", "CONTEXT_ONLY", ["Earnings", "Valuation", "Options", "Consumer regime", "Institutional flow", "Macro"], "Equity module contract exists; production equity feed is not active.", "Контракт equity-модуля существует; production feed акций ещё не активен."),
    asset("META", "Meta", "stocks", "CONTEXT_ONLY", ["Earnings", "Valuation", "Options", "Ad cycle", "Institutional flow", "Macro"], "Equity module contract exists; production equity feed is not active.", "Контракт equity-модуля существует; production feed акций ещё не активен."),
    asset("GOOGL", "Alphabet", "stocks", "CONTEXT_ONLY", ["Earnings", "Valuation", "Options", "Ad cycle", "Institutional flow", "Macro"], "Equity module contract exists; production equity feed is not active.", "Контракт equity-модуля существует; production feed акций ещё не активен."),

    asset("SPX", "S&P 500", "indices", "CONTEXT_ONLY", ["Breadth", "Sector leadership", "Volatility", "Rates", "Credit", "Liquidity", "Macro"], "Cross-asset context exists; index decision feed is not active.", "Cross-asset контекст есть; decision feed индекса ещё не активирован."),
    asset("NDX", "Nasdaq 100", "indices", "CONTEXT_ONLY", ["Breadth", "Tech leadership", "Volatility", "Rates", "Liquidity", "Macro"], "Cross-asset context exists; index decision feed is not active.", "Cross-asset контекст есть; decision feed индекса ещё не активирован."),
    asset("DAX", "DAX", "indices", "RESEARCH", ["Breadth", "Rates", "EUR", "European growth", "Sector leadership"], "Market-data integration is queued.", "Интеграция market data находится в очереди."),
    asset("N225", "Nikkei 225", "indices", "RESEARCH", ["Breadth", "JPY", "Rates", "Export cycle", "Macro"], "Market-data integration is queued.", "Интеграция market data находится в очереди."),

    asset("XAU", "Gold", "commodities", "MODULE_READY", ["Real yields", "USD", "ETF flows", "COT positioning", "Options", "Curve", "Event risk", "Liquidity"], "Dedicated gold factor model exists; licensed production feed is required.", "Отдельная gold-factor модель готова; требуется licensed production feed."),
    asset("XAG", "Silver", "commodities", "CONTEXT_ONLY", ["Gold beta", "Industrial demand", "USD", "Rates", "Positioning", "Liquidity"], "Commodity decision feed is not active.", "Commodity decision feed ещё не активирован."),
    asset("WTI", "WTI Crude Oil", "commodities", "CONTEXT_ONLY", ["Curve", "Inventories", "OPEC supply", "Demand", "USD", "Geopolitics", "Positioning"], "Oil module contract exists; decision admission is context-only.", "Контракт oil-модуля существует; admission пока context-only."),
    asset("COPPER", "Copper", "commodities", "CONTEXT_ONLY", ["China growth", "Inventories", "USD", "Industrial cycle", "Positioning"], "Industrial-metals context exists; decision feed is not active.", "Контекст industrial metals есть; decision feed ещё не активирован."),

    asset("EURUSD", "EUR / USD", "fx", "CONTEXT_ONLY", ["Rate differential", "ECB", "Fed", "Inflation", "Growth", "Carry", "Positioning", "USD liquidity"], "FX module contract exists; macro context is available before decision activation.", "Контракт FX-модуля существует; macro context доступен до активации решений."),
    asset("USDJPY", "USD / JPY", "fx", "CONTEXT_ONLY", ["Rate differential", "BoJ", "Fed", "Carry", "Volatility", "Intervention risk"], "FX module contract exists; macro context is available before decision activation.", "Контракт FX-модуля существует; macro context доступен до активации решений."),
    asset("GBPUSD", "GBP / USD", "fx", "RESEARCH", ["Rate differential", "BoE", "Fed", "Inflation", "Growth", "Positioning"], "FX feed integration is queued.", "Интеграция FX feed находится в очереди."),

    asset("US2Y", "US Treasury 2Y", "rates", "CONTEXT_ONLY", ["Fed path", "Inflation", "Growth", "Liquidity", "Curve", "Positioning"], "Rates context is available through the macro layer; standalone admission is not active.", "Контекст ставок доступен через macro layer; отдельный admission ещё не активирован."),
    asset("US10Y", "US Treasury 10Y", "rates", "CONTEXT_ONLY", ["Growth", "Inflation", "Term premium", "Fed path", "Liquidity", "Curve", "Positioning"], "Rates context is available through the macro layer; standalone admission is not active.", "Контекст ставок доступен через macro layer; отдельный admission ещё не активирован."),
    asset("US30Y", "US Treasury 30Y", "rates", "RESEARCH", ["Term premium", "Inflation", "Supply", "Curve", "Positioning"], "Curve-intelligence expansion is queued.", "Расширение curve intelligence находится в очереди."),

    asset("TBILL-RWA", "Tokenized Treasuries", "rwa", "RESEARCH", ["Underlying quality", "Reserve proof", "Custodian", "Liquidity", "Yield", "Redemption", "Legal clarity"], "RWA risk/quality framework only. VETO does not claim execution or custody.", "Только RWA risk/quality framework. VETO не заявляет execution или custody."),
    asset("GOLD-RWA", "Tokenized Gold", "rwa", "RESEARCH", ["Reserve proof", "Custodian", "Redemption", "Spread", "Liquidity", "Legal clarity"], "Reserve and redemption verification is required before a VETO quality assessment.", "До VETO quality assessment нужна проверка резервов и redemption."),
    asset("RE-CREDIT", "Private Credit / Real Estate", "rwa", "RESEARCH", ["Legal structure", "Counterparty", "Collateral", "Cash flow", "Liquidity", "Valuation", "Redemption"], "Legal, liquidity and counterparty evidence must be source-verified before scoring.", "Legal, liquidity и counterparty evidence должны быть проверены по источникам до scoring."),
  ].map((item) => [item.symbol, item]),
);

function asset(symbol: string, name: string, assetClass: AssetClass, coverage: Coverage, factors: string[], noteEn: string, noteRu: string): AssetDefinition {
  return { symbol, name, assetClass, coverage, factors, noteEn, noteRu };
}

const CLASS_COPY: Record<AssetClass, { en: string; ru: string; icon: typeof Globe2 }> = {
  crypto: { en: "Crypto", ru: "Крипто", icon: Bitcoin },
  stocks: { en: "Stocks", ru: "Акции", icon: Building2 },
  indices: { en: "Indices", ru: "Индексы", icon: LineChart },
  commodities: { en: "Commodities", ru: "Товары", icon: Factory },
  fx: { en: "Currencies", ru: "Валюты", icon: Banknote },
  rates: { en: "Rates & Bonds", ru: "Ставки и облигации", icon: Landmark },
  rwa: { en: "RWA", ru: "RWA", icon: Coins },
};

function resolveDecision(symbol: string, admission: ReturnType<typeof useTradeAdmission>): ResolvedDecision | null {
  const longKey = admission.keyFor(symbol, "long");
  const shortKey = admission.keyFor(symbol, "short");
  const long = admission.byKey[longKey] as TradeAdmissionSnapshot | undefined;
  const short = admission.byKey[shortKey] as TradeAdmissionSnapshot | undefined;
  const trusted = [admission.trustedByKey[longKey] ? long : undefined, admission.trustedByKey[shortKey] ? short : undefined].filter(Boolean) as TradeAdmissionSnapshot[];
  const first = trusted[0];
  if (!first) return null;

  const longEnter = Boolean(admission.trustedByKey[longKey] && long?.action === "ENTER_LONG");
  const shortEnter = Boolean(admission.trustedByKey[shortKey] && short?.action === "ENTER_SHORT");
  if (longEnter && shortEnter) {
    return { action: "WAIT", confidence: Math.max(long?.confidence || 0, short?.confidence || 0), representative: first };
  }
  if (longEnter && long) return { action: "ENTER LONG", confidence: long.confidence, representative: long };
  if (shortEnter && short) return { action: "ENTER SHORT", confidence: short.confidence, representative: short };
  const veto = trusted.find((row) => row.action === "VETO");
  if (veto) return { action: "VETO", confidence: veto.confidence, representative: veto };
  const representative = trusted.reduce((best, row) => (row.confidence > best.confidence ? row : best), first);
  return { action: "WAIT", confidence: representative.confidence, representative };
}

function AssetIntelligencePage() {
  const { symbol: rawSymbol } = Route.useParams();
  const symbol = rawSymbol.toUpperCase();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const definition = ASSETS[symbol];
  const admission = useTradeAdmission();
  const markets = useLiveMarkets([symbol]);
  const safety = useMarketSafety();
  const decision = definition?.coverage === "LIVE_DECISION" ? resolveDecision(symbol, admission) : null;
  const market = markets.bySymbol[symbol];

  if (!definition) {
    return (
      <div className="veto-command-hero p-6 md:p-8">
        <div className="veto-eyebrow">VETO / MARKET UNIVERSE</div>
        <h1 className="mt-4 text-4xl font-semibold">{ru ? "Рынок пока не зарегистрирован" : "Market is not registered yet"}</h1>
        <p className="mt-4 max-w-2xl text-sm text-muted-foreground">{symbol}</p>
        <Link to="/markets" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="size-4" />{ru ? "Вернуться к рынкам" : "Back to Markets"}</Link>
      </div>
    );
  }

  const classCopy = CLASS_COPY[definition.assetClass];
  const Icon = classCopy.icon;
  const coverageText = coverageLabel(definition.coverage, ru);
  const actionTone = decision?.action === "VETO" ? "text-destructive" : decision?.action.startsWith("ENTER") ? "text-emerald-400" : "text-amber-300";
  const thesis = decision ? buildThesis(decision.representative, ru) : null;

  return (
    <div className="space-y-5">
      <section className="veto-command-hero p-5 md:p-7">
        <Link to="/markets" className="inline-flex items-center gap-2 text-[11px] font-semibold text-muted-foreground transition hover:text-foreground"><ArrowLeft className="size-3.5" />{ru ? "Все рынки" : "All markets"}</Link>
        <div className="mt-6 grid gap-7 xl:grid-cols-[1fr_400px] xl:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl border border-white/[.07] bg-black/20 text-primary"><Icon className="size-5" /></span>
              <div><div className="veto-eyebrow">VETO / {ru ? classCopy.ru.toUpperCase() : classCopy.en.toUpperCase()}</div><h1 className="mt-1 text-4xl font-semibold md:text-5xl">{definition.name} <span className="text-muted-foreground">· {definition.symbol}</span></h1></div>
            </div>
            <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">{ru ? definition.noteRu : definition.noteEn}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <CoverageTag coverage={definition.coverage} decision={Boolean(decision)} />
              <Tag tone="info">READ ONLY</Tag>
              {market && <Tag tone={markets.isLive ? "pos" : "warn"}>MARKET FEED {markets.connection}</Tag>}
            </div>
          </div>

          <div className="veto-glass-panel rounded-2xl p-5">
            <div className="veto-eyebrow">CURRENT VETO STATE</div>
            {decision ? (
              <>
                <div className={`mt-4 text-3xl font-semibold ${actionTone}`}>{decision.action}</div>
                <div className="mt-2 text-xs text-muted-foreground">{ru ? "Уверенность решения" : "Decision confidence"} · {Math.round(decision.confidence)} / 100</div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Stat label={ru ? "Evidence" : "Evidence"} value={`${Math.round(decision.representative.evidence_coverage * 100)}%`} />
                  <Stat label={ru ? "Safety" : "Safety"} value={safety.bySymbol[symbol]?.verdict || safety.status} />
                </div>
              </>
            ) : (
              <>
                <div className="mt-4 text-xl font-semibold text-muted-foreground">{coverageText}</div>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">{ru ? "VETO не генерирует решение, пока источник данных, factor model и admission contract не прошли production gate." : "VETO does not generate a decision until the data source, factor model and admission contract pass the production gate."}</p>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
        <div className="veto-glass-panel rounded-2xl p-5 md:p-6">
          <div className="veto-eyebrow">CURRENT THESIS</div>
          {thesis ? <p className="mt-4 max-w-3xl text-base leading-7">{thesis}</p> : <p className="mt-4 text-sm leading-6 text-muted-foreground">{ru ? "Тезис появится только после activation gate для этого рынка. Ни LLM, ни интерфейс не имеют права придумывать его заранее." : "The thesis appears only after this market passes its activation gate. Neither the LLM nor the interface is allowed to invent it beforehand."}</p>}

          {decision && decision.representative.review_reasons.length > 0 && (
            <div className="mt-5 border-t border-white/[.06] pt-4">
              <div className="text-[10px] font-semibold uppercase tracking-[.15em] text-muted-foreground">{ru ? "Что сейчас ограничивает решение" : "What constrains the decision now"}</div>
              <div className="mt-3 space-y-2">{decision.representative.review_reasons.slice(0, 4).map((reason) => <div key={reason} className="rounded-xl border border-white/[.05] bg-black/10 px-3 py-2 text-xs text-muted-foreground">{reason}</div>)}</div>
            </div>
          )}
        </div>

        <div className="veto-glass-panel rounded-2xl p-5 md:p-6">
          <div className="flex items-center gap-2 text-primary"><Radar className="size-4" /><span className="veto-eyebrow">SPECIALIZED EVIDENCE</span></div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            {definition.factors.map((factor) => <div key={factor} className="veto-control-cell rounded-xl p-3 text-xs font-medium">{factor}</div>)}
          </div>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <div className="veto-glass-panel rounded-2xl p-5 md:p-6">
          <div className="veto-eyebrow">WHAT CHANGES THE DECISION</div>
          {decision?.representative.reevaluate_when.length ? (
            <div className="mt-4 space-y-2">{decision.representative.reevaluate_when.slice(0, 5).map((trigger) => <div key={trigger} className="flex gap-3 rounded-xl border border-white/[.05] bg-black/10 p-3 text-xs leading-5 text-muted-foreground"><ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" />{trigger}</div>)}</div>
          ) : (
            <p className="mt-4 text-sm leading-6 text-muted-foreground">{ru ? "Next trigger станет доступен вместе с trusted admission для этого рынка." : "Next trigger becomes available with trusted admission for this market."}</p>
          )}
        </div>

        <div className="veto-glass-panel rounded-2xl p-5 md:p-6">
          <div className="flex items-center gap-2 text-primary"><ShieldCheck className="size-4" /><span className="veto-eyebrow">COVERAGE CONTRACT</span></div>
          <div className="mt-4 space-y-2">
            <ContractRow label={ru ? "Factor model" : "Factor model"} value={definition.coverage === "RESEARCH" ? (ru ? "В разработке" : "Research") : (ru ? "Определён" : "Defined")} />
            <ContractRow label={ru ? "Production feed" : "Production feed"} value={definition.coverage === "LIVE_DECISION" ? (markets.isLive ? "LIVE" : markets.connection) : (ru ? "Не активирован" : "Not activated")} />
            <ContractRow label="Admission" value={decision ? "TRUSTED" : (ru ? "Не публикуется" : "Not published")} />
            <ContractRow label="Execution" value={ru ? "ОТКЛЮЧЕНО" : "DISABLED"} />
          </div>
          {definition.coverage === "LIVE_DECISION" && (
            <Link to="/terminal/$symbol" params={{ symbol }} className="mt-4 flex items-center justify-between rounded-xl border border-primary/15 bg-primary/[.045] px-4 py-3 text-xs font-semibold text-primary transition hover:bg-primary/[.075]">
              <span>{ru ? "Открыть полный VETO review" : "Open full VETO review"}</span><ArrowRight className="size-4" />
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}

function buildThesis(row: TradeAdmissionSnapshot, ru: boolean) {
  if (row.action === "VETO") return ru ? "VETO блокирует новое действие: текущая доказательная картина нарушает один или несколько hard risk gates." : "VETO blocks new action: the current evidence violates one or more hard risk gates.";
  if (row.action === "ENTER_LONG") return ru ? "Структура evidence прошла admission для LONG. Решение остаётся действительным только пока сохраняются перечисленные условия пересмотра." : "The evidence structure passed LONG admission. The decision remains valid only while its reconsideration conditions remain intact.";
  if (row.action === "ENTER_SHORT") return ru ? "Структура evidence прошла admission для SHORT. Решение остаётся действительным только пока сохраняются перечисленные условия пересмотра." : "The evidence structure passed SHORT admission. The decision remains valid only while its reconsideration conditions remain intact.";
  return ru ? "VETO продолжает наблюдение: evidence пока недостаточно асимметричен для нового входа, поэтому каноническое решение остаётся WAIT." : "VETO keeps watching: evidence is not asymmetric enough for a new entry, so the canonical decision remains WAIT.";
}

function coverageLabel(coverage: Coverage, ru: boolean) {
  if (coverage === "LIVE_DECISION") return ru ? "ОЖИДАЕМ TRUSTED DATA" : "AWAITING TRUSTED DATA";
  if (coverage === "MODULE_READY") return ru ? "МОДУЛЬ ГОТОВ · НУЖЕН FEED" : "MODULE READY · FEED REQUIRED";
  if (coverage === "CONTEXT_ONLY") return ru ? "ТОЛЬКО КОНТЕКСТ" : "CONTEXT ONLY";
  return ru ? "ИССЛЕДОВАНИЕ" : "RESEARCH";
}

function CoverageTag({ coverage, decision }: { coverage: Coverage; decision: boolean }) {
  if (decision) return <Tag tone="pos">LIVE DECISION</Tag>;
  if (coverage === "MODULE_READY") return <Tag tone="info">MODULE READY</Tag>;
  if (coverage === "CONTEXT_ONLY") return <Tag tone="warn">CONTEXT ONLY</Tag>;
  if (coverage === "LIVE_DECISION") return <Tag tone="warn">AWAITING DATA</Tag>;
  return <Tag tone="neutral">RESEARCH</Tag>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="veto-control-cell rounded-xl p-3"><div className="text-[9px] uppercase tracking-[.14em] text-muted-foreground">{label}</div><div className="mt-2 truncate text-sm font-semibold">{value}</div></div>;
}

function ContractRow({ label, value }: { label: string; value: string }) {
  return <div className="veto-control-cell flex items-center justify-between gap-4 rounded-xl px-3 py-2.5"><span className="text-[10px] text-muted-foreground">{label}</span><span className="text-[10px] font-semibold">{value}</span></div>;
}
