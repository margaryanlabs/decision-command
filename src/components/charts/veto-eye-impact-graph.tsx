import {useMemo,useState} from "react";
import {matchesAtlasConnection,type AtlasConnectionFocus} from "@/domain/veto-atlas-connection-focus";
import {useEyeEvidenceClock} from "./use-eye-evidence-clock";
import {Activity,ArrowRight,ArrowUpRight,BookOpen,CalendarClock,Clock3,GitBranch,Layers3,Link2,ShieldCheck} from "lucide-react";
import type {EyePulse} from "@/domain/eye-market-pulse";
import type {EyeEventStudy} from "@/domain/eye-event-reaction";
import type {EyeCrossMarketRelationship} from "@/domain/eye-cross-market-relationship";
import {buildEyeImpactGraph,type EyeImpactEdge,type EyeImpactPath} from "@/domain/eye-impact-graph";
import {buildEyeScenarioResearch} from "@/domain/eye-scenario-intelligence";
import {buildEyeRiskTransmission} from "@/domain/eye-risk-transmission";
import {buildEyeOpportunityRadar} from "@/domain/eye-opportunity-radar";
import {reviewEyeCausalIdentification} from "@/domain/eye-causal-evidence-gate";
import {eyeTopicLabel,EYE_SOURCE_REGISTRY,type EyeHeadline} from "@/domain/eye-lite-context";
import "./veto-eye-impact-graph.css";

type GraphFilter="ALL"|"DIRECT"|"MEASURED";
const stamp=(v:number,ru:boolean)=>new Date(v).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"
})+" UTC";
const signed=(n:number)=>(n>=0?"+":"")+n.toFixed(2)+"%";
const basis=(value:EyeImpactPath["sourceTimeBasis"],ru:boolean)=>
  value==="PUBLISHER_PUBLISHED"?(ru?"Время издателя":"Publisher timestamp"):
  value==="INDEX_FIRST_SEEN"?(ru?"Первое обнаружение":"First indexed"):
  ru?"Тип времени неизвестен":"Time basis unspecified";
