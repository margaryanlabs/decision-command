import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, Check, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Category = "missing" | "feature" | "future";
type PublicIdea = {
  id: string; kind: Category; problem: string; suggestion: string;
  author_alias: string; status: string; published_at: string;
};
type State = "loading" | "ready" | "unavailable";
const LABELS: Record<Category,[string,string]> = {
  missing: ["Чего не хватает", "Unmet need"],
  feature: ["Что построить", "Build next"],
  future: ["А если бы", "Imagine if"],
};
const STAGES: Record<string,[string,string]> = {
  reviewing: ["На рассмотрении", "Reviewing"],
  investigating: ["Исследуем", "Investigating"],
  planned: ["Запланировано", "Planned"],
  shipped: ["Реализовано", "Shipped"],
};

export function GenesisPublicGallery({ru}:{ru:boolean}) {
  const [state,setState]=useState<State>("loading");
  const [ideas,setIdeas]=useState<PublicIdea[]>([]);
  const [kind,setKind]=useState<"all"|Category>("all");
  const [copied,setCopied]=useState<string|null>(null);
  useEffect(()=>{
    let active=true;
    async function load(){
      if(!supabase){if(active)setState("unavailable");return;}
      try {
        const {data,error}=await supabase.rpc("veto_genesis_public_gallery",{p_limit:48});
        if(!active)return;
        if(error||!Array.isArray(data)){setState("unavailable");return;}
        const entries=(data as PublicIdea[]).filter(item=>item?.id&&item.problem&&item.published_at);
        setIdeas(entries);
        setState("ready");
      } catch {if(active)setState("unavailable");}
    }
    void load();
    return()=>{active=false;};
  },[]);
  const filtered=useMemo(()=>ideas.filter(item=>kind==="all"||item.kind===kind),[ideas,kind]);
  async function share(item:PublicIdea){
    const url=window.location.origin+"/genesis#idea-"+item.id;
    const content=item.problem+" — "+item.author_alias+" · VETO GENESIS "+url;
    try{
      if(navigator.share)await navigator.share({title:"VETO GENESIS",text:content,url});
      else if(navigator.clipboard)await navigator.clipboard.writeText(content);
      else return;
      setCopied(item.id);
    }catch{/* Explicit user cancellation or unavailable share */ }
  }
  return <section id="genesis-gallery" className="vg-public-gallery">
    <div className="vg-gallery-header">
      <div>
        <span className="vg-label">05 / THE REAL IDEA ARCHIVE</span>
        <h2>{ru?"Идеи, которые могут изменить VETO.":"Ideas that could shape VETO."}</h2>
        <p>{ru?"Здесь публикуются только предложения с разрешения автора после проверки командой. Ни голосов, ни выдуманных результатов." : "Only author-approved and operator-reviewed ideas appear here. No fabricated votes or claims."}</p>
      </div>
      <div className="vg-gallery-stamp"><ShieldCheck size={18}/><span>{ru?"ПРОВЕРЕННАЯ ПУБЛИКАЦИЯ":"REVIEWED PUBLICATION"}</span></div>
    </div>
    {state==="loading"&&<div className="vg-gallery-empty" role="status"><RefreshCw size={23}/><h3>{ru?"Получаем опубликованные идеи...":"Loading published ideas..."}</h3></div>}
    {state==="unavailable"&&<div className="vg-gallery-empty" role="status"><ShieldCheck size={23}/><h3>{ru?"Архив временно недоступен":"Archive temporarily unavailable"}</h3><p>{ru?"Мы не будем показывать примеры как реальные заявки. Попробуй снова позже." : "We never substitute imaginary submissions for real ones. Please retry later."}</p></div>}
    {state==="ready"&&ideas.length===0&&<div className="vg-gallery-empty">
      <div className="vg-gallery-empty-icon"><Sparkles size={29}/></div>
      <span className="vg-label">GENESIS / THE FIRST IDEA</span>
      <h3>{ru?"Первой опубликованной идеи пока нет.":"The first public idea is still unwritten."}</h3>
      <p>{ru?"Твоя идея может начать эту коллекцию. Сначала предложи улучшение, а затем отдельно разреши публикацию. Решение о публикации остаётся за командой." : "Your idea could begin this collection. Submit a suggestion, opt in to public sharing, and let the VETO team review it."}</p>
      <a href="#genesis-build" className="vg-button vg-button-primary">{ru?"Предложить идею":"Propose an idea"}<ArrowRight size={16}/></a>
    </div>}
    {state==="ready"&&ideas.length>0&&<>
      <div className="vg-gallery-filters" role="group" aria-label={ru?"Фильтр идей":"Ideas filter"}>
        {(["all","missing","feature","future"] as const).map(k=><button key={k} type="button" aria-pressed={kind===k} className={kind===k?"active":""} onClick={()=>setKind(k)}>
          {k==="all"?(ru?"Все идеи":"All ideas"):LABELS[k][ru?0:1]}
        </button>)}
        <span>{ideas.length} {ru?"реальных публикаций":"real published ideas"}</span>
      </div>
      <div className="vg-gallery-grid">{filtered.map((item,i)=><article className="vg-gallery-card" key={item.id} id={"idea-"+item.id}>
        <div className="vg-gallery-card-top"><span>{String(i+1).padStart(2,"0")} / {LABELS[item.kind]?.[ru?0:1]}</span><span className="vg-gallery-stage"><Check size={13}/>{STAGES[item.status]?.[ru?0:1]||item.status}</span></div>
        <div className="vg-gallery-card-icon"><BookOpen size={25}/></div>
        <h3>{item.problem}</h3><p>{item.suggestion}</p>
        <div className="vg-gallery-card-foot"><span>{item.author_alias}</span><button type="button" onClick={()=>share(item)} aria-label={ru?"Поделиться опубликованной идеей":"Share published idea"}>{copied===item.id?(ru?"Готово":"Shared"):(ru?"Поделиться":"Share")}<ArrowUpRight size={15}/></button></div>
      </article>)}</div>
      {!filtered.length&&<p className="vg-gallery-filter-empty">{ru?"В этой категории пока нет опубликованных предложений.":"Nothing published in this category yet."}</p>}
    </>}
  </section>;
}
