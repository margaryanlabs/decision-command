import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, ArrowUpRight, BrainCircuit, Clock3, Save, Send, ShieldCheck, X } from "lucide-react";
import type { AutoChartInterval, AutoChartLevel, AutoChartResult } from "@/domain/auto-chart-analysis";
import { answerChartQuestion, type ChartAssistantAction, type ChartAnswer } from "@/domain/veto-charts-assistant";
import { VetoChartsMarketRadar } from "./veto-charts-market-radar";
import { VetoChartsDecisionDelta } from "./veto-charts-decision-delta";
import { VetoChartsScenarioWatch } from "./veto-charts-scenario-watch";
import { VetoChartsStructurePanel } from "./veto-charts-structure-panel";
import type { ChartStructure, EvidenceTrendline } from "@/domain/veto-charts-structure";
import "./veto-charts-intelligence-panel.css";

type Tab = "observations" | "structure" | "radar" | "delta" | "ask" | "scenarios" | "memory";
export type ChartStory = {
  id: string; label: string; title: string; explanation: string;
  side: "neutral" | "support" | "resistance"; level: AutoChartLevel | null;
};
type SavedChart = {
  id: string; symbol: string; interval: AutoChartInterval; capturedAt: number;
  lastClosedAt: number; direction: string | null; lastPrice: number | null;
  supports: number[]; resistances: number[]; note: "LOCAL_ONLY";
};
const KEY = "veto-charts-local-observations-v1";
const SUGGESTIONS = [
  { ru: "Почему здесь поддержка?", en: "Why is this support here?" },
  { ru: "Покажи сопротивление", en: "Show resistance" },
  { ru: "Что может опровергнуть анализ?", en: "What contradicts the analysis?" },
  { ru: "Покажи условные сценарии", en: "Show conditional scenarios" },
  { ru: "Включи Fibonacci", en: "Enable Fibonacci" },
  { ru: "Открой Time Machine", en: "Open Time Machine" },
  { ru: "Что изменилось?", en: "What changed?" },
  { ru: "Следи за уровнем", en: "Watch a level" },
  { ru: "Почему эта трендовая?", en: "Why this trendline?" },
  { ru: "Где BOS или Shift?", en: "Show BOS or structure shift" },
];
const fmt = (value: number | null) => value == null ? "—" :
  new Intl.NumberFormat("en-US", { maximumFractionDigits: value < 10 ? 4 : value < 100 ? 3 : 2 }).format(value);
const date = (value: number, ru: boolean) =>
  new Date(value).toLocaleString(ru ? "ru-RU" : "en-US", {
    timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  }) + " UTC";

