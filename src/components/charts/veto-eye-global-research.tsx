import {CouncilWorkspaceLink} from "@/components/ai/veto-synapse";
import {useMemo,useState} from "react";
import {Activity,ArrowRight,ArrowUpRight,BookOpenCheck,ClipboardCopy,ExternalLink,Globe2,
  GitBranch,Link2,LockKeyhole,SearchCheck,ShieldCheck} from "lucide-react";
import type {EyeLiveContext} from "@/domain/eye-lite-context";
import type {EyeMarketLoadState,EyeMarketReport} from "@/domain/eye-lite-market";
import {buildEyeGlobalDesk,type EyeGlobalLens,type EyeGlobalLensId,
  type EyeResearchStepState} from "@/domain/eye-global-research";
import {buildEyeEvidencePassport,formatEyeEvidencePassport} from "@/domain/eye-evidence-passport";
import "./veto-eye-global-research.css";
import {VetoEyeResearchRun} from "./veto-eye-research-run";

const dateUTC=(at:number,ru:boolean)=>new Date(at).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"
})+" UTC";
const stepStatus=(s:EyeResearchStepState,ru:boolean)=>
  s==="SOURCE_OBSERVED"?(ru?"Источник есть":"Source observed"):
  s==="OPEN_RESEARCH"?(ru?"Проверить":"Research needed"):
  s==="WAIT"?"WAIT":(ru?"Не измерено":"Not measured");
const lensStatus=(lane:EyeGlobalLens,ru:boolean)=>
  lane.evidenceState==="CURRENT"?(ru?"Актуальные источники":"Source-backed"):
  lane.evidenceState==="STALE"?(ru?"Требуется обновление":"Refresh needed"):
  ru?"Нет публикаций с источниками":"No source-linked headlines";
const routeLabel=(id:EyeGlobalLensId,ru:boolean)=>{
  if(id==="MACRO"||id==="RATES")return ru?"Официальные макроданные":"Official macro research";
  if(id==="GEOPOLITICS")return ru?"Открыть карту мира":"Explore world map";
  if(id==="DIGITAL_ASSETS")return ru?"Открыть VETO Charts":"Open VETO Charts";
  return ru?"Исследовать VETO Markets":"Explore VETO Markets";
};
const clockLabel=(basis:EyeGlobalLens["publishedEvidence"][number]["clock"],ru:boolean)=>
  basis==="PUBLISHER_PUBLISHED"?(ru?"Время издателя":"Publisher time"):
  basis==="INDEX_FIRST_SEEN"?(ru?"Впервые индексировано":"First indexed"):
  ru?"Время источника не уточнено":"Source clock unspecified";

