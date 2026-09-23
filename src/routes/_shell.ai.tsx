import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Brain, Database, Eye, Search, Sparkles, Target } from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import { useVenueComparison } from "@/data/venues/use-venue-comparison";
import { calculateDecisionBaseline, loadDecisionMemory, reconcileDecisionMemory } from "@/domain/decision-memory";
import { answerGroundedQuestion, groundedSuggestions } from "@/domain/grounded-ai";
import { useI18n } from "@/lib/i18n";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { useMultimodelConsensusUniverse } from "@/data/intelligence/use-multimodel-live";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";

export const Route=createFileRoute("/_shell/ai")({head:()=>({meta:[{title:"VETO Intelligence — Evidence Grounded"},{name:"description",content:"Evidence-grounded portfolio, execution, routing, Decision Memory and mission-driven financial intelligence."}]}),component:AiPage});
type Msg={role:"user"|"assistant";text:string;sources?:string[];confidence?:"HIGH"|"MEDIUM"|"LIMITED"};
const memoryLabel=(value:string,ru:boolean)=>
 value==="ESTABLISHED"?(ru?"Зрелая память":"Established memory"):
 value==="EARLY"?(ru?"Память формируется":"Memory forming"):
 (ru?"Нужно больше истории":"More history needed");
const answerConfidenceLabel=(value:Msg["confidence"],ru:boolean)=>
 value==="HIGH"?(ru?"Высокая уверенность":"High confidence"):
 value==="MEDIUM"?(ru?"Средняя уверенность":"Medium confidence"):
 (ru?"Ограниченная уверенность":"Limited confidence");
