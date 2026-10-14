import {useMemo} from "react";
import {Activity,BarChart3,FlaskConical,ShieldAlert,ShieldCheck,Timer} from "lucide-react";
import {CartesianGrid,Line,LineChart,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {evaluatePaperValidation,type ValidationGateId,type ValidationVerdict} from "@/domain/paper-validation-verdict";
import {researchCostStress,type ResearchCohort} from "@/domain/paper-research-lab";

const usd=(v:number|null)=>v===null||!Number.isFinite(v)?"—":
 new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(v);
const pct=(v:number|null)=>v===null||!Number.isFinite(v)?"—":(v>0?"+":"")+v.toFixed(2)+"%";
const bps=(v:number|null)=>v===null||!Number.isFinite(v)?"—":v.toFixed(1)+" bps";

const GATES:Record<ValidationGateId,{ru:string;en:string;infoRu:string;infoEn:string}>={
 SOURCE_INTEGRITY:{ru:"Целостность журнала",en:"Ledger integrity",
  infoRu:"Обнаруженные отклонения и усечение последних 100 исполнений",infoEn:"Invalid matches and 100-fill retention cap"},
 TRADE_SAMPLE:{ru:"Размер выборки",en:"Closed trade sample",
  infoRu:"Минимум 30 корректных BUY→CLOSE",infoEn:"At least 30 valid BUY→CLOSE pairs"},
 TIME_COVERAGE:{ru:"Независимые даты",en:"Calendar coverage",
  infoRu:"Не меньше семи дней с закрытиями и семи дней между первым и последним",infoEn:"At least seven unique close dates spanning seven days"},
 NET_RESULT:{ru:"Чистый результат",en:"Net paper outcome",
  infoRu:"Реализованная сумма после моделируемых расходов",infoEn:"Observed modeled net result after base execution costs"},
 EXECUTION_STRESS:{ru:"Стресс исполнения",en:"Execution cost stress",
  infoRu:"Новый результат с дополнительными 30 bps на каждой стороне",infoEn:"Additional 30 bps deducted per recorded entry and exit leg"},
 LATER_PERIOD:{ru:"Поздний период",en:"Later-period stability",
  infoRu:"Последние 30% закрытий должны иметь положительный NET",infoEn:"Last 30% of recorded closes must be net positive"},
 PROSPECTIVE_PROOF:{ru:"Независимый forward-test",en:"Independent prospective proof",
  infoRu:"Нужен неизменяемый протокол, заранее зафиксированные правила и новые даты",infoEn:"Needs immutable preregistered rules and genuinely unseen dates"},
};
const VERDICTS:Record<ValidationVerdict,{ru:string;en:string}>={
 NO_TRADES:{ru:"Ждём закрытых сделок",en:"Waiting for closed trades"},
 INTEGRITY_BLOCKED:{ru:"Недостаточная полнота журнала",en:"Evidence integrity blocked"},
 EARLY_SAMPLE:{ru:"Недостаточная выборка",en:"Early, insufficient sample"},
 NEGATIVE_PAPER:{ru:"Виртуальный результат отрицательный",en:"Negative observed paper outcome"},
 COST_FRAGILE:{ru:"Результат не выдержал издержки",en:"Observed outcome is cost fragile"},
 LATER_PERIOD_WEAK:{ru:"Поздний период нестабилен",en:"Later-period outcome is weak"},
 DESCRIPTIVE_ONLY:{ru:"Есть наблюдения, но нет независимого доказательства",en:"Descriptive progress — no independent proof"},
};

export function PaperValidationPanel({cohort,now,ru}:{
 cohort:ResearchCohort;now:number;ru:boolean;
}){
 const result=useMemo(()=>evaluatePaperValidation(cohort,now),[cohort,now]);
 const sensitivity=useMemo(()=>[0,5,15,30,50,75,100].map(x=>({
  bps:x,net:researchCostStress(cohort,x)?.stressedUsd??null,
 })),[cohort]);
 const largest=result.largestWinningTradeSharePct;
 const headline=VERDICTS[result.verdict];
 return <section id="veto-paper-validation-engine" className="space-y-4">
  <header className="relative overflow-hidden rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)] p-5 sm:p-7">
   <div className="flex flex-wrap items-start justify-between gap-4">
    <div className="max-w-3xl">
     <p className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[.18em] text-[color:var(--paper-brand)]"><FlaskConical size={17}/>VETO / PAPER VALIDATION ENGINE / 08</p>
     <h3 className="mt-3 text-[clamp(1.4rem,2.5vw,2rem)] font-semibold tracking-tight text-[color:var(--paper-ink)]">
      {ru?"Доказательства прежде капитала":"Evidence before capital"}
     </h3>
     <p className="mt-3 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
      "Семь прозрачных проверок. Только подтверждённые сервером виртуальные закрытия в сохранённом окне. Ни хорошие цифры, ни модельный тест не превращаются в разрешение на реальные сделки.":
      "Seven transparent gates on retained owner-scoped paper closes. No historical statistic, cost scenario or simulated outcome ever authorizes real trading."}</p>
    </div>
    <span className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 py-2 font-mono text-[10px] font-bold text-[color:var(--paper-warning)]">
     NOT VALIDATED / PAPER ONLY
    </span>
   </div>
   <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
    <ShieldAlert size={19} className="mt-1 shrink-0 text-[color:var(--paper-warning)]"/>
    <div>
     <b className="text-sm text-[color:var(--paper-ink)]">{ru?headline.ru:headline.en}</b>
     <p className="mt-2 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?
      "Статус ограничен последними 100 исполнениями. Два отдельных аккаунта, использующие одинаковые детерминированные сигналы, не считаются независимым повторением научного результата.":
      "Latest-100-fill snapshot only. Two accounts sharing the same deterministic signals are NOT independent scientific replications."}</p>
    </div>
   </div>
   <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
    {([
     [ru?"Закрытий":"CLOSED TRADES",String(result.closedCount)],
     [ru?"Дней наблюдений":"UNIQUE UTC DAYS",String(result.uniqueCloseDays)],
     [ru?"Порог издержек":"BREAK-EVEN / LEG",bps(result.breakEvenExtraBpsPerLeg)],
     [ru?"Макс. убытков подряд":"MAX LOSS STREAK",String(result.lossStreak)],
    ] as const).map(([name,value])=><div key={name} className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3 sm:p-4">
     <p className="text-[10px] uppercase tracking-wide text-[color:var(--paper-secondary)]">{name}</p>
     <b className="mt-2 block break-words font-mono text-[clamp(1.1rem,2vw,1.6rem)] text-[color:var(--paper-ink)]">{value}</b>
    </div>)}
   </div>
  </header>
  <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(315px,.9fr)]">
   <section className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-2">
     <div><p className="flex items-center gap-2 text-xs font-bold text-[color:var(--paper-ink)]"><ShieldCheck size={17} className="text-[color:var(--paper-brand)]"/>{ru?"Реестр проверок":"Evidence gates"}</p>
      <p className="mt-2 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{ru?
       "Зелёный цвет означает только прохождение конкретного описательного теста. Не доказанную торговую эффективность.":
       "PASS applies to an individual descriptive check, not validated trading performance."}</p>
     </div>
     <span className="font-mono text-[10px] text-[color:var(--paper-secondary)]">
      {result.gates.filter(g=>g.state==="PASS").length}/7 DESCRIPTIVE CHECKS
     </span>
    </div>
    <div className="mt-5 space-y-2">
     {result.gates.map(g=>{
      const meta=GATES[g.id];
      const color=g.state==="PASS"?"text-[color:var(--paper-positive)]":
        g.state==="FAIL"?"text-[color:var(--paper-negative)]":"text-[color:var(--paper-warning)]";
      return <div key={g.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3 sm:p-4">
       <div className="min-w-0 flex-1">
        <b className="text-xs text-[color:var(--paper-ink)]">{ru?meta.ru:meta.en}</b>
        <p className="mt-1 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{ru?meta.infoRu:meta.infoEn}</p>
       </div>
       <span className={"rounded-lg px-2 py-1 font-mono text-[10px] font-semibold "+color}>{g.state}</span>
      </div>;
     })}
    </div>
   </section>
   <section className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)] p-5 sm:p-6">
    <p className="flex items-center gap-2 text-xs font-bold text-[color:var(--paper-ink)]"><BarChart3 size={17} className="text-[color:var(--paper-brand)]"/>{ru?"Где прибыль исчезает из-за расходов":"Execution-cost sensitivity"}</p>
    <p className="mt-2 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?
     "Записанный NET P&L после исходных модельных расходов. Линия показывает дополнительную стоимость на обе стороны каждой записанной сделки. Решения агента здесь не пересчитываются.":
     "Recorded close P&L after modeled baseline costs; deducts extra bps from both legs. Fixed observed decisions, not a strategy rerun."}</p>
    <div className="mt-4 grid grid-cols-2 gap-2">
     <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3">
      <p className="text-[10px] text-[color:var(--paper-secondary)]">RECORDED NET</p>
      <b className="mt-1 block font-mono text-lg text-[color:var(--paper-ink)]">{usd(result.netUsd)}</b>
     </div>
     <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3">
      <p className="text-[10px] text-[color:var(--paper-secondary)]">+30 BPS / LEG</p>
      <b className="mt-1 block font-mono text-lg text-[color:var(--paper-ink)]">{usd(result.extra30BpsNetUsd)}</b>
     </div>
    </div>
    {result.closedCount>0&&result.gates[0]?.state==="PASS"?
    <div className="mt-5 h-56 min-w-0">
     <ResponsiveContainer width="100%" height="100%">
      <LineChart data={sensitivity} margin={{top:12,right:12,bottom:5,left:2}}>
       <CartesianGrid vertical={false} stroke="var(--paper-grid)" strokeDasharray="3 6"/>
       <XAxis dataKey="bps" type="number" domain={[0,100]} tickFormatter={v=>String(v)+"bps"}
        tick={{fill:"var(--paper-axis)",fontSize:9}} tickLine={false} axisLine={false}/>
       <YAxis tickFormatter={v=>"$"+Number(v).toFixed(1)}
        tick={{fill:"var(--paper-axis)",fontSize:9}} width={57} tickLine={false} axisLine={false}/>
       <ReferenceLine y={0} stroke="var(--paper-axis)" strokeDasharray="4 4"/>
       <Tooltip contentStyle={{background:"var(--paper-panel-deep)",color:"var(--paper-ink)",
        border:"1px solid var(--paper-border)",borderRadius:12}}
        formatter={v=>[usd(Number(v)),ru?"NET PAPER":"NET PAPER"]}
        labelFormatter={v=>String(v)+" bps / leg"}/>
       <Line type="linear" dataKey="net" name="NET PAPER" stroke="var(--paper-brand)"
        strokeWidth={2.5} dot={{r:2}} isAnimationActive={false}/>
      </LineChart>
     </ResponsiveContainer>
    </div>:
    <div className="mt-5 flex h-40 items-center justify-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-4 text-center text-xs text-[color:var(--paper-secondary)]">
     {ru?"Нужны проверенные полные пары BUY→CLOSE; усечённый журнал не используем для уверенных выводов.":
      "Need valid retained paired BUY→CLOSE receipts; no confident curve from truncated or absent evidence."}
    </div>}
    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--paper-border)] pt-4">
     <div><p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Доля убыточных":"LOSS TRADE SHARE"}</p><b className="mt-1 block font-mono text-base text-[color:var(--paper-ink)]">{pct(result.lossTradePct)}</b></div>
     <div><p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Крупнейший выигрыш / сумма всех выигрышей":"TOP WIN / GROSS GAINS"}</p><b className="mt-1 block font-mono text-base text-[color:var(--paper-ink)]">{pct(result.largestWinningTradeSharePct)}</b></div>
    </div>
    <p className="mt-4 flex items-start gap-2 text-[10px] leading-5 text-[color:var(--paper-secondary)]"><Timer size={15} className="mt-0.5 shrink-0"/>
     {ru?"Корреляция сделок, funding, реальные исполнения, полная история и выбор модели по тем же данным делают прогноз доходности недоказанным.":
      "Serial dependence, funding, actual execution, retained history and model selection prevent any forward performance inference."}
    </p>
   </section>
  </div>
  <footer className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] px-5 py-4 text-[11px] leading-6 text-[color:var(--paper-secondary)]">
   <p className="flex items-center gap-2 font-bold text-[color:var(--paper-ink)]"><Activity size={15}/>{ru?"Следующий обязательный научный этап":"Required next scientific step"}</p>
   <p className="mt-2">{ru?
    "До любых заявлений об эффективности: заранее зарегистрировать неизменяемый протокол, хранить полный проверяемый журнал, собрать новые невиданные даты, учитывать пропуски и настоящие расходы. Этот модуль не создаёт разрешений на реальные деньги.":
    "Before any efficacy claim: freeze an immutable preregistered protocol, preserve a verifiable full ledger, observe genuinely unseen dates, and score all missing outcomes and execution costs. No real-money authority is created."}</p>
  </footer>
 </section>;
}
