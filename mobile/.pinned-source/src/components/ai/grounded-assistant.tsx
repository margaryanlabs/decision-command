import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Brain, Database, Eye, Search, Sparkles, Target } from "lucide-react";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { useDataHealth } from "@/data/intelligence/use-data-health";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useMultimodelConsensusUniverse } from "@/data/intelligence/use-multimodel-live";
import { useVenueComparison } from "@/data/venues/use-venue-comparison";
import {
  calculateDecisionBaseline,
  loadDecisionMemory,
  reconcileDecisionMemory,
} from "@/domain/decision-memory";
import {
  answerGroundedQuestion,
  groundedSuggestions,
} from "@/domain/grounded-ai";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { buildPublicBridgePacket } from "@/domain/veto-chatgpt-bridge";
import { useI18n } from "@/lib/i18n";

type Msg = {
  role: "user" | "assistant" | "external";
  text: string;
  sources?: string[];
  confidence?: "HIGH" | "MEDIUM" | "LIMITED";
};

const memoryLabel = (value: string, ru: boolean) =>
  value === "ESTABLISHED"
    ? (ru ? "Зрелая память" : "Established memory")
    : value === "EARLY"
      ? (ru ? "Память формируется" : "Memory forming")
      : (ru ? "Нужно больше истории" : "More history needed");

const answerConfidenceLabel = (value: Msg["confidence"], ru: boolean) =>
  value === "HIGH"
    ? (ru ? "Высокая уверенность" : "High confidence")
    : value === "MEDIUM"
      ? (ru ? "Средняя уверенность" : "Medium confidence")
      : (ru ? "Ограниченная уверенность" : "Limited confidence");

const portfolioRiskLabel = (value: string, ru: boolean) => {
  const key = value.toUpperCase();
  if (key === "CRITICAL") return ru ? "Критический" : "Critical";
  if (key === "HIGH" || key === "ELEVATED") return ru ? "Повышенный" : "Elevated";
  if (key === "MODERATE") return ru ? "Средний" : "Moderate";
  if (key === "LOW") return ru ? "Низкий" : "Low";
  return ru ? "Не рассчитан" : "Not calculated";
};