const portfolioRiskLabel=(value:string,ru:boolean)=>{
 const key=value.toUpperCase();
 if(key==="CRITICAL") return ru?"Критический":"Critical";
 if(key==="HIGH"||key==="ELEVATED") return ru?"Повышенный":"Elevated";
 if(key==="MODERATE") return ru?"Средний":"Moderate";
 if(key==="LOW") return ru?"Низкий":"Low";
 return ru?"Не рассчитан":"Not calculated";
};
function AiPage(){
 const {locale}=useI18n(),ru=locale==="ru";
 const [input,setInput]=useState(""),[focusSymbol,setFocusSymbol]=useState("BTC");
 const ledger=useConsolidatedLedger(),venue=useVenueComparison(focusSymbol),radar=useDecisionRadar(),multimodel=useMultimodelConsensusUniverse();
 const memory=useMemo(()=>reconcileDecisionMemory(loadDecisionMemory(),ledger.events),[ledger.events]),baseline=useMemo(()=>calculateDecisionBaseline(memory),[memory]),prompts=useMemo(()=>groundedSuggestions(locale),[locale]);
 const [messages,setMessages]=useState<Msg[]>([{role:"assistant",text:ru?"Я отвечаю только из подтверждённого состояния VETO. Если evidence недостаточно, я скажу это прямо.":"I answer only from confirmed VETO state. If evidence is insufficient, I will say so explicitly.",sources:["Observed state only","Decision Memory"],confidence:"HIGH"}]);
 const context=useMemo(()=>({
  accounts:ledger.accounts,
  ledgerSummary:ledger.summary,
  events:ledger.events,
  routing:venue.routing,
  decisionMemory:memory,
  currentDecisions:radar.snapshots.map(snapshot=>({
    symbol:snapshot.symbol,
    state:snapshot.state,
    confidence:snapshot.confidence,
    price:snapshot.price,
    updatedAt:snapshot.updatedAt,
    isLive:snapshot.isLive,
    evidenceCoverage:snapshot.evidenceCoverage,
    safetyScore:snapshot.safetyScore,
    nextTrigger:snapshot.nextTrigger,
    modelVersion:snapshot.modelVersion,
    consensusState:multimodel.bySymbol[snapshot.symbol]?.state ?? null,
    consensusFresh:multimodel.bySymbol[snapshot.symbol]?.fresh ?? false,
    disagreementScore:multimodel.bySymbol[snapshot.symbol]?.disagreement_score ?? null,
    activeProviders:multimodel.bySymbol[snapshot.symbol]?.active_providers ?? [],
  })),
  locale
 }),[ledger.accounts,ledger.summary,ledger.events,venue.routing,memory,radar.snapshots,multimodel.bySymbol,locale]);
 function ask(q:string){const question=q.trim();if(!question)return;const res=answerGroundedQuestion(question,context);setMessages(m=>[...m,{role:"user",text:question},{role:"assistant",text:res.answer,sources:res.sources,confidence:res.confidence}]);setInput("")}
 function askFocused(symbol:string){setFocusSymbol(symbol);ask(ru?`Что VETO говорит о ${symbol} прямо сейчас и что изменит решение?`:`What is VETO saying about ${symbol} right now, and what would change the decision?`)}
 const configured=Math.max(ledger.configuredVenues,ledger.liveVenues),coverage=configured?`${ledger.liveVenues}/${configured}`:(ru?"Не подключено":"Not connected"),confidenceScore=baseline.confidence==="ESTABLISHED"?100:baseline.confidence==="EARLY"?58:Math.min(35,baseline.resolvedDecisions*3.5),tone=(c?:Msg["confidence"])=>c==="HIGH"?"pos":c==="MEDIUM"?"warn":"neutral";
 return <div className="veto-ai-workspace space-y-4">
  <section className="veto-ai-hero relative overflow-hidden rounded-[1.7rem] border p-5 md:p-8"><div className="relative grid gap-8 xl:grid-cols-[1fr_360px] xl:items-center"><div><div className="veto-eyebrow">VETO / INTELLIGENCE</div><h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">{ru?"Не спрашивай ИИ, куда пойдёт рынок. Спроси, что данные уже позволяют утверждать.":"Don’t ask AI where the market will go. Ask what the evidence already allows you to claim."}</h1><p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">{ru?"Портфель, routing, ledger, Decision Memory и Financial Intelligence Officer задают границы ответа. Никаких вымышленных цифр и красивых прогнозов без evidence.":"Portfolio, routing, ledger, Decision Memory and the Financial Intelligence Officer define the answer boundary. No fabricated numbers or unsupported forecasts."}</p><div className="mt-6 flex flex-wrap gap-2"><Tag tone={ledger.accounts.length?"pos":"warn"}>{ledger.accounts.length?(ru?"Портфель подключён":"Portfolio connected"):(ru?"Портфель не подключён":"Portfolio not connected")}</Tag><Tag tone={baseline.confidence==="ESTABLISHED"?"pos":baseline.confidence==="EARLY"?"warn":"neutral"}>{baseline.confidence==="ESTABLISHED"?(ru?"Память зрелая":"Memory established"):baseline.confidence==="EARLY"?(ru?"Память формируется":"Memory forming"):(ru?"Нужно больше истории":"More history needed")}</Tag><Tag tone={venue.routing.degraded?"warn":"pos"}>{venue.routing.degraded?(ru?"Маршрутизация частичная":"Routing partial"):(ru?"Маршрутизация готова":"Routing ready")}</Tag></div></div><div className="veto-ai-evidence-card rounded-2xl p-5"><div className="flex items-center justify-between"><span className="veto-eyebrow">{ru?"ПОКРЫТИЕ ДАННЫХ":"EVIDENCE COVERAGE"}</span><Database className="size-4 text-info"/></div><div className="mt-5 flex items-end justify-between"><div><div className="num text-6xl font-semibold tracking-[-.06em]">{Math.round(confidenceScore)}</div><div className="text-xs text-muted-foreground">{ru?"/100 зрелость персонального контекста":"/100 personal context maturity"}</div></div><Tag tone={baseline.confidence==="ESTABLISHED"?"pos":baseline.confidence==="EARLY"?"warn":"neutral"}>{memoryLabel(baseline.confidence,ru)}</Tag></div><Meter value={confidenceScore} tone={baseline.confidence==="ESTABLISHED"?"pos":baseline.confidence==="EARLY"?"warn":"info"} className="mt-5"/><div className="mt-5 grid grid-cols-2 gap-3"><Stat label="Live venues" value={coverage}/><Stat label="Resolved decisions" value={baseline.resolvedDecisions}/></div></div></div></section>
  <section className="veto-ai-metrics grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><Panel bodyClassName="p-4"><Stat label={ru?"Live-площадки":"Live venues"} value={coverage}/></Panel><Panel bodyClassName="p-4"><Stat label={ru?"Live-решения":"Live decisions"} value={radar.snapshots.filter(snapshot=>snapshot.isLive).length}/></Panel><Panel bodyClassName="p-4"><Stat label={ru?"Модельный consensus":"Model consensus"} value={multimodel.rows.filter(row=>row.fresh&&row.state==="READY").length}/></Panel><Panel bodyClassName="p-4"><Stat label={ru?"Риск портфеля":"Portfolio risk"} value={portfolioRiskLabel(ledger.risk.riskLevel,ru)}/></Panel><Panel bodyClassName="p-4"><Stat label={ru?"Decision Memory":"Decision memory"} value={baseline.sampleSize}/></Panel></section>
  <section className="grid gap-3 lg:grid-cols-2">
   <Link to="/gods-eye" className="group rounded-2xl border border-hairline bg-surface p-4 transition hover:border-info/25 hover:bg-info/[.025]"><div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-semibold"><Eye className="size-4 text-info"/>{ru?"Сравнить модели":"Compare models"}</span><ArrowUpRight className="size-4 text-muted-foreground transition group-hover:text-info"/></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{ru?"God’s Eye показывает Core, Kronos и новостной контекст по всем 10 активам отдельно.":"God’s Eye shows Core, Kronos and narrative context separately across all 10 assets."}</p></Link>
   <Link to="/fio" className="group rounded-2xl border border-hairline bg-surface p-4 transition hover:border-primary/25 hover:bg-primary/[.025]"><div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-semibold"><Target className="size-4 text-primary"/>{ru?"Запустить расследование FIO":"Launch an FIO investigation"}</span><ArrowUpRight className="size-4 text-muted-foreground transition group-hover:text-primary"/></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{ru?"Отдельная миссия: гипотезы, red team, независимость источников и влияние на решение.":"A dedicated mission: hypotheses, red team, source independence and decision impact."}</p></Link>
  </section>
  <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]"><Panel title={ru?"Спросить VETO":"Ask VETO"} subtitle={ru?"Вопрос → evidence → источники → уверенность":"Question → evidence → sources → confidence"} action={<Tag tone="info">{ru?"ПРОВЕРЕННЫЕ ДАННЫЕ":"VERIFIED EVIDENCE"}</Tag>} className="veto-ai-console min-h-[70vh]" bodyClassName="flex flex-col gap-4 p-4"><div className="flex gap-1.5 overflow-x-auto pb-1">{PRODUCTION_DECISION_SYMBOLS.map(symbol=><button key={symbol} type="button" onClick={()=>askFocused(symbol)} className={`shrink-0 rounded-xl border px-2.5 py-2 transition ${focusSymbol===symbol?"border-info/30 bg-info/[.06]":"border-hairline bg-background/30 hover:border-white/[.14]"}`}><AssetIdentity symbol={symbol} size={22} compact/></button>)}</div><div className="flex-1 space-y-5 overflow-y-auto pr-1">{messages.map((m,i)=><div key={i} className={m.role==="user"?"flex justify-end":"flex gap-3"}>{m.role==="assistant"&&<span className="veto-ai-mark mt-1 grid size-9 shrink-0 place-items-center rounded-xl text-info"><Sparkles className="size-4"/></span>}<div className={m.role==="user"?"veto-ai-user-message max-w-[82%] rounded-2xl px-4 py-3 text-sm":"veto-ai-answer max-w-[90%] rounded-2xl px-4 py-3 text-sm"}><div className="whitespace-pre-line leading-6">{m.text}</div>{m.confidence&&<div className="mt-3"><Tag tone={tone(m.confidence)}>{answerConfidenceLabel(m.confidence,ru)}</Tag></div>}{m.sources&&<div className="mt-2 flex flex-wrap gap-1.5">{m.sources.filter(Boolean).map(s=><Tag key={s} tone="neutral">{s}</Tag>)}</div>}</div></div>)}</div><form onSubmit={e=>{e.preventDefault();ask(input)}} className="veto-ai-composer relative border-t border-hairline pt-3"><Search className="absolute left-3 top-[1.38rem] size-4 text-muted-foreground"/><input value={input} onChange={e=>setInput(e.target.value)} placeholder={ru?"Спроси VETO, что данные уже доказывают…":"Ask VETO what the data already proves…"} className="h-12 w-full rounded-xl pl-10 pr-32 text-sm outline-none"/><button className="absolute right-1.5 top-[1.05rem] rounded-lg border border-info/20 bg-info/[.08] px-4 py-2 text-xs font-semibold text-info transition hover:bg-info/[.13]">{ru?"Спросить":"Interrogate"}</button></form></Panel>
   <div className="space-y-4"><Panel title={ru?"Evidence prompts":"Evidence prompts"} subtitle={ru?"Высокосигнальные вопросы":"High-signal questions"} bodyClassName="p-0"><ul className="veto-ai-prompts divide-y divide-hairline">{prompts.map((q,i)=><li key={q}><button onClick={()=>ask(q)} className="w-full px-4 py-4 text-left transition"><div className="flex gap-3"><span className="num text-[10px] text-info/70">0{i+1}</span><span className="text-sm leading-5 text-muted-foreground">{q}</span></div></button></li>)}</ul></Panel><Panel title="Decision Memory" action={<Brain className="size-4 text-info"/>}><div className="space-y-3 text-xs leading-5 text-muted-foreground"><p>{ru?"Память становится надёжнее по мере накопления подтверждённых исходов: меньше 10 — ранняя стадия, 10–29 — формируется, от 30 — зрелый контекст.":"Decision Memory becomes more reliable as verified outcomes accumulate: fewer than 10 is early, 10–29 is forming, and 30+ is established context."}</p><div className="rounded-xl border border-info/10 bg-info/[.025] p-3">{ru?"Прибыльная ошибка не становится хорошим решением. Убыточное дисциплинированное решение не становится плохим автоматически.":"A profitable mistake does not become a good decision. A losing disciplined decision does not automatically become a bad one."}</div></div></Panel></div></div>
 </div>;
}
