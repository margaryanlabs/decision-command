import { createFileRoute } from "@tanstack/react-router";
import { BrainCircuit, Crosshair, Eye, ListTodo, Network, Plus, Radar, RefreshCw, ShieldAlert, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Panel, Stat, SurfaceState, Tag } from "@/components/shared/primitives";
import { useI18n } from "@/lib/i18n";
import { useFioInvestigation, useFioWorkspace } from "@/data/intelligence/use-fio-workspace";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";

export const Route=createFileRoute("/_shell/fio")({
  component:FioPage,
  head:()=>({meta:[{title:"VETO FIO — Financial Intelligence Officer"}]}),
});

type Tone="neutral"|"pos"|"neg"|"warn"|"info"|"ai";
const pct=(v:number|null|undefined)=>v==null?"—":`${(Number(v)*100).toFixed(0)}%`;
const requirementTone=(s:string):Tone=>s==="SATISFIED"?"pos":s==="BLOCKED"?"neg":"warn";
const hypothesisTone=(s:string):Tone=>s==="SUPPORTED"?"pos":s==="REJECTED"?"neg":s==="CONTESTED"||s==="WEAKENING"?"warn":"info";
const warningTone=(s:string|null|undefined):Tone=>s==="PRE_CRISIS"||s==="EVENT"?"neg":s==="BUILDING_PRESSURE"||s==="ANOMALY"?"warn":s==="WATCH"?"info":"neutral";
const impactTone=(s:string|null|undefined):Tone=>s==="VETO"||s==="EXIT"?"neg":s==="REDUCE"||s==="WAIT"?"warn":s==="RECONSIDER"||s==="LOWER_CONFIDENCE"?"info":"neutral";
const disagreementTone=(s:string|null|undefined):Tone=>s==="CRITICAL"?"neg":s==="HIGH"?"warn":s==="MODERATE"?"info":"neutral";
const leadTone=(severity:number):Tone=>severity>=.8?"neg":severity>=.6?"warn":severity>=.4?"info":"neutral";
const independenceTone=(s:string|null|undefined):Tone=>s==="DIVERSE"?"pos":s==="CORRELATED"||s==="SINGLE_LINEAGE"?"warn":s==="NO_EVIDENCE"?"neg":"neutral";
const collectionTone=(s:string):Tone=>s==="SATISFIED"?"pos":s==="BLOCKED"?"neg":"warn";
const requirementLabel=(s:string,ru:boolean)=>s==="SATISFIED"?(ru?"Подтверждено":"Verified"):s==="BLOCKED"?(ru?"Нужен источник":"Source needed"):(ru?"Собираем":"Collecting");
const warningLabel=(s:string|null|undefined,ru:boolean)=>{
 const key=(s??"AWAITING").toUpperCase();
 if(key==="PRE_CRISIS") return ru?"Предкризисный риск":"Pre-crisis risk";
 if(key==="EVENT") return ru?"Событийный риск":"Event risk";
 if(key==="BUILDING_PRESSURE") return ru?"Давление растёт":"Pressure building";
 if(key==="ANOMALY") return ru?"Аномалия":"Anomaly";
 if(key==="WATCH") return ru?"Наблюдаем":"Watching";
 return ru?"Собираем данные":"Collecting";
};
const impactLabel=(s:string|null|undefined,ru:boolean)=>{
 const key=(s??"").toUpperCase();
 if(key==="VETO") return ru?"Блокировать":"Veto";
 if(key==="EXIT") return ru?"Выход":"Exit";
 if(key==="REDUCE") return ru?"Снизить риск":"Reduce risk";
 if(key==="WAIT") return ru?"Подождать":"Wait";
 if(key==="RECONSIDER") return ru?"Пересмотреть":"Reconsider";
 if(key==="LOWER_CONFIDENCE") return ru?"Снизить уверенность":"Lower confidence";
 return ru?"Без изменения":"No change";
};
const independenceLabel=(s:string|null|undefined,ru:boolean)=>{
 const key=(s??"").toUpperCase();
 if(key==="DIVERSE") return ru?"Независимые источники":"Independent sources";
 if(key==="CORRELATED") return ru?"Источники связаны":"Sources correlated";
 if(key==="SINGLE_LINEAGE") return ru?"Одна линия источника":"Single source lineage";
 if(key==="NO_EVIDENCE") return ru?"Нет подтверждённых источников":"No verified sources";
 return ru?"Проверяем источники":"Checking sources";
};
const priorityLabel=(value:string,ru:boolean)=>{
 const key=value.toUpperCase();
 if(key==="CAPITAL_PRESERVATION") return ru?"Защита капитала":"Capital preservation";
 if(key==="ASYMMETRIC_OPPORTUNITY") return ru?"Асимметричная возможность":"Asymmetric opportunity";
 if(key==="REGIME_CHANGE") return ru?"Смена режима":"Regime change";
 if(key==="THESIS_BREAK") return ru?"Проверка тезиса на слом":"Thesis break";
 if(key==="UNKNOWN_UNKNOWN") return ru?"Поиск неизвестного риска":"Unknown risk search";
 return value.replaceAll("_"," ");
};

