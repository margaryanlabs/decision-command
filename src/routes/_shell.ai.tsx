import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Brain, Database, Radar, ShieldCheck, Sparkles, Target } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import { useVenueComparison } from "@/data/venues/use-venue-comparison";
import { answerGroundedQuestion, groundedSuggestions } from "@/domain/grounded-ai";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/ai")({
  head: () => ({ meta: [
    { title: "VETO Intelligence — Evidence Grounded" },
    { name: "description", content: "Evidence-grounded explanations over consolidated portfolio, ledger and venue routing state." },
    { property: "og:title", content: "VETO Intelligence — Evidence Grounded" },
  ]}),
  component: AiPage,
});

type Msg={role:"user"|"assistant";text:string;sources?:string[];confidence?:"HIGH"|"MEDIUM"|"LIMITED"};

function AiPage(){
  const { locale }=useI18n();
  const ru=locale==="ru";
  const ledger=useConsolidatedLedger();
  const venue=useVenueComparison("BTC");
  const [input,setInput]=useState("");
  const [messages,setMessages]=useState<Msg[]>([{
    role:"assistant",
    text:ru
      ?"Я отвечаю только из подтверждённого состояния VETO: подключённые read-only аккаунты, consolidated risk, execution ledger и live venue routing. Если данных не хватает — я прямо скажу, что вывод нельзя доказать."
      :"I answer only from confirmed VETO state: connected read-only accounts, consolidated risk, execution ledger and live venue routing. If evidence is insufficient, I will say the conclusion cannot be proven.",
    sources:["Observed state only"],confidence:"HIGH"
  }]);
  const prompts=useMemo(()=>groundedSuggestions(locale),[locale]);
  const context=useMemo(()=>({accounts:ledger.accounts,ledgerSummary:ledger.summary,events:ledger.events,routing:venue.routing,locale}),[ledger.accounts,ledger.summary,ledger.events,venue.routing,locale]);
  function ask(q:string){const question=q.trim();if(!question)return;const res=answerGroundedQuestion(question,context);setMessages(m=>[...m,{role:"user",text:question},{role:"assistant",text:res.answer,sources:res.sources,confidence:res.confidence}]);setInput("");}
  const coverage=`${ledger.liveVenues}/${Math.max(ledger.configuredVenues,ledger.liveVenues)}`;
  const confidenceTone=(c?:Msg["confidence"])=>c==="HIGH"?"pos":c==="MEDIUM"?"warn":"neutral";
  return <div className="space-y-3">
    <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#0a0a0c] p-5"><div className="absolute right-[-6rem] top-[-8rem] size-72 rounded-full border border-primary/10"/><div className="relative flex flex-wrap items-end justify-between gap-4"><div><div className="veto-kicker">VETO / EVIDENCE-GROUNDED INTELLIGENCE</div><h1 className="mt-2 text-2xl font-semibold">{ru?"Никаких выдуманных цифр. Только доказуемый контекст.":"No invented numbers. Only provable context."}</h1><p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">{ru?"VETO объясняет observed portfolio, risk, ledger и routing. Behavioral выводы появляются только когда для них есть достаточная история.":"VETO explains observed portfolio, risk, ledger and routing. Behavioral conclusions appear only when sufficient history exists."}</p></div><div className="flex gap-2"><Tag tone={ledger.accounts.length?"pos":"warn"}>{ledger.accounts.length?"OBSERVED":"NO ACCOUNT DATA"}</Tag><Tag tone={venue.routing.degraded?"warn":"pos"}>{venue.routing.degraded?"ROUTING DEGRADED":"ROUTING HEALTHY"}</Tag></div></div></section>
    <section className="grid gap-3 md:grid-cols-4"><Panel bodyClassName="p-4"><div className="flex items-center justify-between"><Stat label={ru?"Live venues":"Live venues"} value={coverage}/><Radar className="size-5 text-primary"/></div></Panel><Panel bodyClassName="p-4"><div className="flex items-center justify-between"><Stat label={ru?"Risk level":"Risk level"} value={ledger.risk.riskLevel} tone={ledger.risk.riskLevel==="CRITICAL"?"text-neg":ledger.risk.riskLevel==="HIGH"?"text-warn":"text-pos"}/><ShieldCheck className="size-5 text-pos"/></div></Panel><Panel bodyClassName="p-4"><div className="flex items-center justify-between"><Stat label={ru?"Ledger events":"Ledger events"} value={ledger.summary.eventCount}/><Database className="size-5 text-info"/></div></Panel><Panel bodyClassName="p-4"><div className="flex items-center justify-between"><Stat label={ru?"BTC primary":"BTC primary"} value={venue.routing.primary??"—"}/><Target className="size-5 text-warn"/></div></Panel></section>
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_330px]">
      <Panel title="VETO Intelligence" subtitle={ru?"Ответ всегда сопровождается источниками и уровнем confidence":"Every answer carries sources and a confidence level"} action={<Tag tone="info">EVIDENCE ONLY</Tag>} bodyClassName="flex flex-col gap-4 p-4" className="min-h-[68vh]">
        <div className="flex-1 space-y-4 overflow-y-auto">{messages.map((m,i)=><div key={i} className={m.role==="user"?"flex justify-end":"flex gap-3"}>{m.role==="assistant"&&<span className="mt-1 grid size-8 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/[.07] text-primary"><Sparkles className="size-3.5"/></span>}<div className={m.role==="user"?"max-w-[80%] rounded-2xl bg-surface-3 px-4 py-3 text-sm":"max-w-[88%] rounded-2xl border border-hairline bg-surface-2 px-4 py-3 text-sm"}><div className="whitespace-pre-line leading-relaxed">{m.text}</div>{m.role==="assistant"&&m.confidence?<div className="mt-3"><Tag tone={confidenceTone(m.confidence)}>CONFIDENCE {m.confidence}</Tag></div>:null}{m.sources&&<div className="mt-2 flex flex-wrap gap-1.5">{m.sources.filter(Boolean).map(s=><Tag key={s} tone="neutral">{s}</Tag>)}</div>}</div></div>)}</div>
        <form onSubmit={e=>{e.preventDefault();ask(input)}} className="flex gap-2 border-t border-hairline pt-3"><input value={input} onChange={e=>setInput(e.target.value)} placeholder={ru?"Где сейчас главный риск и чем это доказано?":"Where is the main risk and what evidence supports it?"} className="flex-1 rounded-xl border border-hairline bg-[#09090b] px-3 py-2.5 text-sm outline-none focus:border-primary/40"/><button type="submit" className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">{ru?"Спросить VETO":"Ask VETO"}</button></form>
      </Panel>
      <div className="space-y-3"><Panel title={ru?"Что спросить":"Evidence prompts"} subtitle={ru?"Вопросы, которые VETO может проверить сейчас":"Questions VETO can verify now"} bodyClassName="p-0"><ul className="divide-y divide-hairline">{prompts.map(query=><li key={query}><button onClick={()=>ask(query)} className="w-full px-4 py-3.5 text-left text-sm leading-5 text-muted-foreground transition hover:bg-surface-2 hover:text-foreground">{query}</button></li>)}</ul></Panel><Panel title={ru?"Граница доверия":"Trust boundary"} action={<Brain className="size-4 text-info"/>}><p className="text-xs leading-5 text-muted-foreground">{ru?"Если нет достаточной истории, VETO не заявляет Sharpe, expectancy, overtrading, эмоциональный режим или причинность. Это не ошибка — это сознательная граница evidence.":"Without sufficient history, VETO does not claim Sharpe, expectancy, overtrading, emotional state or causality. That is an intentional evidence boundary, not a failure."}</p></Panel></div>
    </div>
  </div>;
}
