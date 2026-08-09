import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Brain, Radar, ShieldCheck, Sparkles, Target } from "lucide-react";
import { DemoBadge, Panel, Tag } from "@/components/shared/primitives";
import { aiProvider } from "@/lib/providers";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/ai")({
  head: () => ({ meta: [
    { title: "VETO AI — Decision Intelligence" },
    { name: "description", content: "Ask VETO about portfolio risk, behavior and market context in plain language." },
    { property: "og:title", content: "VETO AI — Decision Intelligence" },
  ]}),
  component: AiPage,
});

type Msg={role:"user"|"assistant";text:string;sources?:string[]};

function AiPage(){
  const { locale }=useI18n();
  const [input,setInput]=useState("");
  const initial=locale==="ru"?"Я могу разобрать ваш портфель, текущий риск, историю исполнения и поведенческий baseline. Спросите, почему VETO повышает или снижает score — я покажу логику.":"I can interrogate your portfolio, current risk, execution history and behavioral baseline. Ask for the evidence behind any VETO score.";
  const [messages,setMessages]=useState<Msg[]>([{role:"assistant",text:initial,sources:["Decision context"]}]);
  const prompts=useMemo(()=>locale==="ru"?[
    ["Почему VETO сейчас снижает мой Decision Score?","Why is my risk score increasing?"],
    ["Где в портфеле самая опасная концентрация?","Analyze my portfolio risk"],
    ["Есть ли у меня признаки overtrading сегодня?","Am I overtrading today?"],
    ["Разбери мои последние убыточные сделки.","Analyze my last 20 trades"],
    ["Что изменилось в деривативах BTC?","What changed in BTC derivatives?"],
  ]:aiProvider.suggestions().slice(0,5).map(q=>[q,q]),[locale]);
  function ask(q:string){const question=q.trim();if(!question)return;const res=aiProvider.ask(question);setMessages(m=>[...m,{role:"user",text:question},{role:"assistant",text:res.answer,sources:res.sources}]);setInput("");}
  return <div className="space-y-3">
    <section className="grid gap-3 md:grid-cols-4"><Panel bodyClassName="p-4"><div className="flex items-center justify-between"><div><div className="label-xs">{locale==="ru"?"Контекст":"Context"}</div><div className="mt-2 text-lg font-semibold">{locale==="ru"?"Портфель + рынок":"Portfolio + market"}</div></div><Radar className="size-5 text-primary"/></div></Panel><Panel bodyClassName="p-4"><div className="flex items-center justify-between"><div><div className="label-xs">{locale==="ru"?"Риск":"Risk"}</div><div className="mt-2 text-lg font-semibold">{locale==="ru"?"До исполнения":"Pre-execution"}</div></div><ShieldCheck className="size-5 text-pos"/></div></Panel><Panel bodyClassName="p-4"><div className="flex items-center justify-between"><div><div className="label-xs">{locale==="ru"?"Поведение":"Behavior"}</div><div className="mt-2 text-lg font-semibold">{locale==="ru"?"Персональный baseline":"Personal baseline"}</div></div><Brain className="size-5 text-info"/></div></Panel><Panel bodyClassName="p-4"><div className="flex items-center justify-between"><div><div className="label-xs">{locale==="ru"?"Результат":"Outcome"}</div><div className="mt-2 text-lg font-semibold">Decision ≠ P&L</div></div><Target className="size-5 text-warn"/></div></Panel></section>
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Panel title="VETO AI" subtitle={locale==="ru"?"Объясняет решение, а не просто рынок":"Explain the decision, not just the market"} action={<DemoBadge label={locale==="ru"?"Детерминированный demo-layer":"Deterministic response layer"}/>} bodyClassName="flex flex-col gap-4 p-4" className="min-h-[68vh]">
        <div className="flex-1 space-y-4 overflow-y-auto">{messages.map((m,i)=><div key={i} className={m.role==="user"?"flex justify-end":"flex gap-3"}>{m.role==="assistant"&&<span className="mt-1 grid size-8 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/[.07] text-primary"><Sparkles className="size-3.5"/></span>}<div className={m.role==="user"?"max-w-[80%] rounded-2xl bg-surface-3 px-4 py-3 text-sm":"max-w-[85%] rounded-2xl border border-hairline bg-surface-2 px-4 py-3 text-sm"}><p className="leading-relaxed">{m.text}</p>{m.sources&&<div className="mt-2 flex flex-wrap gap-1.5">{m.sources.map(s=><Tag key={s} tone="neutral">{s}</Tag>)}</div>}</div></div>)}</div>
        <form onSubmit={e=>{e.preventDefault();ask(input)}} className="flex gap-2 border-t border-hairline pt-3"><input value={input} onChange={e=>setInput(e.target.value)} placeholder={locale==="ru"?"Почему VETO отклонил бы эту сделку?":"Why would VETO reject this trade?"} className="flex-1 rounded-xl border border-hairline bg-[#09090b] px-3 py-2.5 text-sm outline-none focus:border-primary/40"/><button type="submit" className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">{locale==="ru"?"Спросить VETO":"Ask VETO"}</button></form>
      </Panel>
      <Panel title={locale==="ru"?"Что спросить":"Interrogation prompts"} subtitle={locale==="ru"?"Быстрые вопросы по вашему контексту":"Fast questions grounded in your context"} bodyClassName="p-0"><ul className="divide-y divide-hairline">{prompts.map(([label,query])=><li key={query}><button onClick={()=>ask(query)} className="w-full px-4 py-3.5 text-left text-sm leading-5 text-muted-foreground transition hover:bg-surface-2 hover:text-foreground">{label}</button></li>)}</ul></Panel>
    </div>
  </div>;
}