export function VetoChartsIntelligencePanel({
  ru, result, symbol, interval, ready, selectedId, stories, onSelectLevel, onAction, drawerOpen, onClose, onNavigateSymbol, replaying, structure, selectedLineId, onSelectTrendline, onShowStructure, navigationRequest, onTabChange,
}: {
  ru: boolean; result: AutoChartResult; symbol: string; interval: AutoChartInterval;
  ready: boolean; selectedId: string | null; stories: ChartStory[];
  structure: ChartStructure; selectedLineId: string | null;
  onSelectTrendline: (line: EvidenceTrendline) => void;
  onShowStructure: () => void;
  onSelectLevel: (level: AutoChartLevel | null) => void;
  onAction: (action: ChartAssistantAction) => void;
  drawerOpen: boolean; onClose: () => void;
  replaying: boolean;
  navigationRequest: { tab:"observations"|"structure"|"scenarios"|"ask"; nonce:number };
  onTabChange: (tab:Tab) => void;
  onNavigateSymbol: (symbol: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("observations");
  const [input, setInput] = useState("");
  useEffect(() => { if (drawerOpen) setTab("ask"); }, [drawerOpen]);
  useEffect(() => { setTab(navigationRequest.tab); }, [navigationRequest]);
  const [messages, setMessages] = useState<Array<{ question: string; answer: ChartAnswer }>>([]);
  const [saved, setSaved] = useState<SavedChart[]>([]);
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (Array.isArray(data)) {
        setSaved(data.filter((item: unknown): item is SavedChart =>
          item !== null && typeof item === "object" &&
          "id" in item && typeof item.id === "string" &&
          "symbol" in item && typeof item.symbol === "string" &&
          "capturedAt" in item && typeof item.capturedAt === "number" &&
          "lastClosedAt" in item && typeof item.lastClosedAt === "number" &&
          "note" in item && item.note === "LOCAL_ONLY"
        ).slice(0, 12));
      }
    } catch { setSaved([]); }
    setStorageReady(true);
  }, []);

  const runEvidenceAction = (answer: ChartAnswer) => {
    if (questionContextChanged(answer) || !ready) return;
    if (answer.action === "show_delta") setTab("delta");
    else if (answer.action === "show_watch") setTab("scenarios");
    else if (answer.action === "show_scenarios") setTab("scenarios");
    else if (answer.action === "highlight_trendline" && answer.targetLineId) {
      const line = structure.trendlines.find(item => item.id === answer.targetLineId);
      if (line) onSelectTrendline(line);
    } else if (answer.action === "show_structure") onShowStructure();
    else if (answer.action) onAction(answer.action);
  };
  const submit = (question: string) => {
    const q = question.trim().slice(0, 350);
    if (!q) return;
    const answer = answerChartQuestion(q, result, symbol, interval, ru, structure);
    setMessages((previous) => [...previous.slice(-6), { question: q, answer }]);
    setInput("");
    runEvidenceAction(answer);
  };

  function saveObservation() {
    if (!ready || result.lastCloseTime == null) return;
    const entry: SavedChart = {
      id: symbol+"-"+interval+"-"+result.lastCloseTime+"-"+Date.now(),
      symbol, interval, capturedAt: Date.now(), lastClosedAt: result.lastCloseTime,
      direction: result.direction, lastPrice: result.latestPrice,
      supports: result.supports.map((v) => v.price),
      resistances: result.resistances.map((v) => v.price),
      note: "LOCAL_ONLY",
    };
    const next = [entry, ...saved].slice(0, 12);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setSaved(next);
    } catch { setStorageReady(false); }
  }

  function removeObservation(id: string) {
    const next = saved.filter((record) => record.id !== id);
    try { localStorage.setItem(KEY, JSON.stringify(next)); setSaved(next); }
    catch { setStorageReady(false); }
  }

  const suggestions = ru ? ["Обзор", "Структура", "Радар", "Изменения", "Сценарии", "Спросить VETO", "Память"] :
    ["Overview", "Structure", "Radar", "Delta", "Scenarios", "Ask VETO", "Memory"];
  const titles = ru ? {
    observations: "Что действительно важно", structure:"Структура рынка", radar: "Рынки под наблюдением", delta: "Что изменилось", ask: "Спроси о графике",
    scenarios: "Условия изменения", memory: "Память рынка",
  } : {
    observations: "What matters now", structure:"Market structure", radar: "Markets in focus", delta: "Decision Delta", ask: "Interrogate this chart",
    scenarios: "Conditional scenarios", memory: "Market memory",
  };
  const questionContextChanged = (answer: ChartAnswer) =>
    answer.evidence.symbol !== symbol || answer.evidence.interval !== interval ||
    answer.evidence.closedAt !== result.lastCloseTime;

  return <aside id="veto-charts-intelligence-panel" data-v9-tab={tab} className={"v2-rail v3-intelligence v9-intelligence"+(drawerOpen?" v3-drawer-open":"")} aria-label="VETO Intelligence">
    {drawerOpen&&<button className="v3-drawer-close" type="button" onClick={onClose} aria-label={ru?"Закрыть чат":"Close assistant"}><X size={18}/></button>}
    <div className="v3-tabs" role="tablist" aria-label="VETO Intelligence">
      {(["observations","structure","radar","delta","scenarios","ask","memory"] as Tab[]).map((name, index) =>
        <button key={name} type="button" role="tab" aria-selected={tab===name}
          onClick={() => {setTab(name);onTabChange(name);}}>{name==="ask"&&<BrainCircuit size={13}/>}
          {name==="memory"&&<Clock3 size={13}/>}
          {suggestions[index]}</button>)}
    </div>
    <div className="v2-rail-head"><div>
      <span>VETO / {tab === "ask" ? "EVIDENCE ASSISTANT" : tab === "radar" ? "MARKET RADAR" : tab === "structure" ? "STRUCTURE INTELLIGENCE" : tab === "delta" ? "DECISION DELTA" : tab === "scenarios" ? "CONDITIONAL MAP" : tab === "memory" ? "LOCAL OBSERVATIONS" : "OBSERVATION STREAM"}</span>
      <h2>{titles[tab]}</h2>
    </div><span className="v2-rail-count">{tab==="observations" ? String(stories.length).padStart(2,"0") : tab==="memory" ? String(saved.length).padStart(2,"0") : "V3"}</span></div>
    {tab==="observations" && <div className="v9-overview-pane">
      <div className="v9-thesis">
        <span>01 / EXECUTIVE SUMMARY</span>
        <strong>{!ready ? (ru?"Данные не подтверждены":"Source not verified") :
          result.direction==="UP" ? (ru?"Восходящий уклон":"Upward market bias") :
          result.direction==="DOWN" ? (ru?"Нисходящий уклон":"Downward market bias") :
            (ru?"Диапазон · ожидание":"Range · unresolved")}</strong>
        <p>{!ready ? (ru?"Нет свежих подтверждённых свечей. Уровни не подставляются.":"Fresh verified bars unavailable; no levels invented.") :
          result.direction==="UP" ? (ru?"EMA20 выше EMA50, 20-свечной импульс положителен. Это наблюдение, не прогноз.":"EMA20 above EMA50, recent impulse positive. Observation, not a forecast.") :
          result.direction==="DOWN" ? (ru?"EMA20 ниже EMA50, 20-свечной импульс отрицателен. Это наблюдение, не прогноз.":"EMA20 below EMA50, recent impulse negative. Observation, not a forecast.") :
          (ru?"EMA и импульс не подтверждают единое направление.":"EMA and momentum do not confirm a single direction.")}</p>
      </div>
      <div className="v9-paired-levels">
        {(["resistance","support"] as const).map(kind=>{
          const level=ready?(kind==="support"?result.supports[0]:result.resistances[0])??null:null;
          return <button type="button" className="v9-level-card" key={kind} disabled={!level}
            onClick={()=>onSelectLevel(level)}>
            <small>{kind==="support"?(ru?"ПОДДЕРЖКА":"SUPPORT"):(ru?"СОПРОТИВЛЕНИЕ":"RESISTANCE")}</small>
            <strong>{fmt(level?.price??null)}</strong>
            <span>{level?(ru?"Показать доказательства ↗":"Show evidence ↗"):(ru?"Не подтверждено":"Unconfirmed")}</span>
          </button>;
        })}
      </div>
      <div className="v9-context-row">
        <span>RSI 14 <b>{ready?fmt(result.rsi14):"—"}</b></span>
        <span>ATR 14 <b>{ready?fmt(result.atr14):"—"}</b></span>
        <span>{ru?"Свечей":"Bars"} <b>{ready?result.rows.length:"—"}</b></span>
      </div>
      <div className="v9-panel-actions">
        <button type="button" onClick={()=>setTab("structure")}>{ru?"Структура и BOS":"Structure & BOS"} ↗</button>
        <button type="button" onClick={()=>setTab("scenarios")}>{ru?"Сценарии":"Scenarios"} ↗</button>
      </div>
      <details className="v9-evidence-details">
        <summary>{ru?"Полная лента наблюдений":"Full observation stream"} <span>{String(stories.length).padStart(2,"0")}</span></summary>
        <div className="v2-stories">
          {!ready && <div className="v2-story-unavailable"><AlertTriangle size={17}/>
            <strong>{ru?"Анализ недоступен":"Analysis unavailable"}</strong></div>}
          {stories.map(story => <button key={story.id} type="button"
            className={"v2-story v2-story-"+story.side} onClick={()=>onSelectLevel(story.level)}>
            <span className="v2-story-meta">{story.label}</span>
            <strong>{story.title}</strong><p>{story.explanation}</p>
            <span className="v2-story-action">{ru?"ПОДРОБНЕЕ":"INSPECT"} ↗</span>
          </button>)}
        </div>
      </details>
    </div>}
    {tab==="structure" && <>
      <div className="v9-structure-intro"><span>02 / STRUCTURE INTELLIGENCE</span>
        <p>{ru?"Подтверждённые точки, трендовые и сломы. Никаких линий без опорных свечей.":"Confirmed pivots, trendlines and breaks. No unsupported lines."}</p></div>
      <VetoChartsStructurePanel ru={ru} structure={structure} lastCloseTime={result.lastCloseTime}
        selectedLineId={selectedLineId} onShowLine={onSelectTrendline} onShowEvents={onShowStructure}/>
    </>}
    {tab==="radar"&&<VetoChartsMarketRadar ru={ru} interval={interval} activeSymbol={symbol}
      onSelectSymbol={(next)=>{ onNavigateSymbol(next); onClose(); }}/> }
    {tab==="delta" && <VetoChartsDecisionDelta ru={ru} result={result} interval={interval}
      ready={ready} onSelectLevel={onSelectLevel}/> }
    {tab==="ask" && <>
      <div className="v3-assistant-intro">
        <BrainCircuit size={18}/>
        <div><strong>VETO Evidence Assistant</strong>
          <p>{ru?"Контекстные вопросы и команды к графику. Ответы строятся по проверенным данным; свободная LLM пока не подключена.":
            "Evidence-based chart commands. This is not yet a general-purpose LLM."}</p>
        </div>
      </div>
      <div className="v3-ask-prompts">
        {SUGGESTIONS.map(item=> <button type="button" key={item.en}
          onClick={() => submit(ru ? item.ru : item.en)}>{ru ? item.ru : item.en}<ArrowUpRight size={12}/></button>)}
      </div>
      <div className="v3-transcript" aria-live="polite">
        {messages.length===0&&<p className="v3-empty-chat">{ru?"Выбери вопрос или введи свой. VETO объяснит и выделит уровни на графике.":"Choose a question or enter one. VETO can explain and highlight chart evidence."}</p>}
        {messages.map((item,index)=><div className="v3-turn" key={index}>
          <div className="v3-user-question">{item.question}</div>
          <div className="v3-answer"><strong>{item.answer.title}</strong>
            {item.answer.lines.map((line,i)=><p key={i}>{line}</p>)}
            {questionContextChanged(item.answer)&&<div className="v3-old-answer"><AlertTriangle size={12}/>{ru?"Ответ относится к прежнему срезу данных.":"Answer belongs to a previous chart snapshot."}</div>}
            {!questionContextChanged(item.answer) && item.answer.action && <button type="button"
              className="v8-evidence-action" onClick={()=>runEvidenceAction(item.answer)}
              aria-label={ru?"Показать доказательство":"Show chart evidence"}>
              {ru?"ПОКАЗАТЬ НА ГРАФИКЕ":"SHOW ON CHART"} <ArrowUpRight size={12}/>
            </button>}
            <small>{item.answer.evidence.symbol} · {item.answer.evidence.interval.toUpperCase()} · {item.answer.evidence.status}
              {item.answer.evidence.closedAt && " · " + date(item.answer.evidence.closedAt,ru)}</small>
          </div>
        </div>)}
      </div>
      <form className="v3-composer" onSubmit={(event: FormEvent<HTMLFormElement>)=>{event.preventDefault();submit(input);}}>
        <input aria-label={ru?"Вопрос о графике":"Question about the chart"} value={input}
          onChange={(event)=>setInput(event.target.value)} maxLength={350}
          placeholder={ru?"Спроси VETO о рынке…":"Ask VETO about this chart…"}/>
        <button type="submit" disabled={!input.trim()} aria-label={ru?"Отправить":"Send"}><Send size={17}/></button>
      </form>
    </>}
    {tab==="scenarios"&&<><div className="v3-scenario-body">
      <div className="v8-structure-context">
        <span>VETO / {ru?"СТРУКТУРНЫЕ ДОКАЗАТЕЛЬСТВА":"STRUCTURE EVIDENCE"}</span>
        <strong>{ready && structure.status==="READY" ?
          structure.latestSwingState :
          (ru?"История не подтверждена":"Source unavailable")}</strong>
        <p>{structure.status==="READY" && structure.events.length>0 ?
          (ru?"Последнее событие: ":"Latest event: ")+
            structure.events.at(-1)!.kind.replaceAll("_"," ")+
            " · "+date(structure.events.at(-1)!.time,ru)+
            " · "+(ru?"закрытие ":"close ")+fmt(structure.events.at(-1)!.close) :
          (ru?"Подтверждённого BOS / Shift по текущим закрытым свечам нет." :
            "No confirmed BOS / Shift on the observed closed bars.")}</p>
        <button type="button" disabled={!ready||structure.events.length===0} onClick={onShowStructure}>
          {ru?"Показать BOS на графике":"Highlight BOS evidence"} <ArrowUpRight size={12}/>
        </button>
      </div>
      <p>{ru ? "Условные сценарии. Без выдуманных вероятностей, целей и сигналов." :
        "Conditional theses only. No fabricated probabilities or trade signals."}</p>
      {!ready ? <div className="v3-absence">{ru?"Нет подтверждённых данных.":"Verified market data required."}</div> :
        <>{([
          { label: ru?"Верхняя граница":"Upper boundary", lvl:result.resistances[0]??null, kind:"up" },
          { label: ru?"Нижняя граница":"Lower boundary", lvl:result.supports[0]??null, kind:"down" },
        ] as const).map(({label,lvl,kind})=><div className="v3-scenario" key={kind}>
          <div className="v3-scenario-header"><span>{kind==="up"?"↗":"↘"} {label}</span><strong>{fmt(lvl?.price??null)}</strong></div>
          <span className="v8-scenario-criterion">{ru?"Триггер":"Trigger"}: {lvl?(kind==="up"?(ru?"Закрытие выше ":"Close above "):(ru?"Закрытие ниже ":"Close below "))+fmt(lvl.price) :
            (ru?"Уровень не подтверждён":"Level not confirmed")}</span>
          <p>{lvl ? (kind==="up"?(ru?"Закрытие выше уровня требует повторного подтверждения структуры. Не автоматическая покупка.":"Close above requires structure reconfirmation, not an automatic buy.") :
            (ru?"Закрытие ниже требует повторной проверки. Не автоматическая продажа.":"Close below requires new evidence, not an automatic sell.")) :
            (ru?"Недостаточно подтверждённых точек.":"Not enough confirmed pivots.")}</p>
          {lvl && <small className="v8-scenario-counter">{ru?"Противоположное свидетельство: ":"Opposing evidence: "}
            {kind==="up" ?
              (result.supports[0]?(ru?"потеря поддержки ":"support loss ")+fmt(result.supports[0].price):
                (ru?"поддержка не подтверждена":"support not confirmed")) :
              (result.resistances[0]?(ru?"возврат выше сопротивления ":"reclaim above resistance ")+fmt(result.resistances[0].price):
                (ru?"сопротивление не подтверждено":"resistance not confirmed"))}
          </small>}
          {lvl&&<button type="button" onClick={()=>onSelectLevel(lvl)}>{ru?"Показать линию":"Highlight level"} <ArrowUpRight size={12}/></button>}
        </div>)}
          <div className="v3-scenario-note"><ShieldCheck size={16}/>{ru?"Вероятности станут доступны только после независимой проверки исходов.":"Outcome likelihoods require separately validated results."}</div>
        </>}
    </div><VetoChartsScenarioWatch ru={ru} result={result} symbol={symbol} interval={interval}
      ready={ready} replaying={replaying} onSelectLevel={onSelectLevel}
      onWatchEvents={() => { /* Legacy panel: no app-shell notification channel. */ }}
      watchPrefill={null} owner={null}/></>}
    {tab==="memory"&&<div className="v3-memory-body">
      <p>{ru ? "Локальные снимки только в этом браузере. Не серверный журнал прогнозов." :
        "Local snapshots in this browser only. Not a server prediction ledger."}</p>
      <button className="v3-save-snapshot" type="button" disabled={!ready||!storageReady} onClick={saveObservation}>
        <Save size={15}/>{ru?"Сохранить наблюдение":"Save observation"}</button>
      {!storageReady&&<div className="v3-absence">{ru?"Локальное хранилище недоступно.":"Local storage unavailable."}</div>}
      {saved.length===0&&<div className="v3-absence">{ru?"Нет сохранённых снимков.":"No saved snapshots."}</div>}
      {saved.map(item=><div className="v3-memory-item" key={item.id}>
        <div><span>{item.symbol} · {item.interval.toUpperCase()} · {String(item.direction??"RANGE")}</span>
          <strong>{fmt(item.lastPrice)}</strong>
          <small>{date(item.lastClosedAt,ru)} · {ru?"Сохранено: ":"Saved: "}{date(item.capturedAt,ru)}</small></div>
        <button type="button" onClick={()=>removeObservation(item.id)} aria-label={ru?"Удалить снимок":"Remove snapshot"}><X size={14}/></button>
      </div>)}
    </div>}
    <details className="v9-method"><summary>{ru?"Методология и ограничения":"Methodology & limits"} ↗</summary><div className="v2-rail-bottom"><ShieldCheck size={17}/><div>
      <strong>EXPLAINABLE · NO HINDSIGHT CLAIMS</strong>
      <p>{ru?"VETO не выдумывает рыночные данные. Решения остаются за пользователем." :
        "VETO does not fabricate evidence or automate trade decisions."}</p>
    </div></div></details>
  </aside>;
}