export function GroundedAssistant({
  compact = false,
  initialQuestion,
}: {
  compact?: boolean;
  initialQuestion?: string;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [input, setInput] = useState("");
  const initialQuestionAsked = useRef<string | null>(null);
  const [focusSymbol, setFocusSymbol] = useState("BTC");
  const [pendingFocusedSymbol, setPendingFocusedSymbol] = useState<string | null>(null);
  const ledger = useConsolidatedLedger();
  const venue = useVenueComparison(focusSymbol);
  const radar = useDecisionRadar();
  const publicHealth = useDataHealth();
  const runtimeHealth = useRuntimeHealth();
  const multimodel = useMultimodelConsensusUniverse();
  const memory = useMemo(
    () => reconcileDecisionMemory(loadDecisionMemory(), ledger.events),
    [ledger.events],
  );
  const baseline = useMemo(() => calculateDecisionBaseline(memory), [memory]);
  const prompts = useMemo(() => groundedSuggestions(locale), [locale]);
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      text: ru
        ? "Я отвечаю только из подтверждённого состояния VETO. Если evidence недостаточно, я скажу это прямо."
        : "I answer only from confirmed VETO state. If evidence is insufficient, I will say so explicitly.",
      sources: ["Observed state only", "Decision Memory"],
      confidence: "HIGH",
    },
  ]);

  const context = useMemo(
    () => ({
      accounts: ledger.accounts,
      ledgerSummary: ledger.summary,
      events: ledger.events,
      routing: venue.routing,
      decisionMemory: memory,
      currentDecisions: radar.snapshots.map((snapshot) => ({
        symbol: snapshot.symbol,
        state: snapshot.state,
        confidence: snapshot.confidence,
        price: snapshot.price,
        updatedAt: snapshot.updatedAt,
        priceUpdatedAt: snapshot.priceUpdatedAt,
        reasonCodes: snapshot.reasonCodes,
        isLive: snapshot.isLive,
        evidenceCoverage: snapshot.evidenceCoverage,
        safetyScore: snapshot.safetyScore,
        nextTrigger: snapshot.nextTrigger,
        modelVersion: snapshot.modelVersion,
        consensusState: multimodel.bySymbol[snapshot.symbol]?.state ?? null,
        consensusFresh: multimodel.bySymbol[snapshot.symbol]?.fresh ?? false,
        disagreementScore: multimodel.bySymbol[snapshot.symbol]?.disagreement_score ?? null,
        activeProviders: multimodel.bySymbol[snapshot.symbol]?.active_providers ?? [],
      })),
      sourceHealth: {
        readTransport:publicHealth.transport,
        effectiveLive:publicHealth.transport==="LIVE"?publicHealth.rows.filter(row=>row.effectiveStatus==="LIVE").length:null,
        totalRows:publicHealth.transport==="LIVE"?publicHealth.rows.length:null,
        degradedDatasets:publicHealth.datasets.filter(row=>row.status!=="LIVE").map(row=>row.dataset),
        lastProjectionAt:publicHealth.rows.length?Math.max(...publicHealth.rows.map(row=>Date.parse(row.updated_at)).filter(Number.isFinite)):null,
        runtimeStatus:runtimeHealth.effective,
        runtimeReason:runtimeHealth.reasonCode,
      },
      locale,
    }),
    [
      ledger.accounts,
      ledger.summary,
      ledger.events,
      venue.routing,
      memory,
      radar.snapshots,
      multimodel.bySymbol,
      publicHealth.transport,
      publicHealth.rows,
      publicHealth.datasets,
      runtimeHealth.effective,
      runtimeHealth.reasonCode,
      locale,
    ],
  );

  function ask(raw: string) {
    const question = raw.trim();
    if (!question) return;
    const response = answerGroundedQuestion(question, context);
    setMessages((current) => [
      ...current,
      { role: "user", text: question },
      {
        role: "assistant",
        text: response.answer,
        sources: response.sources,
        confidence: response.confidence,
      },
    ]);
    setInput("");
  }

  useEffect(() => {
    const question = initialQuestion?.trim();
    if (!question || initialQuestionAsked.current === question) return;
    initialQuestionAsked.current = question;
    ask(question);
  }, [initialQuestion]);

  function askFocused(symbol: string) {
    setFocusSymbol(symbol);
    setPendingFocusedSymbol(symbol);
  }

  useEffect(() => {
    if (!pendingFocusedSymbol) return;
    if (focusSymbol !== pendingFocusedSymbol) return;
    if (venue.routing.symbol.toUpperCase() !== pendingFocusedSymbol) return;

    const question = ru
      ? `Что VETO говорит о ${pendingFocusedSymbol} прямо сейчас и что изменит решение?`
      : `What is VETO saying about ${pendingFocusedSymbol} right now, and what would change the decision?`;
    const response = answerGroundedQuestion(question, context);
    setMessages((current) => [
      ...current,
      { role: "user", text: question },
      {
        role: "assistant",
        text: response.answer,
        sources: response.sources,
        confidence: response.confidence,
      },
    ]);
    setPendingFocusedSymbol(null);
  }, [pendingFocusedSymbol, focusSymbol, venue.routing.symbol, context, ru]);

  const configured = Math.max(ledger.configuredVenues, ledger.liveVenues);
  const coverage = configured
    ? `${ledger.liveVenues}/${configured}`
    : (ru ? "Не подключено" : "Not connected");
  const confidenceScore =
    baseline.confidence === "ESTABLISHED"
      ? 100
      : baseline.confidence === "EARLY"
        ? 58
        : Math.min(35, baseline.resolvedDecisions * 3.5);
  const tone = (confidence?: Msg["confidence"]) =>
    confidence === "HIGH" ? "pos" : confidence === "MEDIUM" ? "warn" : "neutral";

  const [bridgeStatus, setBridgeStatus] = useState<"IDLE" | "COPIED" | "MANUAL">("IDLE");
  const [externalText, setExternalText] = useState("");
  const [showExternalImport, setShowExternalImport] = useState(false);
  const [packetInfo, setPacketInfo] = useState("");
  async function copyPublicChatGPTContext() {
    const packet = buildPublicBridgePacket(
      radar.snapshots.map(row=>({
        symbol: row.symbol, state: row.state, isLive: row.isLive,
        updatedAt: row.updatedAt, price: row.price, confidence: row.confidence,
        safetyScore: row.safetyScore, evidenceCoverage: row.evidenceCoverage,
      })),
      input, locale,
    );
    setPacketInfo(ru ? `${packet.eligible} свежих записей · ${packet.omitted} пропущены · ${packet.createdAt}`
      : `${packet.eligible} fresh records · ${packet.omitted} omitted · ${packet.createdAt}`);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(packet.text);
      setBridgeStatus("COPIED");
    } catch {
      window.prompt(ru ? "Скопируйте этот публичный отчёт в ChatGPT:" : "Copy this public report to ChatGPT:", packet.text);
      setBridgeStatus("MANUAL");
    }
  }
  function importExternalReply() {
    const reply = externalText.trim();
    if (!reply || reply.length > 12000) return;
    setMessages(current=>[...current,{
      role:"external", text:reply,
      sources:[ru ? "Вставлено пользователем · не проверено VETO" : "User-pasted · NOT verified by VETO"],
      confidence:"LIMITED",
    }]);
    setExternalText("");
    setShowExternalImport(false);
  }

  const conversation = (
    <Panel
      title={ru ? "Спросить VETO" : "Ask VETO"}
      subtitle={ru ? "Вопрос → evidence → источники → уверенность" : "Question → evidence → sources → confidence"}
      action={<Tag tone="info">{ru ? "ПРОВЕРЕННЫЕ ДАННЫЕ" : "VERIFIED EVIDENCE"}</Tag>}
      className={compact ? "veto-ai-console h-full min-h-0" : "veto-ai-console min-h-[70vh]"}
      bodyClassName="flex min-h-0 flex-col gap-4 p-4"
    >
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {PRODUCTION_DECISION_SYMBOLS.map((symbol) => (
          <button
            key={symbol}
            type="button"
            onClick={() => askFocused(symbol)}
            className={`shrink-0 rounded-xl border px-2.5 py-2 transition ${
              focusSymbol === symbol
                ? "border-info/30 bg-info/[.06]"
                : "border-hairline bg-background/30 hover:border-white/[.14]"
            }`}
          >
            <AssetIdentity symbol={symbol} size={22} compact />
          </button>
        ))}
      </div>

      <div className={`${compact ? "min-h-[260px]" : ""} flex-1 space-y-5 overflow-y-auto pr-1`}>
        {messages.map((message, index) => (
          <div key={index} className={message.role === "user" ? "flex justify-end" : "flex gap-3"}>
            {message.role === "assistant" || message.role === "external" ? (
              <span className="veto-ai-mark mt-1 grid size-9 shrink-0 place-items-center rounded-xl text-info">
                <Sparkles className="size-4" />
              </span>
            ) : null}
            <div
              className={
                message.role === "user"
                  ? "veto-ai-user-message max-w-[86%] rounded-2xl px-4 py-3 text-sm"
                  : "veto-ai-answer max-w-[92%] rounded-2xl px-4 py-3 text-sm"
              }
            >
              {message.role === "external" ? <div className="mb-2 text-[10px] font-bold tracking-wide text-amber-300">{ru ? "ВНЕШНИЙ CHATGPT · НЕ ПРОВЕРЕНО · БЕЗ ПРАВА ТОРГОВЛИ" : "EXTERNAL CHATGPT · UNVERIFIED · NO TRADE AUTHORITY"}</div> : null}
              <div className="whitespace-pre-line leading-6">{message.text}</div>
              {message.confidence ? (
                <div className="mt-3">
                  <Tag tone={tone(message.confidence)}>
                    {answerConfidenceLabel(message.confidence, ru)}
                  </Tag>
                </div>
              ) : null}
              {message.sources ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {message.sources.filter(Boolean).map((source) => (
                    <Tag key={source} tone="neutral">{source}</Tag>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          ask(input);
        }}
        className="veto-ai-composer relative border-t border-hairline pt-3"
      >
        <Search className="absolute left-3 top-[1.38rem] size-4 text-muted-foreground" />
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={ru ? "Спроси VETO, что данные уже доказывают…" : "Ask VETO what the data already proves…"}
          className="h-12 w-full rounded-xl pl-10 pr-28 text-sm outline-none"
        />
        <button className="absolute right-1.5 top-[1.05rem] rounded-lg border border-info/20 bg-info/[.08] px-3 py-2 text-xs font-semibold text-info transition hover:bg-info/[.13]">
          {ru ? "Спросить" : "Ask"}
        </button>
      </form>
      <div className="rounded-2xl border border-[#ff947b]/25 bg-[#ff947b]/[.035] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-bold tracking-[.11em] text-[#ffa58e]">VETO × CHATGPT / NO-API BRIDGE</p>
            <h3 className="mt-2 text-base font-semibold">{ru ? "Обсудить данные с ChatGPT" : "Review VETO evidence with ChatGPT"}</h3>
            <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">{ru ? "Шаг 1. Скопируйте публичный пакет. Шаг 2. Откройте ChatGPT и вставьте его в диалог. Шаг 3. При желании вставьте ответ обратно. Это ручной мост — ChatGPT не встроен в сайт, личные счета и ключи не экспортируются." : "1. Copy the public evidence packet. 2. Open ChatGPT and paste it. 3. Optionally paste its response back. This is a manual bridge, not an embedded model. Accounts and keys are excluded."}</p>
            {packetInfo ? <div role="status" className="mt-2 break-words text-[10px] text-amber-200/80">{packetInfo}</div> : null}
          </div>
          <div className="flex flex-wrap gap-2 sm:max-w-[300px]">
            <button type="button" onClick={() => void copyPublicChatGPTContext()} className="rounded-lg border border-[#ffa58e]/35 px-3 py-2.5 text-xs font-semibold text-foreground hover:bg-white/[.07]">{bridgeStatus === "COPIED" ? (ru ? "Пакет скопирован ✓" : "Packet copied ✓") : (ru ? "1 · Копировать данные" : "1 · Copy public data")}</button>
            <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#f17d6a] px-3 py-2.5 text-xs font-bold text-[#160705] hover:bg-[#ffa08c]">{ru ? "2 · Открыть ChatGPT ↗" : "2 · Open ChatGPT ↗"}</a>
            <button type="button" onClick={() => setShowExternalImport(v=>!v)} aria-expanded={showExternalImport} className="rounded-lg border border-white/15 px-3 py-2.5 text-xs font-semibold text-foreground hover:bg-white/[.07]">{ru ? "3 · Вставить ответ" : "3 · Paste response"}</button>
          </div>
        </div>
        {showExternalImport ? <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
          <label htmlFor="veto-chatgpt-return" className="block text-xs font-semibold">{ru ? "Ответ из ChatGPT (только локальный просмотр, не сохраняется)" : "ChatGPT response (local view only, not stored)"}</label>
          <textarea id="veto-chatgpt-return" maxLength={12000} value={externalText} onChange={e=>setExternalText(e.target.value)} placeholder={ru ? "Вставьте текст из ChatGPT…" : "Paste the response from ChatGPT…"} rows={5} className="min-h-24 w-full resize-y rounded-xl border border-white/15 bg-black/30 p-3 text-sm text-foreground outline-none focus:border-[#ffa58e]/45" />
          <p className="text-[11px] text-amber-200/75">{ru ? "Внешний текст не считается проверенным ответом VETO, не влияет на сигналы, сделки или портфель." : "External text is unverified; it never affects VETO trading, research approvals or portfolio."}</p>
          <button type="button" disabled={!externalText.trim()} onClick={importExternalReply} className="rounded-lg bg-[#f17d6a] px-4 py-2.5 text-xs font-bold text-[#160705] disabled:opacity-40">{ru ? "Добавить в этот чат как непроверенный текст" : "Add as unverified external text"}</button>
        </div> : null}
      </div>
    </Panel>
  );

  if (compact) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-white/[.07] bg-white/[.02] p-3">
            <div className="label-xs">{ru ? "LIVE РЕШЕНИЯ" : "LIVE DECISIONS"}</div>
            <div className="num mt-1 text-lg font-semibold">{radar.snapshots.filter((snapshot) => snapshot.isLive).length}</div>
          </div>
          <div className="rounded-xl border border-white/[.07] bg-white/[.02] p-3">
            <div className="label-xs">{ru ? "МОДЕЛИ" : "MODELS"}</div>
            <div className="num mt-1 text-lg font-semibold">{multimodel.rows.filter((row) => row.fresh && row.state === "READY").length}</div>
          </div>
          <div className="rounded-xl border border-white/[.07] bg-white/[.02] p-3">
            <div className="label-xs">{ru ? "РИСК" : "RISK"}</div>
            <div className="mt-1 truncate text-sm font-semibold">{portfolioRiskLabel(ledger.risk.riskLevel, ru)}</div>
          </div>
        </div>
        <div className="min-h-0 flex-1">{conversation}</div>
      </div>
    );
  }

  return (
    <div className="veto-ai-workspace space-y-4">
      <section className="veto-ai-hero relative overflow-hidden rounded-[1.7rem] border p-5 md:p-8">
        <div className="relative grid gap-8 xl:grid-cols-[1fr_360px] xl:items-center">
          <div>
            <div className="veto-eyebrow">VETO / INTELLIGENCE</div>
            <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">
              {ru
                ? "Не спрашивай ИИ, куда пойдёт рынок. Спроси, что данные уже позволяют утверждать."
                : "Don’t ask AI where the market will go. Ask what the evidence already allows you to claim."}
            </h1>
            <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "Портфель, routing, ledger, Decision Memory и Financial Intelligence Officer задают границы ответа. Никаких вымышленных цифр и прогнозов без evidence."
                : "Portfolio, routing, ledger, Decision Memory and the Financial Intelligence Officer define the answer boundary. No fabricated numbers or unsupported forecasts."}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Tag tone={ledger.accounts.length ? "pos" : "warn"}>
                {ledger.accounts.length
                  ? (ru ? "Портфель подключён" : "Portfolio connected")
                  : (ru ? "Портфель не подключён" : "Portfolio not connected")}
              </Tag>
              <Tag tone={baseline.confidence === "ESTABLISHED" ? "pos" : baseline.confidence === "EARLY" ? "warn" : "neutral"}>
                {memoryLabel(baseline.confidence, ru)}
              </Tag>
              <Tag tone={venue.routing.degraded ? "warn" : "pos"}>
                {venue.routing.degraded
                  ? (ru ? "Маршрутизация частичная" : "Routing partial")
                  : (ru ? "Маршрутизация готова" : "Routing ready")}
              </Tag>
            </div>
          </div>

          <div className="veto-ai-evidence-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="veto-eyebrow">{ru ? "ПОКРЫТИЕ ДАННЫХ" : "EVIDENCE COVERAGE"}</span>
              <Database className="size-4 text-info" />
            </div>
            <div className="mt-5 flex items-end justify-between gap-3">
              <div>
                <div className="num text-6xl font-semibold tracking-[-.06em]">{Math.round(confidenceScore)}</div>
                <div className="text-xs text-muted-foreground">
                  {ru ? "/100 зрелость персонального контекста" : "/100 personal context maturity"}
                </div>
              </div>
              <Tag tone={baseline.confidence === "ESTABLISHED" ? "pos" : baseline.confidence === "EARLY" ? "warn" : "neutral"}>
                {memoryLabel(baseline.confidence, ru)}
              </Tag>
            </div>
            <Meter
              value={confidenceScore}
              tone={baseline.confidence === "ESTABLISHED" ? "pos" : baseline.confidence === "EARLY" ? "warn" : "info"}
              className="mt-5"
            />
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Stat label="Live venues" value={coverage} />
              <Stat label="Resolved decisions" value={baseline.resolvedDecisions} />
            </div>
          </div>
        </div>
      </section>

      <section className="veto-ai-metrics grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-4"><Stat label={ru ? "Live-площадки" : "Live venues"} value={coverage} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Live-решения" : "Live decisions"} value={radar.snapshots.filter((snapshot) => snapshot.isLive).length} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Модельный consensus" : "Model consensus"} value={multimodel.rows.filter((row) => row.fresh && row.state === "READY").length} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Риск портфеля" : "Portfolio risk"} value={portfolioRiskLabel(ledger.risk.riskLevel, ru)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Decision Memory" : "Decision memory"} value={baseline.sampleSize} /></Panel>
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        <Link to="/gods-eye" className="group rounded-2xl border border-hairline bg-surface p-4 transition hover:border-info/25 hover:bg-info/[.025]">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-semibold"><Eye className="size-4 text-info" />{ru ? "Сравнить модели" : "Compare models"}</span>
            <ArrowUpRight className="size-4 text-muted-foreground transition group-hover:text-info" />
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {ru
              ? "God’s Eye показывает Core, Kronos и новостной контекст по всем активам отдельно."
              : "God’s Eye shows Core, Kronos and narrative context separately across the live universe."}
          </p>
        </Link>
        <Link to="/fio" className="group rounded-2xl border border-hairline bg-surface p-4 transition hover:border-primary/25 hover:bg-primary/[.025]">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-semibold"><Target className="size-4 text-primary" />{ru ? "Запустить расследование FIO" : "Launch an FIO investigation"}</span>
            <ArrowUpRight className="size-4 text-muted-foreground transition group-hover:text-primary" />
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Отдельная миссия: гипотезы, red team, независимость источников и влияние на решение."
              : "A dedicated mission: hypotheses, red team, source independence and decision impact."}
          </p>
        </Link>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        {conversation}
        <div className="space-y-4">
          <Panel title={ru ? "Evidence prompts" : "Evidence prompts"} subtitle={ru ? "Высокосигнальные вопросы" : "High-signal questions"} bodyClassName="p-0">
            <ul className="veto-ai-prompts divide-y divide-hairline">
              {prompts.map((prompt, index) => (
                <li key={prompt}>
                  <button onClick={() => ask(prompt)} className="w-full px-4 py-4 text-left transition">
                    <div className="flex gap-3">
                      <span className="num text-[10px] text-info/70">0{index + 1}</span>
                      <span className="text-sm leading-5 text-muted-foreground">{prompt}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Decision Memory" action={<Brain className="size-4 text-info" />}>
            <div className="space-y-3 text-xs leading-5 text-muted-foreground">
              <p>
                {ru
                  ? "Память становится надёжнее по мере накопления подтверждённых исходов: меньше 10 — ранняя стадия, 10–29 — формируется, от 30 — зрелый контекст."
                  : "Decision Memory becomes more reliable as verified outcomes accumulate: fewer than 10 is early, 10–29 is forming, and 30+ is established context."}
              </p>
              <div className="rounded-xl border border-info/10 bg-info/[.025] p-3">
                {ru
                  ? "Прибыльная ошибка не становится хорошим решением. Убыточное дисциплинированное решение не становится плохим автоматически."
                  : "A profitable mistake does not become a good decision. A losing disciplined decision does not automatically become a bad one."}
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
