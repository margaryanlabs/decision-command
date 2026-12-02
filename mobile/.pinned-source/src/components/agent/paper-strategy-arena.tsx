import { useMemo, useState } from "react";
import { Activity, ArrowUpRight, BadgeCheck, ChartNoAxesCombined, FlaskConical, Gauge, Scale, ShieldAlert } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {planPaperTrials,type PaperTrialStrategy} from "@/domain/paper-controlled-trials";
import {diagnosePaperEvidence,paperPassiveReference} from "@/domain/paper-evidence-integrity";
import {
  incrementalPaperCostStress, paperArenaStats, sharedPaperEquitySeries, matchedPaperWindow,
  type PaperArenaRun,
} from "@/domain/paper-strategy-comparison";

const COLORS=["var(--paper-line)","var(--paper-line-alt)","var(--paper-brand)"] as const;
const dollars=(n: number|null)=>n===null||!Number.isFinite(n)?"—":
  new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const pct=(n:number|null)=>n===null||!Number.isFinite(n)?"—":(n>0?"+":"")+n.toFixed(2)+"%";
const strategyLabel=(s:string)=>s==="MOMENTUM"?"Velocity / Momentum":s==="MEAN_REVERSION"?"Mean Return":s==="BREAKOUT"?"Breakout Radar":s.replaceAll("_"," ");
const timeLabel=(at:number)=>new Date(at).toLocaleString("en-GB",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"UTC"});