export function VetoEyeGlobalResearch({
  ru,context,contextState,market,marketState,selectedMarket,onInspect
}:{
  ru:boolean;context:EyeLiveContext;
  contextState:"loading"|"ready"|"stale"|"error";
  market:EyeMarketReport;marketState:EyeMarketLoadState;selectedMarket:string;
  onInspect:(id:string)=>void;
}){
  const [active,setActive]=useState<EyeGlobalLensId>("MACRO");
  const [copyState,setCopyState]=useState<"idle"|"copied"|"unavailable">("idle");
  const desk=useMemo(()=>buildEyeGlobalDesk(
    context,contextState,market,marketState,Date.now(),selectedMarket
  ),[context,contextState,market,marketState,selectedMarket]);
  const selected=desk.lanes.find(lane=>lane.id===active)??desk.lanes[0];
  const passport=buildEyeEvidencePassport(desk,active);
  const copyPassport=async()=>{
    if(!passport){setCopyState("unavailable");return;}
    try{
      if(typeof navigator==="undefined"||!navigator.clipboard?.writeText)
        throw new Error("CLIPBOARD_UNAVAILABLE");
      await navigator.clipboard.writeText(formatEyeEvidencePassport(passport));
      setCopyState("copied");
    }catch{setCopyState("unavailable");}
  };
  if(!selected)return null;
  return <section className="vel-global-root" id="eye-intelligence-network"
    aria-label={ru?"Глобальная исследовательская сеть VETO EYE":"VETO EYE global research network"}>
    <header className="vel-global-header">
      <div className="vel-global-heading">
        <span className="vel-global-kicker"><Globe2 size={15} aria-hidden="true"/>
          VETO EYE / GLOBAL INTELLIGENCE NETWORK</span>
        <h2>{ru?"Один мир. Множество рынков.":"One world. Multiple markets."}</h2>
        <p>{ru?
          "Экономика, акции, ставки, валюты, сырьё и мировые события — сначала проверяем первоисточники, затем исследуем связи. Цифровые активы — одна из областей, не вся система.":
          "Economics, equities, rates, FX, commodities and world events — verify sources first, then investigate market links. Digital assets are one research lens, not the entire system."}</p>
      </div>
      <div className="vel-global-source-status">
        <span data-state={desk.sourceIsFresh?"current":"unverified"}>
          <ShieldCheck size={13} aria-hidden="true"/>
          {desk.sourceIsFresh?(ru?"Новости: актуальный снимок":"News: current snapshot"):
            ru?"Новости: нет актуального снимка":"News: no current snapshot"}
        </span>
        <small>{ru?"Ссылки на события ≠ котировки или причинность":
          "Linked headlines ≠ market quotes or causal proof"}</small>
        <CouncilWorkspaceLink origin="eye" context={selected.id} ru={ru}/>
      </div>
    </header>
    <div className="vel-global-lanes" role="group"
      aria-label={ru?"Выбор исследовательского рынка":"Select a research market"}>
      {desk.lanes.map((lane,i)=><button key={lane.id}
        type="button" className="vel-global-lane"
        data-active={lane.id===selected.id} data-evidence={lane.evidenceState}
        aria-pressed={lane.id===selected.id} onClick={()=>{setActive(lane.id);setCopyState("idle");}}>
        <span className="vel-global-lane-top">
          <small>{String(i+1).padStart(2,"0")}</small>
          <span className="vel-global-lane-dot" aria-hidden="true"/>
        </span>
        <strong>{ru?lane.titleRu:lane.titleEn}</strong>
        <span className="vel-global-lane-sub">
          {lane.evidenceCount>0?
            (ru?String(lane.evidenceCount)+" публикаций":String(lane.evidenceCount)+" linked headlines"):
            ru?"Нет публикаций":"No verified headlines"}
        </span>
      </button>)}
    </div>
    <div className="vel-global-research-grid">
      <article className="vel-global-evidence-panel">
        <div className="vel-global-panel-heading">
          <span className="vel-global-panel-kicker">
            <SearchCheck size={14} aria-hidden="true"/>
            {ru?"ОБЛАСТЬ ИССЛЕДОВАНИЯ":"RESEARCH LENS"}
          </span>
          <span className="vel-global-panel-status" data-state={selected.evidenceState}>
            {lensStatus(selected,ru)}
          </span>
        </div>
        <h3>{ru?selected.titleRu:selected.titleEn}</h3>
        <p className="vel-global-description">
          {ru?selected.descriptionRu:selected.descriptionEn}
        </p>
        <div className="vel-global-proof-strip">
          <div><small>{ru?"Источники":"Sources"}</small>
            <strong>{selected.evidenceCount>0&&desk.sourceIsFresh?
              ru?"Ссылки на публикации":"Source-linked headlines":
              ru?"Нет свежего подтверждения":"No current proof"}</strong></div>
          <div><small>{ru?"Котировки":"Market quotations"}</small>
            <strong>{selected.quoteState==="OBSERVED_PERPETUALS"?
              String(selected.quoteSymbol)+" · Hyperliquid perp":
              ru?"Не измерены в EYE":"Not measured in EYE"}</strong></div>
        </div>
        <h4 className="vel-global-small-heading">
          <Link2 size={14} aria-hidden="true"/>
          {ru?"Публикации с источниками":"Source-linked publications"}
        </h4>
        <div className="vel-global-stories">
          {selected.publishedEvidence.length===0?
            <p className="vel-global-no-source">
              {ru?"Нет актуальной публикации с проверяемой ссылкой. Чужие цены, новости и синтетические результаты не подставляются.":
                "No recent verified source link for this lens. Unrelated quotes, headlines and synthetic outcomes are never substituted."}
            </p>:
            selected.publishedEvidence.map(item=><div className="vel-global-story" key={item.url}>
              <span>{item.source} · {dateUTC(item.observedAt,ru)}</span>
              <strong>{item.title}</strong>
              <div className="vel-global-story-actions">
                <small>{clockLabel(item.clock,ru)} · {item.matchBasis==="HEADLINE_KEYWORD"?
    (ru?"Связь по ключевым словам":"Keyword-based association"):
    (ru?"Тематическая классификация":"Topic classification")}</small>
                <button type="button" onClick={()=>onInspect(item.id)}>
                  {ru?"В EYE":"Inspect"} <ArrowRight size={12} aria-hidden="true"/>
                </button>
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  {ru?"Источник":"Source"} <ExternalLink size={12} aria-hidden="true"/>
                </a>
              </div>
            </div>)}
        </div>
        <div className="vel-global-passport">
          <div>
            <strong>{ru?"Паспорт доказательств":"Evidence Passport"}</strong>
            <small>{ru?"Время, ссылки, статус данных и ограничения — без торговых приказов.":
              "Source clocks, URLs, coverage and limitations — no trade instructions."}</small>
          </div>
          <button type="button" onClick={()=>void copyPassport()}
            aria-label={ru?"Скопировать паспорт доказательств VETO EYE":"Copy VETO EYE evidence passport"}>
            <ClipboardCopy size={13} aria-hidden="true"/>
            {ru?"Копировать JSON":"Copy JSON"}
          </button>
          <span className="vel-global-copy-status" role="status" aria-live="polite">
            {copyState==="copied"?(ru?"Скопировано":"Copied"):
             copyState==="unavailable"?(ru?"Не удалось скопировать":"Clipboard unavailable"):""}
          </span>
        </div>
        <div className="vel-global-open-workspace">
          <a href={selected.researchRoute} className="vel-global-route">
            {routeLabel(selected.id,ru)} <ArrowUpRight size={14} aria-hidden="true"/>
          </a>
          <small>{ru?"Исследование, не приказ на сделку":
            "Research navigation, not a trade instruction"}</small>
        </div>
      </article>
      <article className="vel-global-workflow">
        <div className="vel-global-panel-heading">
          <span className="vel-global-panel-kicker">
            <GitBranch size={14} aria-hidden="true"/> VETO / RESEARCH WORKSTREAMS
          </span>
          <span className="vel-global-noauto"><LockKeyhole size={12} aria-hidden="true"/>
            {ru?"ТОЛЬКО ИССЛЕДОВАНИЕ":"RESEARCH ONLY"}
          </span>
        </div>
        <h3>{ru?"Мультиагентная архитектура исследования":"Multi-agent research architecture"}</h3>
        <p className="vel-global-description">
          {ru?
            "Прозрачная маршрутизация по исследовательским ролям. Этот экран не запускает LLM-агентов автономно и не отправляет ордера.":
            "Transparent routing across research roles. This screen does not autonomously run LLM agents or submit exchange orders."}
        </p>
        <ol className="vel-global-steps">
          {selected.steps.map((step,i)=><li key={step.id} data-step-state={step.state}>
            <span className="vel-global-step-number">{String(i+1).padStart(2,"0")}</span>
            <div>
              <div className="vel-global-step-top">
                <strong>{ru?step.labelRu:step.labelEn}</strong>
                <span>{stepStatus(step.state,ru)}</span>
              </div>
              <p>{ru?step.detailRu:step.detailEn}</p>
            </div>
          </li>)}
        </ol>
        <div className="vel-global-research-questions">
          <h4><BookOpenCheck size={14} aria-hidden="true"/>
            {ru?"Вопросы для проверки":"Questions to challenge"}</h4>
          <ul>{(ru?selected.questionsRu:selected.questionsEn).map(q=><li key={q}>{q}</li>)}</ul>
        </div>
      </article>
    </div>
    <VetoEyeResearchRun ru={ru}/>
    <footer className="vel-global-footer">
      <div><Activity size={15} aria-hidden="true"/>
        <span>{ru?
          "VETO EYE собирает проверяемый контекст. Анализ инструментов, права на данные и торговое исполнение остаются отдельными процессами.":
          "VETO EYE organizes inspectable context. Instrument analytics, data entitlements and trade execution remain separately governed."}</span>
      </div>
      <nav aria-label={ru?"Исследовательские продукты VETO":"VETO research products"}>
        <a href="/markets">{ru?"VETO Markets":"VETO Markets"} <ArrowUpRight size={12} aria-hidden="true"/></a>
        <a href="/veto-charts">VETO Charts <ArrowUpRight size={12} aria-hidden="true"/></a>
        <a href="/helix-private">HELIX Private <ArrowUpRight size={12} aria-hidden="true"/></a>
      </nav>
    </footer>
  </section>;
}
