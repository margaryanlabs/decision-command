import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { DemoBadge, Panel, Tag } from "@/components/shared/primitives";
import { aiProvider } from "@/lib/providers";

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
  const [input,setInput]=useState("");
  const [messages,setMessages]=useState<Msg[]>([{role:"assistant",text:"I can interrogate your portfolio, current risk, execution history and behavioral baseline. Ask for the evidence behind any VETO score.",sources:["Decision context"]}]);
  function ask(q:string){const question=q.trim();if(!question)return;const res=aiProvider.ask(question);setMessages(m=>[...m,{role:"user",text:question},{role:"assistant",text:res.answer,sources:res.sources}]);setInput("");}
  return <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
    <Panel title="VETO AI" subtitle="Explain the decision, not just the market" action={<DemoBadge label="Deterministic response layer"/>} bodyClassName="flex flex-col gap-4 p-4" className="min-h-[70vh]">
      <div className="flex-1 space-y-4 overflow-y-auto">{messages.map((m,i)=><div key={i} className={m.role==="user"?"flex justify-end":"flex gap-3"}>{m.role==="assistant"&&<span className="mt-1 grid size-8 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/[.07] text-primary"><Sparkles className="size-3.5"/></span>}<div className={m.role==="user"?"max-w-[80%] rounded-2xl bg-surface-3 px-4 py-3 text-sm":"max-w-[85%] rounded-2xl border border-hairline bg-surface-2 px-4 py-3 text-sm"}><p className="leading-relaxed">{m.text}</p>{m.sources&&<div className="mt-2 flex flex-wrap gap-1.5">{m.sources.map(s=><Tag key={s} tone="neutral">{s}</Tag>)}</div>}</div></div>)}</div>
      <form onSubmit={e=>{e.preventDefault();ask(input)}} className="flex gap-2 border-t border-hairline pt-3"><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Why would VETO reject this trade?" className="flex-1 rounded-xl border border-hairline bg-[#09090b] px-3 py-2.5 text-sm outline-none focus:border-primary/40"/><button type="submit" className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Ask VETO</button></form>
    </Panel>
    <Panel title="Interrogation prompts" bodyClassName="p-0"><ul className="divide-y divide-hairline">{aiProvider.suggestions().map(s=><li key={s}><button onClick={()=>ask(s)} className="w-full px-4 py-3 text-left text-sm text-muted-foreground transition hover:bg-surface-2 hover:text-foreground">{s}</button></li>)}</ul></Panel>
  </div>;
}