export function PaperStrategyArena({
  runs,selectedId,onSelect,ru,now,onStartTrial,trialBusy=false,
}: {
  runs: PaperArenaRun[];
  selectedId: string;
  onSelect: (id:string)=>void;
  ru: boolean;
  now: number;
  onStartTrial?: (target:{symbol:string;strategy:PaperTrialStrategy;initial:number})=>void;
  trialBusy?:boolean;
}) {
  const [extraBps,setExtraBps]=useState(15);
  const selected=runs.find(run=>run.id===selectedId)??runs[0]??null;
  const cohort=useMemo(()=>{
    if(!selected)return [];
    return [selected,...runs.filter(r=>r.id!==selected.id&&r.symbol===selected.symbol)]
      .slice(0,3);
  },[runs,selected]);
  const aligned=useMemo(()=>sharedPaperEquitySeries(cohort),[cohort]);
  const matched=useMemo(()=>matchedPaperWindow(cohort),[cohort]);
  const trialPlan=useMemo(()=>planPaperTrials(runs,selectedId,now),[runs,selectedId,now]);
  const stress=selected?incrementalPaperCostStress(selected,now,extraBps):null;
  const stats=selected?paperArenaStats(selected,now):null;
  const integrity=useMemo(()=>selected?diagnosePaperEvidence(selected,now):null,[selected,now]);
  const benchmark=useMemo(()=>selected?paperPassiveReference(selected,now):null,[selected,now]);
  const decisions=useMemo(()=>{
    const rows=selected?.marks??[];
    const counts={BUY:0,CLOSE:0,WAIT:0,BLOCKED:0};
    for(const mark of rows) if(mark.decision in counts) counts[mark.decision as keyof typeof counts]++;
    return counts;
  },[selected]);
  const anyFills=(selected?.fills.length??0)>0;
  return <section id="veto-strategy-arena" className="space-y-4 scroll-mt-24">
    <header className="relative overflow-hidden rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)] px-5 py-6 sm:px-7">
      
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-[color:var(--paper-secondary)]"><FlaskConical size={16}/>VETO / STRATEGY ARENA / 02</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-.055em] text-[color:var(--paper-ink)] sm:text-[2rem]">{ru?"Соревнование стратегий. Без иллюзий.":"Strategy research. Not a leaderboard of luck."}</h2>
          <p className="mt-2 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
            "Сравниваем записанные серверные наблюдения и проверяем чувствительность к расходам. Разные стартовые даты, размеры счетов и небольшие выборки не считаем доказанной доходностью.":
            "Compare recorded server observations and stress execution costs. Different launch dates, account sizes and tiny samples do not establish a trading edge."}</p>
        </div>
        <div className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[.035] px-3 text-[10px] font-bold tracking-widest text-[color:var(--paper-secondary)]"><BadgeCheck size={15}/> OWNER VERIFIED RPC</div>
      </div>
      <div className="relative mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {runs.length===0?<div className="col-span-full rounded-xl border border-white/10 bg-[var(--paper-inset)] p-5 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?"Создай и запусти виртуального агента выше — появятся его настоящие серверные наблюдения.":"Start a server paper agent above to collect genuine marks for comparison."}</div>:
          runs.slice(0,9).map(run=>{
            const st=paperArenaStats(run,now),active=selected?.id===run.id;
            return <button key={run.id} type="button" aria-pressed={active} onClick={()=>onSelect(run.id)}
              className={"min-w-0 rounded-2xl border p-4 text-left transition hover:border-[#aaaaaa]/60 "+(active?"border-[var(--paper-accent-border)]/60 bg-[var(--paper-accent-muted)] shadow-[inset_0_1px_0_rgba(255,255,255,.06)]":"border-white/[.08] bg-[var(--paper-panel)]")}>
              <div className="flex items-center justify-between gap-2">
                <b className="text-sm font-semibold text-[color:var(--paper-ink)]">{run.symbol}<span className="ml-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">/ PAPER</span></b>
                <span className={"inline-flex items-center gap-1.5 text-[10px] font-semibold "+(st.fresh&&run.status==="RUNNING"?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-warning)]")}><i className={"size-1.5 rounded-full "+(st.fresh&&run.status==="RUNNING"?"bg-emerald-300":"bg-amber-300")}/>{run.status==="RUNNING"&&!st.fresh?"STALE":run.status}</span>
              </div>
              <p className="mt-2 text-[11px] text-[color:var(--paper-secondary)]">{strategyLabel(run.strategy)}</p>
              <div className="mt-4 flex items-end justify-between gap-2"><div>
                <span className="text-[10px] uppercase tracking-wide text-[color:var(--paper-secondary)]">{ru?"Доходность от старта":"Return since start"}</span>
                <strong className={"mt-1 block font-mono text-xl tracking-tight "+(st.returnPct===null?"text-[color:var(--paper-ink)]":st.returnPct>=0?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-negative)]")}>{pct(st.returnPct)}</strong>
              </div><ArrowUpRight size={18} className={active?"text-[color:var(--paper-secondary)]":"text-[color:var(--paper-secondary)]"}/></div>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[.065] pt-3 text-[10px] text-[color:var(--paper-secondary)]"><span>{st.closed} {ru?"закрытий":"closes"}</span><span>{st.samples} {ru?"наблюдений":"marks"}</span><span>{st.fresh?"MARK RECENT":"UNVERIFIED"}</span></div>
            </button>;
          })}
      </div>
    </header>

    <section id="veto-controlled-paper-trials" className="rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[.18em] text-[color:var(--paper-brand)]">EXPERIMENT DESK / 03 PROTOCOLS</p>
          <h3 className="mt-2 text-xl font-semibold tracking-tight text-[color:var(--paper-ink)]">{ru?"Контрольный эксперимент на одном рынке":"Run controlled strategy trials"}</h3>
          <p className="mt-2 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
            "Текущий агент остаётся без изменений. Новую стратегию можно включить отдельно, с таким же начальным виртуальным капиталом. Только свежие будущие наблюдения — никакой подстановки истории.":
            "Keep the current agent untouched. Explicitly launch a second protocol on the same asset with the same initial virtual capital. Future observations only; no backfilled history."}</p>
        </div>
        <span className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 py-2 font-mono text-xs text-[color:var(--paper-ink)]">
          {trialPlan.activeCount}/3 {ru?"активных агентов":"active agents"}
        </span>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {trialPlan.plans.map((trial,i)=>{
          const label=strategyLabel(trial.strategy);
          const allowed=trial.allowed&&!trialBusy&&Boolean(onStartTrial);
          const statusLabel:Record<typeof trial.status,string>={
            BASELINE:ru?"БАЗОВЫЙ АГЕНТ":"BASELINE",
            RUNNING:ru?"УЖЕ РАБОТАЕТ":"ALREADY RUNNING",
            AVAILABLE:ru?"ГОТОВ К ЗАПУСКУ":"READY TO START",
            RESUME:ru?"ПРИОСТАНОВЛЕН":"PAUSED",
            HALTED:ru?"ЗАБЛОКИРОВАН РИСКОМ":"RISK HALTED",
            MISMATCHED_CAPITAL:ru?"НЕСОПОСТАВИМЫЙ КАПИТАЛ":"MISMATCHED CAPITAL",
            MAX_ACTIVE:ru?"ЛИМИТ 3 АГЕНТА":"MAX 3 ACTIVE",
            NO_FRESH_BASELINE:ru?"НЕТ СВЕЖЕЙ БАЗЫ":"BASELINE STALE",
            NO_BASELINE:ru?"НУЖЕН БАЗОВЫЙ АГЕНТ":"BASELINE REQUIRED",
          };
          return <div key={trial.strategy} className="min-w-0 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
            <div className="flex items-center justify-between"><span className="font-mono text-[10px] text-[color:var(--paper-secondary)]">0{i+1} / {trial.symbol||"PAPER"}</span>
              <span className="font-mono text-[10px] text-[color:var(--paper-secondary)]">{statusLabel[trial.status]}</span>
            </div>
            <h4 className="mt-3 text-sm font-semibold text-[color:var(--paper-ink)]">{label}</h4>
            <p className="mt-2 font-mono text-xs text-[color:var(--paper-secondary)]">{trial.initial>0?dollars(trial.initial):"—"} {ru?"стартовый Paper":"initial paper"}</p>
            <button type="button" disabled={!allowed}
              onClick={()=>onStartTrial?.({symbol:trial.symbol,strategy:trial.strategy,initial:trial.initial})}
              className={"mt-4 min-h-11 w-full rounded-xl border px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-55 "+
                (allowed?"border-[var(--paper-accent-border)] bg-[var(--paper-accent-muted)] text-[color:var(--paper-ink)] hover:brightness-110":
                "border-[var(--paper-border)] bg-[var(--paper-panel)] text-[color:var(--paper-secondary)]")}>
              {trial.status==="RESUME"?(ru?"Продолжить эксперимент":"Resume protocol"):
                trial.status==="AVAILABLE"?(ru?"Запустить эксперимент":"Start trial"):statusLabel[trial.status]}
            </button>
          </div>;
        })}
      </div>
      <p className="mt-4 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{ru?
        "Доходность между стратегиями сравнивается только по общим минутам, а не по разным датам старта. Даже идентичные результаты двух аккаунтов не подтверждают независимого торгового преимущества — они могут возникнуть из одной детерминированной модели.":
        "Returns are compared only on shared observed minutes, not different launch dates. Matching results across accounts may come from the same deterministic model; this is not independent evidence of edge."}</p>
    </section>
    <section id="veto-paper-matched-scorecard" className="rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="text-sm font-semibold text-[color:var(--paper-ink)]">{ru?"Одинаковые минуты · сравнимые показатели":"Matched-minute evidence scoreboard"}</h3>
          <p className="mt-2 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{ru?
            "Не рейтинг прибыли. Только сохранённые минуты с одновременными данными одного актива. Минимум 30 общих минут; доходность в процентах от первого общего снимка.":
            "Not a profit leaderboard. Same-asset, simultaneous server marks only, minimum 30 contiguous minutes. Returns normalized to the first shared observation."}</p>
        </div>
        <span className="font-mono text-[10px] text-[color:var(--paper-secondary)]">{matched.commonMinutes} COMMON MINUTES</span>
      </div>
      {matched.eligible?<div className="mt-5 overflow-x-auto"><table className="w-full min-w-[510px] text-left text-xs">
        <thead className="text-[color:var(--paper-secondary)]"><tr className="border-b border-[var(--paper-border)]">
          <th className="py-3 pr-3">PROTOCOL</th><th className="py-3 pr-3">RETURN / MATCHED WINDOW</th>
          <th className="py-3 pr-3">MAX DRAWDOWN / MATCHED WINDOW</th></tr></thead>
        <tbody>{matched.readouts.map(row=><tr key={row.id} className="border-b border-[var(--paper-border)] font-mono">
          <td className="py-3 pr-3 text-[color:var(--paper-ink)]">{strategyLabel(row.strategy)}</td>
          <td className={"py-3 pr-3 "+(row.commonReturnPct>=0?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-negative)]")}>{pct(row.commonReturnPct)}</td>
          <td className="py-3 pr-3 text-[color:var(--paper-warning)]">{row.commonMaxDrawdownPct.toFixed(2)}%</td>
        </tr>)}</tbody>
      </table></div>:<p className="mt-4 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
        "Сравнение пока закрыто: "+matched.reason.replaceAll("_"," ")+". Дождитесь новых совпадающих серверных наблюдений.":
        "Insufficient comparable observations: "+matched.reason.replaceAll("_"," ")+". This panel never creates missing samples."}</p>}
    </section>

    <section id="veto-paper-evidence-truth" className="grid min-w-0 gap-4 xl:grid-cols-[minmax(300px,.83fr)_minmax(0,1.5fr)]">
      <div className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-xs font-bold tracking-wide text-[color:var(--paper-ink)]"><ShieldAlert size={17} className="text-[color:var(--paper-brand)]"/> SOURCE EVIDENCE / 04</h3>
          <span className={"rounded-lg border px-2.5 py-1.5 font-mono text-[10px] "+
            (integrity?.status==="OBSERVED"?"border-emerald-300/20 text-[color:var(--paper-positive)]":
              "border-[var(--paper-border)] text-[color:var(--paper-warning)]")}>
            {integrity?.status.replaceAll("_"," ")??"NO AGENT"}
          </span>
        </div>
        <p className="mt-3 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?
          "Проверка подлинности сохранённого потока: целые минуты, пропуски, дубликаты, запаздывание. 240 точек — предел снимка, а не вся история счёта.":
          "Recorded-source quality: missing minutes, duplicates, malformed or late marks. Up to 240 points per snapshot — not lifetime account history."}</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          {([
            [ru?"Наблюдений":"Recorded marks",integrity?String(integrity.observedMinutes):"—"],
            [ru?"Покрытие":"Coverage",integrity?.coveragePct===null||!integrity?"—":integrity.coveragePct.toFixed(1)+"%"],
            [ru?"Минут пропущено":"Missing minutes",integrity?String(integrity.missingMinutes):"—"],
            [ru?"Конфликты / ошибки":"Duplicates / invalid",integrity?integrity.duplicateMinutes+" / "+integrity.invalidMarks:"—"],
          ] as const).map(([label,value])=><div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3" key={label}>
            <p className="text-[10px] text-[color:var(--paper-secondary)]">{label}</p>
            <b className="mt-1 block font-mono text-lg text-[color:var(--paper-ink)]">{value}</b>
          </div>)}
        </div>
        <p className="mt-4 text-[10px] leading-5 text-[color:var(--paper-secondary)]">
          {integrity?.lastMarkAt?
            (ru?"Последняя сохранённая минута: ":"Last recorded minute: ")+timeLabel(integrity.lastMarkAt):
            (ru?"Серверных снимков ещё нет.":"No stored minute observations yet.")}
          {integrity?.sampleCapped?" · 240-MARK RETENTION CAP":""}
        </p>
      </div>
      <div className="min-w-0 overflow-hidden rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)]">
        <div className="flex flex-wrap items-start justify-between gap-3 p-5 sm:px-6">
          <div className="max-w-xl">
            <h3 className="flex items-center gap-2 text-xs font-bold tracking-wide text-[color:var(--paper-ink)]"><ChartNoAxesCombined size={17} className="text-[color:var(--paper-brand)]"/> MARKET BASELINE / 05</h3>
            <p className="mt-3 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?
              "Что показал агент против гипотетической пассивной покупки того же актива: 19% капитала, остальное — наличные, 10 bps комиссии + 5 bps проскальзывания на вход и выход. Показываем только один и тот же записанный период; это НЕ реальные сделки и НЕ доказательство преимущества.":
              "Recorded agent equity vs a hypothetical passive 19%-allocation hold in the same asset and observed period. Assumed 10 bps fee + 5 bps slippage EACH way; remaining 81% cash. No execution, funding, or proven edge."}</p>
          </div>
          {benchmark&&<span className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 py-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">{benchmark.minutes} OBSERVED MINUTES</span>}
        </div>
        {benchmark?<div className="px-4 pb-4 sm:px-6">
          <div className="mb-4 grid grid-cols-3 gap-2">
            {([
              ["PAPER AGENT",pct(benchmark.agentReturnPct)],
              ["19% HOLD REF.",pct(benchmark.passiveReturnPct)],
              ["DIFFERENCE",pct(benchmark.relativePctPoints)],
            ] as const).map(([title,value])=><div key={title} className="min-w-0 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3">
              <p className="text-[9px] tracking-wide text-[color:var(--paper-secondary)]">{title}</p>
              <b className="mt-1 block break-words font-mono text-base text-[color:var(--paper-ink)]">{value}</b>
            </div>)}
          </div>
          <div className="h-52 min-w-0 sm:h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={benchmark.rows} margin={{top:7,right:15,left:0,bottom:0}}>
                <CartesianGrid vertical={false} stroke="var(--paper-grid)" strokeDasharray="2 6"/>
                <XAxis dataKey="at" type="number" domain={["dataMin","dataMax"]} tickFormatter={v=>timeLabel(Number(v))}
                  tick={{fill:"var(--paper-axis)",fontSize:9}} axisLine={false} tickLine={false} minTickGap={48}/>
                <YAxis tickFormatter={v=>Number(v).toFixed(2)+"%"} tick={{fill:"var(--paper-axis)",fontSize:9}} axisLine={false} tickLine={false} width={60}/>
                <ReferenceLine y={0} stroke="var(--paper-axis)" strokeDasharray="3 4"/>
                <Tooltip contentStyle={{background:"var(--paper-panel-deep)",border:"1px solid var(--paper-border)",color:"var(--paper-ink)",borderRadius:12}}
                  labelFormatter={v=>timeLabel(Number(v))} formatter={(v,name)=>[pct(Number(v)),String(name)]}/>
                <Line name={ru?"Агент Paper":"Paper agent"} type="linear" dataKey="agent" dot={false} stroke="var(--paper-brand)" strokeWidth={2.2} isAnimationActive={false}/>
                <Line name={ru?"19% держать":"19% passive"} type="linear" dataKey="passive" dot={false} stroke="var(--paper-secondary)" strokeDasharray="5 4" strokeWidth={2} isAnimationActive={false}/>
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 text-[10px] leading-5 text-[color:var(--paper-secondary)]">
            {timeLabel(benchmark.firstAt)} — {timeLabel(benchmark.lastAt)} · {ru?
              "Контрфактическая ликвидация в каждой точке; нет funding/очереди/стакана. Нельзя трактовать разницу как альфу.":
              "Costed hypothetical liquidation at each mark; excludes funding, queue and L2 impact. Difference is not alpha."}
          </p>
        </div>:<div className="flex min-h-52 flex-col justify-center px-6 pb-6 text-[11px] leading-6 text-[color:var(--paper-secondary)]">
          {ru?"Для пассивного ориентира необходимо ≥30 последовательных проверенных серверных минут. Неполные данные не дополняются автоматически.":
            "Need at least 30 consecutive valid observed server minutes. No synthetic or interpolated benchmark."}
        </div>}
      </div>
    </section>

    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,.8fr)]">
      <div className="min-w-0 overflow-hidden rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[.06] p-5">
          <div><h3 className="flex items-center gap-2 text-sm font-semibold text-[color:var(--paper-ink)]"><ChartNoAxesCombined size={17} className="text-[color:var(--paper-secondary)]"/>{ru?"Сравнение капитала":"Comparable equity curves"}</h3>
            <p className="mt-2 max-w-xl text-[11px] leading-5 text-[color:var(--paper-secondary)]">{ru?
              "Только одинаковый актив и совпадающие минуты наблюдения. Каждая кривая начинается с 0% на первом общем снимке. Без придуманной истории и интерполяции.":
              "Same asset and identical observed UTC minutes only. Each curve starts at 0% on the first shared mark; no fabricated bars or interpolation."}</p></div>
          <span className="rounded-lg border border-[#888888]/25 bg-[#888888]/[.06] px-3 py-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">{cohort.length} AGENTS · {aligned.length} COMMON MARKS</span>
        </div>
        {aligned.length>=3?<div className="h-[320px] min-w-0 p-4 sm:h-[370px] sm:p-6">
          <ResponsiveContainer width="100%" height="100%"><LineChart data={aligned} margin={{top:10,right:22,left:0,bottom:3}}>
            <CartesianGrid vertical={false} stroke="var(--paper-grid)" strokeDasharray="2 6" opacity={.46}/>
            <XAxis dataKey="at" type="number" scale="time" domain={["dataMin","dataMax"]} tickFormatter={v=>timeLabel(Number(v))} tick={{fill:"var(--paper-axis)",fontSize:10}} tickLine={false} axisLine={false} minTickGap={48}/>
            <YAxis tickFormatter={v=>Number(v).toFixed(1)+"%"} tick={{fill:"var(--paper-axis)",fontSize:10}} tickLine={false} axisLine={false} width={55} domain={["auto","auto"]}/>
            <Tooltip labelFormatter={v=>timeLabel(Number(v))} formatter={(v,name)=>[pct(Number(v)),String(name)]}
              contentStyle={{background:"var(--paper-panel-deep)",border:"1px solid var(--paper-border)",borderRadius:14,color:"var(--paper-ink)"}}/>
            <Legend wrapperStyle={{fontSize:11,color:"#cccccc"}}/>
            <ReferenceLine y={0} stroke="var(--paper-axis)" strokeDasharray="3 5" opacity={.75}/>
            {cohort.map((run,i)=><Line key={run.id} name={run.symbol+" "+strategyLabel(run.strategy)} type="linear" dataKey={run.id}
              stroke={COLORS[i]!} strokeWidth={2.5} dot={false} isAnimationActive={false}/>)}
          </LineChart></ResponsiveContainer>
        </div>:<div className="flex h-72 flex-col items-center justify-center gap-3 p-6 text-center">
          <Activity size={27} className="text-[color:var(--paper-secondary)]"/>
          <h4 className="text-sm font-semibold text-[color:var(--paper-secondary)]">{ru?"Пока нет честного пересечения наблюдений":"Not enough shared observations yet"}</h4>
          <p className="max-w-md text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
            "Чтобы сравнить стратегии, запусти ещё одного агента на том же активе. График появится после минимум трёх общих серверных минут.":
            "Run a second strategy on the same asset. At least three identical server-observed minutes are required."}</p>
        </div>}
      </div>

      <div className="min-w-0 rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-semibold text-[color:var(--paper-ink)]"><Scale size={18} className="text-[color:var(--paper-secondary)]"/>VETO / REALISM LAB</span>
          <span className="rounded-lg border border-amber-300/20 bg-amber-300/[.05] px-2 py-1 font-mono text-[10px] text-[color:var(--paper-warning)]">WHAT-IF</span>
        </div>
        <p className="mt-3 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?
          "Насколько хуже был бы текущий виртуальный результат при дополнительных торговых издержках? Это чувствительность уже записанных сделок, а не повторная симуляция решений агента.":
          "How sensitive is the recorded paper balance to extra trading costs? Static fill sensitivity only; agent decisions are not replayed."}</p>
        <div className="mt-6 rounded-2xl border border-white/[.07] bg-[var(--paper-inset)] p-4">
          <div className="flex items-center justify-between gap-2 text-[11px]"><span className="text-[color:var(--paper-secondary)]">{ru?"Дополнительные расходы на сделку":"Added adverse cost per fill"}</span><b className="font-mono text-[color:var(--paper-secondary)]">+{extraBps} bps</b></div>
          <div role="group" aria-label={ru?"Дополнительные торговые издержки":"Additional trading costs"} className="mt-4 grid grid-cols-4 gap-2">{[0,5,15,30].map(n=><button type="button" key={n} onClick={()=>setExtraBps(n)} aria-pressed={n===extraBps}
            className={"min-h-10 rounded-lg border px-2 font-mono text-xs "+(n===extraBps?"border-[#aaaaaa]/45 bg-[var(--paper-raised)] text-[color:var(--paper-ink)]":"border-white/[.08] text-[color:var(--paper-secondary)] hover:bg-white/[.04]")}>{n} bps</button>)}</div>
          <p className="mt-4 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{ru?
            "Сверх уже включённых в исходные сделки 10 bps комиссии и 5 bps модельного проскальзывания.":
            "Added to the baseline model of 10 bps fees and 5 bps adverse slippage."}</p>
        </div>
        {stress&&selected?<div className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-4 text-xs text-[color:var(--paper-secondary)]"><span>{ru?"Исходный капитал сейчас":"Current paper equity"}</span><span className="font-mono text-[color:var(--paper-ink)]">{dollars(stress.base)}</span></div>
          <div className="flex items-center justify-between gap-4 text-xs text-[color:var(--paper-secondary)]"><span>{ru?"Дополнительные издержки":"Additional cost estimate"}</span><span className="font-mono text-[color:var(--paper-negative)]">−{dollars(stress.extra)}</span></div>
          <div className="h-px bg-white/[.09]"/>
          <div className="flex items-end justify-between gap-3"><span className="text-xs text-[color:var(--paper-secondary)]">{ru?"Баланс при стресс-сценарии":"Stressed equity"}</span><b className="font-mono text-[clamp(1.25rem,2vw,1.8rem)] text-[color:var(--paper-ink)]">{dollars(stress.stressed)}</b></div>
          <div className="rounded-xl border border-[#a78c76]/20 bg-[#a78c76]/[.065] p-3 text-[11px] leading-5 text-[color:var(--paper-warning)]">
            <ShieldAlert size={15} className="mr-2 inline"/>{!anyFills?(ru?"Записанных сделок пока нет, поэтому влияние дополнительных расходов равно нулю.":"No recorded fills yet; extra costs currently have no effect."):
              ru?"Оценка не учитывает изменение решений, размеров ордеров, funding, очередность и ликвидность стакана. Это НЕ прогноз реальной доходности.":"Not a forward projection. Ignores altered decisions, sizing, funding, queue position and order book liquidity."}</div>
        </div>:<div className="mt-5 flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl border border-white/[.07] bg-white/[.025] p-5 text-center">
          <Gauge size={23} className="text-[color:var(--paper-secondary)]"/><p className="text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?"Нужен свежий подтверждённый серверный P&L. Сценарии не рассчитываются по устаревшим котировкам.":"A fresh server mark is required. No what-if money numbers from stale marks."}</p></div>}
      </div>
    </div>

    <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1.35fr)_minmax(260px,.65fr)]">
      <div className="rounded-2xl border border-white/[.08] bg-[var(--paper-panel)] p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-[color:var(--paper-ink)]"><Activity size={16} className="text-[color:var(--paper-secondary)]"/>{ru?"Что делал агент":"What the agent actually did"}</h3>
        <p className="mt-2 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{ru?"Последние сохранённые минутные решения выбранного эксперимента. WAIT — тоже результат проверки, а не ошибка интерфейса.":"Counts from the selected run's retained minute decisions. WAIT is an explicit action, not a UI failure."}</p>
        <div className="mt-4 grid grid-cols-4 gap-2">{(["WAIT","BUY","CLOSE","BLOCKED"] as const).map(key=><div key={key} className="rounded-xl border border-white/[.065] bg-[var(--paper-inset)] p-3">
          <p className="text-[9px] font-bold tracking-wide text-[color:var(--paper-secondary)]">{key}</p><b className={"mt-1 block font-mono text-xl "+(key==="BUY"?"text-[color:var(--paper-positive)]":key==="CLOSE"?"text-[color:var(--paper-negative)]":key==="BLOCKED"?"text-[color:var(--paper-warning)]":"text-[color:var(--paper-ink)]")}>{decisions[key]}</b></div>)}</div>
      </div>
      <div className="rounded-2xl border border-white/[.08] bg-[var(--paper-panel)] p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-[color:var(--paper-ink)]"><FlaskConical size={16} className="text-[color:var(--paper-secondary)]"/>{ru?"Качество выборки":"Sample quality"}</h3>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div><p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Выборка":"Samples"}</p><b className="mt-1 block font-mono text-xl">{stats?.samples??0}</b></div>
          <div><p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Закрытий":"Closes"}</p><b className="mt-1 block font-mono text-xl">{stats?.closed??0}</b></div>
          <div><p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Доля прибыльных":"Win rate"}</p><b className="mt-1 block font-mono text-xl">{stats?.winRate===null||stats===null?"—":stats.winRate.toFixed(0)+"%"}</b></div>
          <div><p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Просадка в выборке":"Sample drawdown"}</p><b className="mt-1 block font-mono text-xl">{stats?.drawdownPct===null||stats===null?"—":stats.drawdownPct.toFixed(2)+"%"}</b></div>
        </div>
        <p className="mt-4 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{ru?"Просадка рассчитана только на сохранённых наблюдениях (до 240). Не полная история стратегии.":"Drawdown covers retained observations (up to 240), not a verified lifetime record."}</p>
      </div>
    </div>
  </section>;
}