function FioPage(){
  const { locale } = useI18n();
  const ru = locale === "ru";
  const{rows,status,error,creating,createMission,refresh}=useFioWorkspace();
  const[selected,setSelected]=useState<string|null>(null);
  const[showCreate,setShowCreate]=useState(false);
  const[target,setTarget]=useState("BTC");
  const[objective,setObjective]=useState(ru?"Найди смену режима или скрытый риск, который рынок недооценивает.":"Find the regime change or hidden risk the market is underpricing.");
  const[horizon,setHorizon]=useState<"1h"|"4h"|"24h"|"7d"|"30d">("24h");
  const[priority,setPriority]=useState<"CAPITAL_PRESERVATION"|"ASYMMETRIC_OPPORTUNITY"|"REGIME_CHANGE"|"THESIS_BREAK"|"UNKNOWN_UNKNOWN">("CAPITAL_PRESERVATION");
  const[thesis,setThesis]=useState("");
  const[createError,setCreateError]=useState<string|null>(null);
  const investigation=useFioInvestigation(selected);

  useEffect(()=>{
    if(!rows.length){setSelected(null);return;}
    if(!selected||!rows.some(row=>row.mission_id===selected))setSelected(rows[0]?.mission_id ?? null);
  },[rows,selected]);

  const current=useMemo(()=>rows.find(row=>row.mission_id===selected)??null,[rows,selected]);
  const data=investigation.data;
  const assessment=data?.assessment??null;
  const independence=data?.source_independence??null;
  const assessmentMap=useMemo(()=>new Map((assessment?.hypothesis_assessments??[]).map(row=>[row.hypothesis_id,row])),[assessment]);
  const blocked=(data?.requirements??[]).filter(row=>row.status==="BLOCKED").length;
  const open=(data?.requirements??[]).filter(row=>row.status==="OPEN").length;
  const satisfied=(data?.requirements??[]).filter(row=>row.status==="SATISFIED").length;
  const collectionOpen=(data?.collection_tasks??[]).filter(row=>row.state==="OPEN").length;
  const collectionBlocked=(data?.collection_tasks??[]).filter(row=>row.state==="BLOCKED").length;
  const assessedMissions=rows.filter(row=>row.generated_at).length;
  const failClosedMissions=rows.filter(row=>row.fail_closed).length;
  const elevatedMissions=rows.filter(row=>["PRE_CRISIS","EVENT","BUILDING_PRESSURE","ANOMALY"].includes(row.warning_state??"")).length;
  const coverageRows=rows.filter(row=>row.overall_coverage!=null);
  const meanCoverage=coverageRows.length
    ? coverageRows.reduce((sum,row)=>sum+Number(row.overall_coverage??0),0)/coverageRows.length
    : null;

  async function submitMission(){
    const cleanTarget=target.trim().toUpperCase();
    const cleanObjective=objective.trim();
    if(!cleanTarget||cleanObjective.length<8)return;
    setCreateError(null);
    try{
      const id=await createMission({target:cleanTarget,objective:cleanObjective,horizon,priority,...(thesis.trim() ? {userThesis:thesis.trim()} : {})});
      setSelected(id);setShowCreate(false);setThesis("");
    }catch(e){setCreateError(e instanceof Error?e.message:String(e));}
  }

  return <div className="veto-fio-workspace space-y-4">
    <section className="rounded-[1.7rem] border border-hairline bg-surface p-5 md:p-7">
      <div className="veto-eyebrow">VETO / FIO</div>
      <div className="mt-4 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="veto-section-title text-4xl font-semibold md:text-5xl">{ru ? "Что рынок может не замечать?" : "What could the market be missing?"}</h1>
          <p className="mt-3 max-w-4xl text-sm leading-6 text-muted-foreground">{ru ? "FIO собирает доказательства, спорит с исходной гипотезой и показывает, где информации ещё недостаточно. Сначала вывод — затем глубокая аналитика." : "FIO gathers evidence, challenges the starting thesis and shows where information is still insufficient. The conclusion comes first; deep analysis stays one layer below."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Tag tone={status==="LIVE"?"pos":status==="DEGRADED"?"warn":"info"}>{status==="LIVE"?(ru?"Готово":"Live"):status==="DEGRADED"?(ru?"Частично":"Partial"):(ru?"Подключается":"Connecting")}</Tag>
          <button onClick={()=>void refresh()} className="inline-flex items-center gap-2 rounded-lg border border-hairline px-3 py-2 text-xs font-semibold"><RefreshCw className="size-3.5"/>{ru?"Обновить":"Refresh"}</button>
          <button onClick={()=>setShowCreate(v=>!v)} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"><Plus className="size-3.5"/>{ru?"Новая миссия":"New mission"}</button>
        </div>
      </div>
    </section>

    <section className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
      <div className="rounded-2xl border border-hairline bg-[#030303] p-4">
        <div className="text-[9px] font-semibold uppercase tracking-[.16em] text-muted-foreground">{ru?"Активные миссии":"Active missions"}</div>
        <div className="mt-2 text-3xl font-semibold tracking-[-.05em]">{rows.length}</div>
        <div className="mt-1 text-[10px] text-muted-foreground">{assessedMissions} {ru?"оценено":"assessed"} · {Math.max(0,rows.length-assessedMissions)} {ru?"собирают данные":"collecting"}</div>
      </div>
      <div className="rounded-2xl border border-hairline bg-[#030303] p-4">
        <div className="text-[9px] font-semibold uppercase tracking-[.16em] text-muted-foreground">{ru?"Покрытие evidence":"Evidence coverage"}</div>
        <div className="mt-2 text-3xl font-semibold tracking-[-.05em]">{pct(meanCoverage)}</div>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-primary" style={{width:`${Math.max(0,Math.min(100,(meanCoverage??0)*100))}%`}}/></div>
      </div>
      <div className="rounded-2xl border border-hairline bg-[#030303] p-4">
        <div className="text-[9px] font-semibold uppercase tracking-[.16em] text-muted-foreground">{ru?"Риск-сигналы":"Risk signals"}</div>
        <div className="mt-2 text-3xl font-semibold tracking-[-.05em]">{elevatedMissions}</div>
        <div className="mt-1 text-[10px] text-muted-foreground">{ru?"миссии с повышенным вниманием":"missions requiring elevated attention"}</div>
      </div>
      <div className="rounded-2xl border border-hairline bg-[#030303] p-4">
        <div className="text-[9px] font-semibold uppercase tracking-[.16em] text-muted-foreground">{ru?"Защищённые миссии":"Protected missions"}</div>
        <div className={`mt-2 text-3xl font-semibold tracking-[-.05em] ${failClosedMissions?"text-warn":""}`}>{failClosedMissions}</div>
        <div className="mt-1 text-[10px] text-muted-foreground">{ru?"капитал не допускается без достаточных доказательств":"capital stays protected until evidence is sufficient"}</div>
      </div>
      <div className="rounded-2xl border border-hairline bg-[#030303] p-4">
        <div className="text-[9px] font-semibold uppercase tracking-[.16em] text-muted-foreground">{ru?"Роль FIO":"FIO scope"}</div>
        <div className="mt-2"><Tag tone="pos">{ru?"АНАЛИЗ · БЕЗ ИСПОЛНЕНИЯ":"RESEARCH · NO EXECUTION"}</Tag></div>
        <div className="mt-2 text-[10px] leading-4 text-muted-foreground">{ru?"FIO может оспорить идею и изменить уровень доверия, но не отправляет сделки.":"FIO can challenge an idea and change confidence, but it never places trades."}</div>
      </div>
    </section>

    {showCreate?<Panel title={ru?"Новая intelligence-миссия":"New intelligence mission"} action={<Crosshair className="size-4 text-primary"/>}>
      <div className="grid gap-3 lg:grid-cols-[130px_1fr_130px_220px]">
        <div><input list="fio-production-assets" value={target} onChange={e=>setTarget(e.target.value)} placeholder="BTC" className="w-full rounded-lg border border-hairline bg-transparent px-3 py-2 text-sm"/><datalist id="fio-production-assets">{PRODUCTION_DECISION_SYMBOLS.map(symbol=><option key={symbol} value={symbol}/>)}</datalist></div>
        <input value={objective} onChange={e=>setObjective(e.target.value)} placeholder={ru?"Что именно должен проверить FIO?":"What exactly should FIO investigate?"} className="rounded-lg border border-hairline bg-transparent px-3 py-2 text-sm"/>
        <select value={horizon} onChange={e=>setHorizon(e.target.value as typeof horizon)} className="rounded-lg border border-hairline bg-[#09090b] px-3 py-2 text-sm"><option value="1h">1h</option><option value="4h">4h</option><option value="24h">24h</option><option value="7d">7d</option><option value="30d">30d</option></select>
        <select value={priority} onChange={e=>setPriority(e.target.value as typeof priority)} className="rounded-lg border border-hairline bg-[#09090b] px-3 py-2 text-xs"><option value="CAPITAL_PRESERVATION">{priorityLabel("CAPITAL_PRESERVATION",ru)}</option><option value="ASYMMETRIC_OPPORTUNITY">{priorityLabel("ASYMMETRIC_OPPORTUNITY",ru)}</option><option value="REGIME_CHANGE">{priorityLabel("REGIME_CHANGE",ru)}</option><option value="THESIS_BREAK">{priorityLabel("THESIS_BREAK",ru)}</option><option value="UNKNOWN_UNKNOWN">{priorityLabel("UNKNOWN_UNKNOWN",ru)}</option></select>
      </div>
      <textarea value={thesis} onChange={e=>setThesis(e.target.value)} placeholder={ru?"Необязательный тезис, который FIO должен попытаться опровергнуть. Например: рост BTC — это устойчивый spot-спрос.":"Optional thesis to attack, not confirm. Example: BTC rise is structural spot demand."} className="mt-3 min-h-20 w-full rounded-lg border border-hairline bg-transparent px-3 py-2 text-sm outline-none"/>
      {createError?<div className="mt-3 rounded-xl border border-warn/20 bg-warn/[.035] p-3"><div className="text-xs font-semibold">{ru?"Не удалось создать intelligence-миссию":"Could not create the intelligence mission"}</div><p className="mt-1 text-[11px] leading-5 text-muted-foreground">{ru?"Проверьте актив и формулировку задачи, затем повторите. Миссия не была создана, и это никак не влияет на решения или исполнение.":"Check the asset and objective, then try again. No mission was created, and no decision or execution state was changed."}</p><details className="workspace-disclosure mt-3"><summary>{ru?"Техническая диагностика":"Technical diagnostics"}</summary><pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-white/[.07] bg-black/30 p-3 text-[10px] leading-5 text-muted-foreground">{createError}</pre></details></div>:null}
      <button disabled={creating||!target.trim()||objective.trim().length<8} onClick={()=>void submitMission()} className="mt-3 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40">{creating?(ru?"Создаём миссию…":"Creating mission…"):(ru?"Запустить расследование":"Launch investigation")}</button>
    </Panel>:null}

    {error?<Panel title={ru?"FIO работает частично":"FIO is partially available"}><SurfaceState state="degraded" compact title={ru?"Часть intelligence workspace временно недоступна":"Part of the intelligence workspace is temporarily unavailable"} detail={ru?"Существующие миссии и опубликованные выводы остаются видимыми. Источник обновится автоматически после восстановления.":"Existing missions and published conclusions remain visible. The source will refresh automatically after recovery."}/></Panel>:null}

    <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
      <Panel title={ru?"Миссии":"Mission queue"} action={<Radar className="size-4 text-primary"/>} bodyClassName="p-2">
        {rows.length?<div className="space-y-2">{rows.map(row=><button key={row.mission_id} onClick={()=>setSelected(row.mission_id)} className={`w-full rounded-xl border p-3 text-left transition ${selected===row.mission_id?"border-primary/35 bg-primary/[.05]":"border-hairline hover:bg-white/[.02]"}`}><div className="flex items-start justify-between gap-2"><div className="text-sm font-semibold">{row.target}</div><Tag tone={warningTone(row.warning_state)}>{warningLabel(row.warning_state,ru)}</Tag></div><div className="mt-2 line-clamp-2 text-[11px] leading-5 text-muted-foreground">{row.objective}</div><div className="mt-2 flex flex-wrap gap-1 text-[9px] text-muted-foreground"><span>{row.horizon}</span><span>·</span><span>{priorityLabel(row.priority,ru)}</span>{row.decision_impact?<><span>·</span><span>{impactLabel(row.decision_impact,ru)}</span></>:null}</div><div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-primary/80" style={{width:`${Math.max(0,Math.min(100,(row.overall_coverage??0)*100))}%`}}/></div><div className="mt-1 text-[9px] text-muted-foreground">coverage {pct(row.overall_coverage)} · confidence {pct(row.confidence)}</div></button>)}</div>:<SurfaceState state="empty" compact title={ru?"Миссий пока нет":"No intelligence mission yet"} detail={ru?"Создайте миссию: актив, вопрос и горизонт. FIO сам соберёт структуру расследования.":"Create a mission with an asset, question and horizon. FIO will build the investigation structure."}/>}
      </Panel>

      <div className="min-w-0 space-y-4">
        {!current?<Panel><SurfaceState state="empty" title={ru?"Выберите миссию":"Select a mission"} detail={ru?"Слева выберите существующую миссию или создайте новую.":"Choose an existing mission on the left or create a new one."}/></Panel>:investigation.loading&&!data?<Panel><SurfaceState state="loading" title={ru?"Собираем intelligence state":"Restoring intelligence state"} detail={ru?"Подтягиваем последнее evidence и свежие оценки без очистки предыдущего вывода.":"Loading the latest evidence and fresh assessments without clearing the previous conclusion."}/></Panel>:investigation.error&&!data?<Panel><SurfaceState state="degraded" title={ru?"Расследование временно недоступно":"Investigation is temporarily unavailable"} detail={ru?"FIO сохранит миссию и обновит её, когда источник восстановится.":"FIO keeps the mission and will refresh it when the source recovers."}/></Panel>:data?<>
          <Panel title={`${data.mission.target} · Intelligence assessment`} action={<BrainCircuit className="size-4 text-primary"/>}>
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between"><div><div className="text-xl font-semibold">{data.mission.objective}</div><div className="mt-2 flex flex-wrap gap-2"><Tag tone="info">{data.mission.horizon}</Tag><Tag tone="neutral">{priorityLabel(data.mission.priority,ru)}</Tag>{assessment?<><Tag tone={warningTone(assessment.warning_state)}>{warningLabel(assessment.warning_state,ru)}</Tag><Tag tone={impactTone(assessment.decision_impact)}>{impactLabel(assessment.decision_impact,ru)}</Tag>{assessment.fail_closed?<Tag tone="warn">{ru?"КАПИТАЛ ЗАЩИЩЁН":"CAPITAL PROTECTED"}</Tag>:null}</>:<Tag tone="info">{ru?"СОБИРАЕМ ДАННЫЕ":"COLLECTING"}</Tag>}{independence?<Tag tone={independenceTone(independence.status)}>{independenceLabel(independence.status,ru)}</Tag>:null}</div>{data.mission.user_thesis?<div className="mt-3 rounded-lg border border-hairline p-3 text-xs"><span className="text-muted-foreground">{ru?"Проверяемый тезис:":"Thesis under attack:"}</span> {data.mission.user_thesis}</div>:null}</div></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-10"><Stat label={ru?"Покрытие":"Coverage"} value={pct(assessment?.overall_coverage)}/><Stat label={ru?"Уверенность":"Confidence"} value={pct(assessment?.confidence)}/><Stat label={ru?"Требования закрыты":"Requirements verified"} value={satisfied}/><Stat label={ru?"Требования открыты":"Requirements open"} value={open}/><Stat label={ru?"Нужен источник":"Source needed"} value={blocked} tone={blocked?"text-neg":undefined}/><Stat label={ru?"Сбор данных":"Collection open"} value={collectionOpen}/><Stat label={ru?"Сбор заблокирован":"Collection blocked"} value={collectionBlocked} tone={collectionBlocked?"text-neg":undefined}/><Stat label={ru?"Память evidence":"Evidence memory"} value={data.evidence_memory.length}/><Stat label={ru?"Независимые линии":"Independent lineages"} value={independence?.independent_lineages??"—"}/><Stat label={ru?"Независимость":"Independence"} value={pct(independence?.independence_score)}/></div>
            {assessment?.critical_findings?.length?<div className="mt-4 rounded-xl border border-hairline p-4"><div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{ru?"Критические выводы":"Critical findings"}</div><div className="mt-2 space-y-1 text-xs">{assessment.critical_findings.map((v,i)=><div key={`${v}-${i}`}>• {v}</div>)}</div></div>:null}
          </Panel>

          <details className="deep-evidence-disclosure fio-deep-analysis">
            <summary>
              <span>{ru?"Глубокое расследование":"Deep investigation"}</span>
              <small>{ru?"PIR, hypotheses, source lineage, red team и evidence memory":"PIR, hypotheses, source lineage, red team and evidence memory"}</small>
            </summary>
            <div className="deep-evidence-stack">
          <Panel title="Priority Intelligence Requirements" action={<Crosshair className="size-4 text-primary"/>}>
            <div className="grid gap-3 lg:grid-cols-2">{data.requirements.map(r=><div key={r.requirement_id} className={`rounded-xl border p-4 ${r.status==="BLOCKED"?"border-neg/25 bg-neg/[.025]":"border-hairline"}`}><div className="flex items-start justify-between gap-3"><div className="text-xs font-semibold leading-5">{r.question}</div><Tag tone={requirementTone(r.status)}>{requirementLabel(r.status,ru)}</Tag></div><div className="mt-2 text-[10px] leading-5 text-muted-foreground">{r.collection_note??"Collection state has not been evaluated yet."}</div><div className="mt-3 flex flex-wrap gap-1">{r.evidence_families.map(f=><Tag key={f} tone={r.observed_families.includes(f)?"pos":"neutral"}>{f}</Tag>)}</div><div className="mt-2 text-[9px] text-muted-foreground">fresh evidence {r.fresh_evidence_count} · materiality {Math.round(r.materiality*100)}%</div></div>)}</div>
            {blocked?<div className="mt-3 rounded-lg border border-neg/25 bg-neg/[.04] p-3 text-[10px] leading-5 text-neg"><TriangleAlert className="mr-2 inline size-3.5"/>{ru?"«Нужен источник» означает пробел в разведданных, а не медвежий сигнал.":"“Source needed” means an intelligence gap, not bearish evidence."}</div>:null}
          </Panel>

          <Panel title="Collection tasking · what the officer needs next" action={<ListTodo className="size-4 text-primary"/>}>
            {data.collection_tasks.length?<div className="grid gap-3 lg:grid-cols-2">{data.collection_tasks.map(task=><div key={task.task_key} className={`rounded-xl border p-4 ${task.state==="BLOCKED"?"border-neg/25 bg-neg/[.025]":task.state==="OPEN"?"border-warn/20 bg-warn/[.02]":"border-hairline"}`}><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex gap-2"><Tag tone={collectionTone(task.state)}>{task.state}</Tag><Tag tone="info">{task.task_kind.replaceAll("_"," ")}</Tag></div><Tag tone={leadTone(task.priority)}>P {Math.round(task.priority*100)}</Tag></div><div className="mt-3 text-sm font-semibold">{task.family}</div><div className="mt-1 text-xs leading-5">{task.objective}</div><div className="mt-2 text-[10px] leading-5 text-muted-foreground">{task.reason}</div><div className="mt-3 grid grid-cols-3 gap-2 text-[10px] text-muted-foreground"><div>Lineages<br/><span className="text-foreground">{task.current_independent_lineages}/{task.desired_independent_lineages}</span></div><div>Fresh evidence<br/><span className="text-foreground">{task.fresh_evidence_count}</span></div><div>Last evaluated<br/><span className="text-foreground">{new Date(task.last_evaluated_at).toLocaleTimeString()}</span></div></div></div>)}</div>:<p className="text-xs leading-5 text-muted-foreground">Collection tasking is awaiting the V158 database rollout or the next FIO v3 assessment cycle. Once active, OPEN means collect/freshen/corroborate, BLOCKED means add a real source, and SATISFIED means keep monitoring.</p>}
          </Panel>

          <Panel title="Source independence / corroboration" action={<Network className="size-4 text-info"/>}>
            {independence?<>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><Stat label="Status" value={<Tag tone={independenceTone(independence.status)}>{independence.status.replaceAll("_"," ")}</Tag>}/><Stat label="Nominal channels" value={independence.nominal_channels}/><Stat label="Independent lineages" value={independence.independent_lineages}/><Stat label="Effective lineages" value={independence.effective_lineages.toFixed(2)}/><Stat label="Max lineage share" value={pct(independence.max_lineage_share)}/></div>
              <div className="mt-4 rounded-xl border border-hairline p-4"><div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Upstream lineage map</div>{independence.lineage_counts.length?<div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">{independence.lineage_counts.map(row=><div key={row.lineage} className="rounded-lg border border-hairline px-3 py-2"><div className="truncate text-xs font-semibold">{row.lineage}</div><div className="mt-1 text-[10px] text-muted-foreground">{row.evidence_count} evidence record(s)</div></div>)}</div>:<div className="mt-2 text-xs text-muted-foreground">No fresh source lineage is available yet.</div>}</div>
              {independence.status==="CORRELATED"||independence.status==="SINGLE_LINEAGE"?<div className="mt-3 rounded-lg border border-warn/25 bg-warn/[.04] p-3 text-[10px] leading-5 text-warn"><TriangleAlert className="mr-2 inline size-3.5"/>Different publishers/providers may still be relaying the same upstream fact. FIO collapses those copies before hypothesis scoring; severe concentration can force WAIT even when nominal family coverage looks complete.</div>:<div className="mt-3 rounded-lg border border-pos/20 bg-pos/[.025] p-3 text-[10px] leading-5 text-pos">Independent upstream lineages are sufficiently diverse for the current evidence set. This is corroboration quality, not proof that the hypothesis is correct.</div>}
            </>:<div className="text-xs leading-5 text-muted-foreground">Source-independence audit is awaiting the V157 database rollout or the next FIO v3 assessment cycle. The core investigation remains available without it.</div>}
          </Panel>

          <Panel title="Competing hypotheses">
            <div className="grid gap-3 lg:grid-cols-2">{data.hypotheses.map(h=>{const a=assessmentMap.get(h.hypothesis_id);return <div key={h.hypothesis_id} className="rounded-xl border border-hairline p-4"><div className="flex items-start justify-between gap-3"><div className="text-sm font-semibold leading-5">{h.statement}</div><Tag tone={hypothesisTone(a?.status??h.status)}>{(a?.status??h.status).replaceAll("_"," ")}</Tag></div><div className="mt-3 grid grid-cols-4 gap-2 text-[10px] text-muted-foreground"><div>Posterior<br/><span className="text-foreground">{a?pct(a.posterior_score):"—"}</span></div><div>Coverage<br/><span className="text-foreground">{a?pct(a.evidence_coverage):"—"}</span></div><div>Support<br/><span className="text-foreground">{a?.supporting_evidence?.length??0}</span></div><div>Contradict<br/><span className="text-foreground">{a?.contradicting_evidence?.length??0}</span></div></div><details className="mt-3"><summary className="cursor-pointer text-[10px] text-muted-foreground">What should be true / false</summary><div className="mt-2 grid gap-2 text-[10px] leading-5 text-muted-foreground sm:grid-cols-2"><div><span className="font-semibold text-foreground">IF TRUE</span>{h.expected_if_true.map((x,i)=><div key={i}>• {x}</div>)}</div><div><span className="font-semibold text-foreground">IF FALSE</span>{h.expected_if_false.map((x,i)=><div key={i}>• {x}</div>)}</div></div></details></div>})}</div>
          </Panel>

          <div className="grid gap-4 xl:grid-cols-2">
            <Panel title="Intelligence leads" action={<Eye className="size-4 text-primary"/>}>
              {data.intelligence_leads.length?<div className="space-y-3">{data.intelligence_leads.map(l=><div key={l.lead_id} className="rounded-xl border border-hairline p-4"><div className="flex flex-wrap items-center justify-between gap-2"><Tag tone={leadTone(l.severity)}>SEV {Math.round(l.severity*100)}</Tag><div className="flex gap-2"><Tag tone="info">NOV {Math.round(l.novelty*100)}</Tag><Tag tone={impactTone(l.decision_impact)}>{l.decision_impact.replaceAll("_"," ")}</Tag></div></div><div className="mt-3 text-sm font-semibold">{l.title}</div><div className="mt-1 text-xs leading-5 text-muted-foreground">{l.rationale}</div><div className="mt-2 text-[9px] text-muted-foreground">{l.evidence_ids.length} evidence link(s) · {l.state}</div></div>)}</div>:<p className="text-xs text-muted-foreground">No material lead yet. Absence of a lead is not proof that no hidden risk exists.</p>}
            </Panel>
            <Panel title="Red Team Officer" action={<ShieldAlert className="size-4 text-warn"/>}>
              {data.red_team?<div className="rounded-xl border border-warn/20 bg-warn/[.025] p-4"><div className="flex flex-wrap items-center gap-2"><Tag tone={disagreementTone(data.red_team.disagreement_level)}>{data.red_team.disagreement_level} DISAGREEMENT</Tag><Tag tone="info">confidence {pct(data.red_team.confidence)}</Tag></div><div className="mt-3 text-sm leading-6">{data.red_team.challenge}</div>{data.red_team.strongest_counter_hypothesis?<div className="mt-3 text-[10px] text-muted-foreground">Strongest counter hypothesis: <span className="text-foreground">{data.red_team.strongest_counter_hypothesis}</span></div>:null}<div className="mt-1 text-[10px] text-muted-foreground">Contradictory evidence links: {data.red_team.contradictory_evidence_ids.length}</div></div>:assessment?.red_team_case?<div className="rounded-xl border border-hairline p-4 text-sm leading-6">{assessment.red_team_case}</div>:<p className="text-xs text-muted-foreground">Red-team coverage is not available yet.</p>}
            </Panel>
          </div>

          <Panel title="Unknown Unknown Hunter" action={<Radar className="size-4 text-ai"/>}>
            {data.unknown_unknown_leads.length?<div className="grid gap-3 lg:grid-cols-2">{data.unknown_unknown_leads.map(l=><div key={l.lead_id} className="rounded-xl border border-hairline p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex gap-2"><Tag tone={leadTone(l.severity)}>SEV {Math.round(l.severity*100)}</Tag><Tag tone="ai">SCORE {Math.round(l.score*100)}</Tag></div><Tag tone="neutral">{l.state}</Tag></div><div className="mt-3 space-y-1 text-xs leading-5">{l.reasons.map((r,i)=><div key={i}>• {r}</div>)}</div>{l.relationship_breaks.length?<div className="mt-3 rounded-lg border border-ai/20 bg-ai/[.025] p-3 text-[10px]"><span className="font-semibold">Relationship breaks:</span> {l.relationship_breaks.join(" · ")}</div>:null}<div className="mt-2 text-[9px] text-muted-foreground">families: {l.affected_families.join(", ")||"—"} · observed {new Date(l.observed_at).toLocaleString()}</div></div>)}</div>:<p className="text-xs text-muted-foreground">No persistent anomaly or relationship-break lead has crossed the research threshold.</p>}
          </Panel>

          <Panel title="Evidence memory · bounded last 40">
            {data.evidence_memory.length?<div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-xs"><thead><tr><th>Observed</th><th>Family</th><th>Source</th><th>Claim</th><th>Polarity</th><th>Confidence</th><th>Reliability</th><th>Links</th></tr></thead><tbody>{data.evidence_memory.map(e=><tr key={e.evidence_id} className="border-t border-hairline"><td className="p-3 text-[10px] text-muted-foreground">{new Date(e.observed_at).toLocaleString()}</td><td><Tag tone="info">{e.family}</Tag></td><td>{e.source}</td><td className="max-w-md p-3 text-[11px] leading-5">{e.claim}</td><td className={e.polarity<0?"text-neg":e.polarity>0?"text-pos":""}>{e.polarity.toFixed(2)}</td><td>{pct(e.confidence)}</td><td>{pct(e.reliability)}</td><td className="text-[10px] text-muted-foreground">+{e.supports.length} / −{e.contradicts.length}</td></tr>)}</tbody></table></div>:<p className="text-xs text-muted-foreground">Evidence has not been collected for this mission yet.</p>}
            <div className="mt-3 rounded-lg border border-hairline p-3 text-[10px] leading-5 text-muted-foreground">Evidence memory is bounded and decays through per-item half-life in the assessment engine. Source-lineage corroboration collapses duplicated upstream reporting before hypothesis scoring. Collection tasking tells the officer what to unblock, freshen or independently corroborate next. This workspace is owner-scoped and read-only. It has no automatic trade authority.</div>
          </Panel>
            </div>
          </details>
        </>:null}
      </div>
    </div>
  </div>;
}