function evidenceKind(edge:EyeImpactEdge,ru:boolean){
  switch(edge.status){
    case "SOURCE_TEXT":return ru?"Текст источника":"Source text";
    case "CLASSIFICATION":return ru?"Классификация":"Classified";
    case "MEASUREMENT":return ru?"Измерено":"Measured";
    default:return ru?"Гипотеза":"Hypothesis";
  }
}
function titleFor(kind:EyeImpactEdge["kind"],ru:boolean){
  switch(kind){
    case "HEURISTIC_CLASSIFICATION":return ru?"Событие → категория":"Event → category";
    case "LITERAL_SOURCE_MENTION":return ru?"Прямое упоминание":"Explicit mention";
    case "POTENTIAL_TRANSMISSION":return ru?"Возможный механизм":"Possible mechanism";
    case "HYPOTHETICAL_EXPOSURE":return ru?"Возможная экспозиция":"Potential exposure";
    case "EVENT_WINDOW_OBSERVATION":return ru?"Реакция возле отметки":"Return around source time";
    case "MEASURED_RETURN_CORRELATION":return ru?"Корреляция доходностей":"Observed return correlation";
  }
}
export function VetoEyeImpactGraph({
  ru,pulse,marketSymbols,studies,relations,headlines,onInvestigate,onExploreHistory,onExploreMacro,initialFocus=null,initialOpen=false
}:{
  ru:boolean;pulse:EyePulse;marketSymbols:readonly string[];
  studies:readonly EyeEventStudy[];relations:readonly EyeCrossMarketRelationship[];
  headlines:readonly EyeHeadline[];
  onInvestigate:(eventId:string)=>void;
  initialFocus?:AtlasConnectionFocus|null;
  initialOpen?:boolean;
  onExploreHistory:()=>void;
  onExploreMacro:()=>void;
}){
  const [open,setOpen]=useState(initialOpen||initialFocus!==null);
  const [focus,setFocus]=useState<AtlasConnectionFocus|null>(initialFocus);
  const evidenceNow=useEyeEvidenceClock();
  const [filter,setFilter]=useState<GraphFilter>("ALL");
  const [selectedEvent,setSelectedEvent]=useState<string|null>(null);
  const graph=useMemo(()=>buildEyeImpactGraph(pulse,marketSymbols,studies,relations,evidenceNow,headlines,focus),
    [pulse,marketSymbols,studies,relations,evidenceNow,headlines,focus]);
  const opportunities=buildEyeOpportunityRadar(graph,Date.now());
  const shown=graph.paths.filter(path=>
    filter==="ALL"||(filter==="DIRECT"&&path.explicitSelectedMention)||
    (filter==="MEASURED"&&(path.window15mPct!==null||path.window60mPct!==null)));
  const timeline=[...shown].sort((a,b)=>a.sourceAt-b.sourceAt);
  const active=focus?shown.find(path=>{const node=graph.nodes.find(n=>n.id===path.eventNodeId);return !!node&&matchesAtlasConnection(focus,{id:node.sourceId,url:node.sourceUrl,observedAt:node.sourceAt,clock:node.sourceTimeBasis});})??null:shown.find(path=>path.eventId===selectedEvent)??shown[0]??null;
  const selectedNode=active?graph.nodes.find(node=>node.id===active.eventNodeId):null;
  const causalReview=active?reviewEyeCausalIdentification(graph,active):null;
  const scenario=active?buildEyeScenarioResearch(graph,active,Date.now()):null;
  const transmission=active?buildEyeRiskTransmission(graph,active,Date.now()):null;
  const activeEdges=active?graph.edges.filter(edge=>
    edge.from===active.eventNodeId||
    edge.from===active.topicId&&edge.to===active.channelId||
    edge.from===active.channelId&&edge.to===active.selectedAssetId):[];
  const measuredPeer=graph.edges.filter(edge=>edge.kind==="MEASURED_RETURN_CORRELATION");
  return <section id="veto-eye-impact-research" className="vel-impact-root" aria-label={ru?"Граф глобальных событий и рыночных гипотез":"Global event and market evidence graph"}>
    <header className="vel-impact-header">
      <div className="vel-impact-headline">
        <span className="vel-impact-kicker"><GitBranch size={15} aria-hidden="true"/> VETO / IMPACT GRAPH</span>
        <h3>{ru?"Как события связаны с рынками?":"How are events linked to markets?"}</h3>
        <p>{ru?"От реальной публикации — к теме, экономическому механизму и проверке выбранного актива. Цвет и подпись показывают, что является наблюдением, а что — гипотезой.":"From a real source to event category, possible economic mechanism and the selected asset. Evidence labels distinguish source text, observations, classifications, and hypotheses."}</p>
      </div>
      <button type="button" className="vel-impact-toggle" aria-expanded={open}
        onClick={()=>setOpen(v=>!v)}>
        {open?(ru?"Свернуть карту":"Collapse graph"):(ru?"Исследовать связи":"Explore impact graph")}
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button>
    </header>
    <div className="vel-impact-summary" aria-label={ru?"Покрытие источников":"Evidence coverage"}>
      <div><strong>{graph.paths.length}</strong><span>{ru?"Публикаций":"Publications"}</span></div>
      <div><strong>{graph.directMentions}</strong><span>{ru?"Прямых упоминаний":"Direct mentions"}</span></div>
      <div><strong>{graph.measuredEventWindows}</strong><span>{ru?"Публикаций с реакцией":"Publications with measured response"}</span></div>
      <div><strong>{graph.measuredPeerLinks}</strong><span>{ru?"Измеренных связей":"Measured pair links"}</span></div>
    </div>
    {open?<div className="vel-impact-body">
      <div className="vel-impact-controls">
        <div className="vel-impact-filters" role="group"
          aria-label={ru?"Фильтр связей":"Relationship filter"}>
          {(["ALL","DIRECT","MEASURED"] as const).map(option=>
            <button type="button" key={option} aria-pressed={filter===option}
              onClick={()=>{setFocus(null);setFilter(option);setSelectedEvent(null);}}>
              {option==="ALL"?(ru?"Все события":"All events"):
                option==="DIRECT"?(ru?"Прямые упоминания":"Direct mentions"):
                ru?"Измеренные окна":"Measured windows"}
            </button>)}
        </div>
        <span className="vel-impact-source-clock"><Clock3 size={13} aria-hidden="true"/>
          {graph.newsAsOf!==null?stamp(graph.newsAsOf,ru):
            (ru?"Нет актуальной ленты":"No current source feed")}</span>
      </div>
      <div className="vel-impact-legends" aria-label={ru?"Типы связей":"Edge types"}>
        <span data-kind="SOURCE_TEXT">{ru?"Название актива в источнике":"Named in source"}</span>
        <span data-kind="CLASSIFICATION">{ru?"Классификация":"Classification"}</span>
        <span data-kind="HYPOTHESIS">{ru?"Гипотеза":"Hypothesis"}</span>
        <span data-kind="MEASUREMENT">{ru?"Измерение":"Measurement"}</span>
      </div>
      {timeline.length>0?<div className="vel-impact-timeline"
        aria-label={ru?"Временная шкала публикаций":"Source event timeline"}>
        <div className="vel-impact-timeline-top">
          <strong><Clock3 size={14} aria-hidden="true"/>{ru?"Выберите публикацию":"Select a publication"} <span className="vel-impact-count">{shown.length}/{graph.paths.length}</span></strong>
          <small>{ru?"По времени источника · выбранное событие раскрыто ниже":"By source time · selected event expanded below"}</small>
        </div>
        <div className="vel-impact-timeline-track">
          {timeline.map(path=>{
            const node=graph.nodes.find(item=>item.id===path.eventNodeId);
            const focused=active?.eventId===path.eventId;
            return <button type="button" key={path.eventNodeId}
              onClick={()=>{setFocus(null);setSelectedEvent(path.eventId);}}
              aria-pressed={focused} className="vel-impact-timeline-marker">
              <time dateTime={new Date(path.sourceAt).toISOString()}>
                {stamp(path.sourceAt,ru)}
              </time>
              <span className="vel-impact-timeline-dot" aria-hidden="true"/>
              <strong>{node?.label??path.topic}</strong>
              <small>{path.sourceTimeBasis==="INDEX_FIRST_SEEN"
                ?(ru?"Время индексации":"Index first-seen")
                :(ru?"Время источника":"Source time")}</small>
            </button>;
          })}
        </div>
      </div>:null}
      <details className="vel-impact-scenario">
        <summary>{ru?"Совпадающее освещение":"Related coverage"} · {graph.coverageCandidates?.length??0}</summary>
        <p>{ru?"Совпадение заголовков разных источников за 12 часов. Это кандидаты для исследования, а не подтверждённые события; возможна перепечатка одного сообщения.":"Matching headlines from different sources within 12 hours. Research candidates only, not verified events; sources may syndicate the same report."}</p>
        {graph.coverageCandidates?.length?graph.coverageCandidates.map(candidate=><section key={candidate.id}>
          <strong>{candidate.title}</strong>
          <p>{eyeTopicLabel(candidate.topic,ru)} · {candidate.publications.length} {ru?"публикаций":"publications"} · {stamp(candidate.firstPublishedAt,ru)} – {stamp(candidate.lastPublishedAt,ru)}</p>
          <ul>{candidate.publications.map(publication=><li key={publication.url}>
            <a href={publication.url} target="_blank" rel="noopener noreferrer">{publication.source} <ArrowUpRight size={12} aria-hidden="true"/></a> · {stamp(publication.publishedAt,ru)}
            {graph.paths.some(path=>path.eventId===publication.id)&&<button className="vel-impact-inspect" type="button" onClick={()=>{setFocus(null);setFilter("ALL");setSelectedEvent(publication.id);}}>{ru?"Исследовать":"Inspect"}</button>}
          </li>)}</ul>
        </section>):<p>{ru?"Нет совпадений с достаточными данными.":"No matches with sufficient source evidence."}</p>}
      </details>
      <details className="vel-impact-scenario">
        <summary>Opportunity Radar · {ru?"Кандидаты для исследования":"Research candidates"} ({opportunities?.eligibleCount??0})</summary>
        <p>{ru?"Порядок по времени публикации, не по прибыльности. Все кандидаты — WAIT.":"Ordered by source time, not profitability. Every candidate is WAIT."}</p>
        {opportunities?.candidates.length?opportunities.candidates.map(candidate=><section key={candidate.publicationId}>
          <strong>{graph.nodes.find(n=>n.id===candidate.publicationId)?.label??candidate.eventId}</strong>
          <p>{candidate.symbol} · {candidate.reason==="SOURCE_MENTION_AND_OBSERVED_RETURN"?(ru?"Упоминание и измеренная доходность":"Mention and observed return"):candidate.reason==="SOURCE_MENTION"?(ru?"Прямое упоминание":"Direct mention"):(ru?"Измеренная доходность":"Observed return")}</p>
          <button type="button" className="vel-impact-inspect" onClick={()=>{setFocus(null);setFilter("ALL");setSelectedEvent(candidate.eventId);}}>{ru?"Исследовать доказательства":"Inspect evidence"}</button>
        </section>):<p>{ru?"Нет кандидатов с достаточными данными.":"No candidates with sufficient evidence."}</p>}
      </details>
      {focus&&<div data-atlas-connection-focus className="vel-impact-empty" role="status"><strong>{ru?"Выбранная публикация ATLAS":"Selected ATLAS publication"}</strong><p>{active?(ru?"Идентичность источника совпала.":"Source identity matched."):(ru?"Публикация не прошла текущие ограничения графа или её данные изменились. Другой материал не подставляется.":"Publication is outside current graph eligibility or its data changed. No other story is substituted.")}</p><a href={focus.url} target="_blank" rel="noopener noreferrer">{ru?"Исходная ссылка":"Original link"}</a><button type="button" onClick={()=>{setFocus(null);setSelectedEvent(null);}}>{ru?"Снять выбор":"Clear selection"}</button></div>}
      <div className="vel-impact-path-list" aria-label={ru?"Связи выбранной публикации":"Selected publication relationships"}>
        {(active?[active]:[]).map(path=>{
          const eventNode=graph.nodes.find(node=>node.id===path.eventNodeId);
          const channel=path.channelId?graph.nodes.find(node=>node.id===path.channelId):null;
          const focused=active?.eventId===path.eventId;
          return <div className="vel-impact-path" data-focused={focused} key={path.eventNodeId}>
            <div className="vel-impact-path-stage vel-impact-path-event">
              <small><BookOpen size={12} aria-hidden="true"/>
                {basis(path.sourceTimeBasis,ru)}</small>
              <strong>{eventNode?.label??"—"}</strong>
              <time dateTime={new Date(path.sourceAt).toISOString()}>{stamp(path.sourceAt,ru)}</time>
            </div>
            <ArrowRight className="vel-impact-link-arrow" size={15} aria-hidden="true"/>
            <div className="vel-impact-path-stage vel-impact-path-topic">
              <small>{ru?"КЛАССИФИКАЦИЯ":"CLASSIFICATION"}</small>
              <strong>{eyeTopicLabel(path.topic,ru)}</strong>
              <span>{ru?"Алгоритм ключевых слов":"Keyword rules"}</span>
            </div>
            <ArrowRight className="vel-impact-link-arrow" size={15} aria-hidden="true"/>
            <div className="vel-impact-path-stage vel-impact-path-channel">
              <small>{ru?"ВОЗМОЖНЫЙ КАНАЛ":"POSSIBLE CHANNEL"}</small>
              <strong>{channel?(
                ru?(channel.id==="channel:MONETARY_CONDITIONS"?"Ожидания ставок / валют?":
                  channel.id==="channel:ENERGY_COSTS"?"Энергозатраты / инфляция?":
                  channel.id==="channel:SUPPLY_TRADE"?"Торговля и поставки?":
                  channel.id==="channel:CRYPTO_LIQUIDITY"?"Позиции / ликвидность?":
                  "Аппетит к риску?"):channel.label
              ):(ru?"Не определён":"Not classified")}</strong>
              <span>{ru?"Требует проверки":"Not validated"}</span>
            </div>
            <ArrowRight className="vel-impact-link-arrow" size={15} aria-hidden="true"/>
            <div className="vel-impact-path-stage vel-impact-path-asset" data-direct={path.explicitSelectedMention}>
              <small>{path.explicitSelectedMention?
                (ru?"ПРЯМОЕ УПОМИНАНИЕ":"NAMED IN SOURCE"):
                (ru?"ТОЛЬКО ВОПРОС ДЛЯ ИССЛЕДОВАНИЯ":"RESEARCH QUESTION")}</small>
              <strong>{graph.selectedSymbol}</strong>
              <span>{path.window15mPct!==null?
                (ru?"После 15 мин":"After 15m")+" "+signed(path.window15mPct):
                (ru?"Реакция не измерена":"No measured reaction")}</span>
            </div>
            <div className="vel-impact-path-active-label"><ShieldCheck size={14} aria-hidden="true"/>{ru?"Исследование · WAIT":"Research · WAIT"}</div>
          </div>;
        })}
        {shown.length===0?<div className="vel-impact-empty" role="status">
          {graph.state==="NO_SOURCES"?
            (ru?"Нет подтверждённой актуальной ленты. Граф не создаёт вымышленных событий.":"No verified current source feed. No synthetic event nodes are generated."):
            (ru?"Нет событий, соответствующих этому фильтру.":"No events match the selected filter.")}
        </div>:null}
      </div>
      {active&&selectedNode?<aside className="vel-impact-inspector">
        <div className="vel-impact-inspector-head">
          <span><Layers3 size={15} aria-hidden="true"/> {ru?"ДОКАЗАТЕЛЬСТВА И ГИПОТЕЗЫ":"EVIDENCE & HYPOTHESES"}</span>
          <strong>{graph.selectedSymbol} / {active.topic}</strong>
        </div>
        <h4>{selectedNode.label}</h4>
        <div className="vel-impact-source-clock">
          <BookOpen size={13} aria-hidden="true"/>
          {selectedNode.sourceAdapterId?EYE_SOURCE_REGISTRY[selectedNode.sourceAdapterId].name:(ru?"Адаптер не установлен":"Adapter not established")}
          {selectedNode.ingestedAt!==undefined?" · "+(ru?"Получено: ":"Ingested: ")+stamp(selectedNode.ingestedAt,ru):""}
        </div>
        <p className="vel-impact-time-warning">{ru?"Идентификатор относится к публикации, не к подтверждённому мировому событию. Время события, независимые подтверждения и причинность не установлены.":"Identity refers to a publication, not a verified world event. Event occurrence time, independent confirmation and causality are not established."}</p>
        <div className="vel-impact-evidence">
          {activeEdges.map(edge=><div key={edge.id} className="vel-impact-evidence-item">
            <span data-kind={edge.status}>{evidenceKind(edge,ru)}</span>
            <strong>{titleFor(edge.kind,ru)}</strong>
            <p>{ru?edge.noteRu:edge.noteEn}</p>
          </div>)}
        </div>
        {causalReview?<details className="vel-impact-causal-gate vel-impact-causal-collapsible">
          <summary className="vel-impact-causal-title">
            <strong><ShieldCheck size={15} aria-hidden="true"/>
              {ru?"Проверка причинности":"Causal identification gate"}</strong>
            <span>{ru?"НЕ ДОКАЗАНА":"NOT IDENTIFIED"}</span>
          </summary>
          <p>{ru?"Измеренная реакция и корреляция не равны причинному эффекту. Перед выводом необходимо пройти все этапы проверки.":"An observed response or correlation does not establish a causal effect. Required identification conditions must be tested first."}</p>
          <div className="vel-impact-causal-checks">
            {causalReview.criteria.map(check=><div key={check.id}>
              <span data-state={check.state}>{check.state==="RECORDED"?
                (ru?"ЗАПИСАНО":"RECORDED"):
                check.state==="LIMITED"?(ru?"ОГРАНИЧЕНО":"LIMITED"):
                (ru?"НЕТ ДАННЫХ":"MISSING")}</span>
              <strong>{check.id.replaceAll("_"," ")}</strong>
              <small>{ru?check.explanationRu:check.explanationEn}</small>
            </div>)}
          </div>
          <details>
            <summary>{ru?"Какие проверки нужны для причинного исследования?":"What would a causal study require?"}</summary>
            <ol>{causalReview.nextMethods.map((step,i)=>
              <li key={i}>{ru?step.ru:step.en}</li>)}</ol>
          </details>
        </details>:null}
        {scenario?<details className="vel-impact-scenario">
          <summary>{ru?"Scenario Intelligence · проверка гипотез":"Scenario Intelligence · hypothesis review"}</summary>
          <p>{ru?"Исследовательский сценарий, не прогноз.":"Research scenario, not a forecast."} · {scenario.state==="EXPIRED"?(ru?"Требуется обновление":"Refresh required"):(ru?"Открытое исследование":"Open research")} · WAIT</p>
          <strong>{ru?"Предложенный механизм":"Proposed mechanism"}</strong><p>{scenario.mechanism}</p>
          <p>{ru?"Перепроверить до":"Review before"}: {stamp(scenario.reviewUntil,ru)}. {ru?"Это срок актуальности источников, не срок сделки.":"Source-review deadline, not a trade expiry."}</p>
          {([["alternatives",ru?"Альтернативные объяснения":"Alternative explanations"],["confirmation",ru?"Что подтвердить":"Confirmation checks"],["invalidation",ru?"Что опровергает гипотезу":"Invalidation checks"]] as const).map(([key,label])=><section key={key}><h5>{label}</h5><ul>{scenario[key].map(item=><li key={item.id}>{ru?item.ru:item.en}</li>)}</ul></section>)}
          <p>{ru?"Вероятность не рассчитана. Причинность не установлена.":"Probability not estimated. Causality not established."}</p>
        </details>:null}
        {transmission?<details className="vel-impact-scenario">
          <summary>{ru?"Risk Transmission · проверка канала":"Risk Transmission · channel review"}</summary>
          <p>{transmission.state==="EXPIRED"?(ru?"Требуется обновление":"Refresh required"):(ru?"Требуется исследование":"Research required")} · WAIT</p>
          <strong>{ru?"Необходимые доказательства":"Required evidence"}</strong>
          <p>{ru?transmission.requiredEvidence.ru:transmission.requiredEvidence.en}</p>
          {transmission.state!=="EXPIRED"&&<>
            <section>
              <h5>{ru?"Страны, названные в заголовке":"Countries named in headline"}</h5>
              {transmission.countryMentions.length?<ul>{transmission.countryMentions.map(item=><li key={item.id}>{ru?item.ru:item.en}</li>)}</ul>:<p>{ru?"Нет совпадений в ограниченном словаре стран.":"No matches in the limited country dictionary."}</p>}
              <small>{ru?"Упоминание в тексте не устанавливает место события или экономическую экспозицию.":"A textual mention establishes neither event location nor economic exposure."}</small>
            </section>
            <section>
              <h5>{ru?"Межрыночные направления проверки":"Cross-market research targets"}</h5>
              <ul>{transmission.researchTargets.map(item=><li key={item.id}>{ru?item.ru:item.en}</li>)}</ul>
              <small>{ru?"Направления проверки, не измеренные связи и не подтверждение доступности данных.":"Research targets, not measured links or claims of data availability."}</small>
            </section>
          </>}
          <p>{ru?"Передача риска, страновая и секторальная экспозиция не подтверждены. Измеренная доходность не является причинным эффектом.":"Risk transmission, country and sector exposure are not established. Observed returns are not causal effects."}</p>
        </details>:null}
        <div className="vel-impact-actions">
          {selectedNode.sourceUrl?<a href={selectedNode.sourceUrl} target="_blank"
            rel="noopener noreferrer"><Link2 size={13} aria-hidden="true"/>
            {ru?"Открыть источник":"Original source"}<ArrowUpRight size={13} aria-hidden="true"/></a>:null}
          <button type="button" onClick={()=>onInvestigate(active.eventId)}>
            <Activity size={13} aria-hidden="true"/>
            {ru?"Измерить рыночную реакцию":"Measure market reaction"}
          </button>
          {active.topic==="MACRO"?<button type="button" onClick={onExploreMacro}>
            <CalendarClock size={13} aria-hidden="true"/>
            {ru?"Официальные макрорелизы":"Official macro releases"}
          </button>:null}
          <button type="button" onClick={onExploreHistory}>
            <CalendarClock size={13} aria-hidden="true"/>
            {ru?"Похожие рыночные режимы":"Historical market parallels"}
          </button>
        </div>
        <p className="vel-impact-time-warning">{active.sourceTimeBasis==="INDEX_FIRST_SEEN"
          ?(ru?"Метка GDELT показывает время обнаружения индексом, не начало события.":"GDELT first-seen time is indexing, not necessarily event onset.")
          :(ru?"Время источника не доказывает, когда рынок впервые получил информацию.":"Source time does not establish when the market first received the information.")}</p>
      </aside>:null}
      {measuredPeer.length>0?<div className="vel-impact-peer-evidence">
        <strong>{ru?"Измеренные связи между активами":"Measured market-to-market links"}</strong>
        <div>{measuredPeer.map(edge=><span key={edge.id}>
          {edge.from.replace("asset:","")} <ArrowRight size={12} aria-hidden="true"/>
          {edge.to.replace("asset:","")} · r = {edge.measure?.toFixed(3)}
        </span>)}</div>
        <small>{ru?"Корреляция доходностей, не направление влияния. Доступна после исследования пары.":"Return correlation, not a direction of influence. Available after pair research."}</small>
      </div>:null}
    </div>:null}
    <footer className="vel-impact-disclaimer"><ShieldCheck size={14} aria-hidden="true"/>
      {ru?"Этот граф различает текст источника, алгоритмическую классификацию, гипотетические механизмы и измеренные рыночные наблюдения. Он не устанавливает причинность, не рассчитывает вероятности и не разрешает сделки.":"This graph distinguishes source text, algorithmic classification, hypothetical mechanisms and observed market measurements. It does not prove causality, assign probabilities, or authorize trades."}
    </footer>
  </section>;
}
