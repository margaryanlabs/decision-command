import {useMemo,useState} from "react";
import {ArrowDownRight,ArrowUpRight,BarChart3,Clock3,Download,FlaskConical,Lock,ShieldAlert,ShieldCheck,Wallet} from "lucide-react";
import type {H018Report} from "@/domain/research-h018-point-in-time";
import {
  calculateH019,H019_SCENARIOS,serializeH019,
  type H019ScenarioId,type H019Cohort,
} from "@/domain/research-h019-costed-veto";
import "./h019-costed-veto-panel.css";

const colors={VETO:"#ff8974",WAIT:"#b1c9d9"} as const;
function fmt(n:number|null,digits=2){
 return n===null||!Number.isFinite(n)?"—":(n>=0?"+":"")+n.toFixed(digits);
}
function chip(v:number|null){
 if(v===null)return <span className="h019-unknown">—</span>;
 return <strong className={v>=0?"is-up":"is-down"}>{fmt(v)} bps</strong>;
}
function Clock({value}:{value:string|null}){
 return <span>{value?value.slice(0,16).replace("T"," ")+" UTC":"—"}</span>;
}
function Cohort({value,ru}:{value:H019Cohort;ru:boolean}){
 const empty=value.count===0;
 const n=(x:number)=>x.toLocaleString(ru?"ru-RU":"en-US");
 const width=value.benchmarkLossSharePercent??0;
 return <article className="h019-cohort" data-state={value.decision}>
   <header><div><i style={{background:colors[value.decision]}}/><b>{value.decision}</b></div><span>{n(value.count)} {ru?"часовых интервалов":"UTC intervals"}</span></header>
   <div className="h019-cohort__summary">
     <small>{ru?"СРЕДНИЙ РЕЗУЛЬТАТ ВЫДУМАННОГО LONG":"ASSUMED ALWAYS-LONG NET, MEAN"}</small>
     {empty?<strong>—</strong>:chip(value.meanLongNetBps)}
   </div>
   <div className="h019-cohort__metrics">
     <div><small>{ru?"ПЕРИОДЫ С МИНУСОВЫМ LONG":"NEGATIVE ASSUMED-LONG INTERVALS"}</small><b>{n(value.benchmarkLossHours)} / {n(value.count)}</b></div>
     <div><small>{ru?"ПЕРИОДЫ С ПЛЮСОВЫМ LONG":"POSITIVE ASSUMED-LONG INTERVALS"}</small><b>{n(value.benchmarkUpsideHours)} / {n(value.count)}</b></div>
     <div><small>{ru?"МЕДИАНА NET LONG":"MEDIAN NET LONG"}</small><b>{value.medianLongNetBps===null?"—":fmt(value.medianLongNetBps)+" bps"}</b></div>
   </div>
   <div className="h019-cohort__bar"><div className="h019-cohort__bar-label"><span>{ru?"Доля интервалов с гипотетическим убытком":"Share of modeled negative-long intervals"}</span><strong>{value.benchmarkLossSharePercent===null?"—":value.benchmarkLossSharePercent.toFixed(1)+"%"}</strong></div>
     <div className="h019-cohort__track"><span style={{width:width+"%",background:colors[value.decision]}}/></div>
   </div>
   <p>{ru
     ?"Для статуса "+value.decision+" использован вариант CASH=0. Это не реальные предотвращённые убытки."
     :"For the recorded "+value.decision+" state we model CASH=0. Nothing here is an actual avoided loss."}</p>
 </article>;
}
export function H019CostedVetoPanel({report,ru}:{report:H018Report;ru:boolean}){
 const [scenarioId,setScenarioId]=useState<H019ScenarioId>("ILLUSTRATIVE");
 const study=useMemo(()=>calculateH019(report),[report]);
 const scenario=study.scenarios.find(x=>x.id===scenarioId);
 const spec=H019_SCENARIOS.find(x=>x.id===scenarioId)!;
 const valid=study.status!=="INVALID_INPUT";
 const enough=study.status==="DESCRIPTIVE_ONLY";
 const exportStudy=()=>{
  if(!valid||typeof window==="undefined")return;
  const blob=new Blob([JSON.stringify(serializeH019(study),null,2)+"\n"],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");link.href=url;link.download=`veto-h019-${report.instrument.toLowerCase()}-${report.horizon}h-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const money=(n:number|null)=>n===null?"—":fmt(n)+" bps";
 return <section className="h019" id="h019" aria-labelledby="h019-title">
  <div className="h019-head">
   <div><div className="veto-h016-kicker"><FlaskConical size={16}/> FINANCIAL FRONTIER / H019 · COST & COUNTERFACTUAL</div>
    <h2 id="h019-title">{ru?"А ЕСЛИ БЫ":"WHAT IF WE"}<br/><em>{ru?"МЫ НЕ ВХОДИЛИ?":"STAYED FLAT?"}</em></h2>
    <p>{ru
      ?"Тестируем не выдуманную прибыль VETO, а конкретный мысленный эксперимент: что было бы с гипотетической покупкой LONG на тех же фиксированных UTC-отрезках, когда VETO публиковал WAIT или VETO. Все расходы — сценарные допущения, а не биржевые чеки."
      :"A fixed thought experiment, not VETO's actual PnL: compare holding CASH against a hypothetical forced LONG at the same UTC anchors where VETO published WAIT or VETO. Costs are disclosed assumptions—not actual venue bills."}</p>
   </div>
   <span className="h019-status"><ShieldCheck size={16}/>{study.status.replaceAll("_"," ")}</span>
  </div>
  {!valid?<div className="h018-preflight"><ShieldAlert size={22}/><strong>{ru?"Источник не прошёл проверку H019":"H019 source integrity check failed"}</strong><p>{ru?"Невозможно безопасно построить сравнительный эксперимент.":"Refusing a costed study with invalid time-aligned observations."}</p></div>:<>
   <div className="h019-policy">
    <div><span>01 / FROZEN COMPARISON</span><b>WAIT / VETO → CASH</b><small>{ru?"Без покупки. Гипотетический результат = 0 bps":"No entry. Hypothetical 0 bps on flat cash."}</small></div>
    <span className="h019-policy__divider">VS</span>
    <div><span>COUNTERFACTUAL BENCHMARK</span><b>FORCED LONG → EXIT AFTER {report.horizon}H</b><small>{ru?"Закрытия публичных свечей; не реальные сделки":"Public candle closes; not actual executable orders."}</small></div>
   </div>
   <div className="h019-quality">
    <div><Clock3 size={15}/><span>{ru?"Исследуемых интервалов":"Decision-aligned intervals"}: <strong>{study.selectedAnchors}</strong></span></div>
    <div><BarChart3 size={15}/><span>{ru?"Отдельных UTC-дней":"Distinct UTC days"}: <strong>{study.distinctUtcDays}</strong></span></div>
    <div><Lock size={15}/><span>{ru?"Независимый holdout":"Independent holdout"}: <strong>NO</strong></span></div>
    <div><span>{ru?"Границы":"Window"}:</span><Clock value={study.studyStart}/><span>–</span><Clock value={study.studyEnd}/></div>
   </div>
   <div className="h019-scenario">
    <div className="h019-caption"><span>02 / FIXED FRICTION SENSITIVITY</span><h3>{ru?"Сколько стоит воображаемый вход?":"What would a hypothetical entry cost?"}</h3></div>
    <div className="h019-scenarios" role="group" aria-label={ru?"Сценарии предполагаемых затрат":"Assumed friction scenarios"}>
      {H019_SCENARIOS.map(s=><button type="button" key={s.id} aria-pressed={scenarioId===s.id}
        onClick={()=>setScenarioId(s.id)} className={scenarioId===s.id?"is-active":""}>
        <span>{s.id==="ZERO"?(ru?"НУЛЕВЫЕ":"ZERO"):s.id==="ILLUSTRATIVE"?(ru?"ИЛЛЮСТРАТИВНЫЕ":"ILLUSTRATIVE"):(ru?"СТРЕСС":"STRESS")}</span>
        <strong>{(2*(s.feePerSideBps+s.slippagePerSideBps)+s.spreadRoundtripBps+report.horizon*s.fundingBpsPerHour).toFixed(1)} bps</strong>
      </button>)}
    </div>
    <div className="h019-breakdown">
      <span>{ru?"Комиссия за сторону":"Fee / side"} <b>{spec.feePerSideBps} bps</b></span>
      <span>{ru?"Спред туда-обратно":"Spread / roundtrip"} <b>{spec.spreadRoundtripBps} bps</b></span>
      <span>{ru?"Проскальзывание за сторону":"Slippage / side"} <b>{spec.slippagePerSideBps} bps</b></span>
      <span>{ru?"Funding за час":"Funding / hour"} <b>{spec.fundingBpsPerHour} bps</b></span>
      <span>{ru?"Всего на гипотетический LONG":"Total modeled LONG friction"} <b>{scenario?.costRoundtripBps.toFixed(1)??"—"} bps</b></span>
    </div>
   </div>
   <div className="h019-caption"><span>03 / STATE-CONDITIONAL MARKET COST</span><h3>{ru?"Когда условный LONG был бы в минусе?":"When would forced LONG have been negative?"}</h3></div>
   <div className="h019-cohorts">{scenario?.cohorts.map(c=><Cohort value={c} ru={ru} key={c.decision}/>)}</div>
   <article className="h019-negative">
     <div className="h019-caption"><span>04 / FIXED NEGATIVE CONTROLS</span><h3>{ru?"А если сдвинуть решения во времени?":"What if we rotate the decision labels?"}</h3></div>
     <p>{ru
       ?"Считаем разницу средних движений цены WAIT минус VETO, затем дважды сдвигаем метки решений по фактически доступным интервалам на 7 и 19 записей. Количество WAIT и VETO сохраняется. Это грубый отрицательный контроль, а не оценка статистической значимости."
       :"Compare mean future market movement after WAIT minus after VETO; then rotate labels by fixed 7 and 19 eligible anchors (preserving state counts). These are coarse negative controls, NOT significance or independent validation."}</p>
     {enough?<div className="h019-negative__grid">
       <div><span>OBSERVED · WAIT − VETO</span>{chip(scenario?.observedWaitMinusVetoGrossBps??null)}</div>
       <div><span>CONTROL · SHIFT +7 ANCHORS</span>{chip(scenario?.negativeControlShift7Bps??null)}</div>
       <div><span>CONTROL · SHIFT +19 ANCHORS</span>{chip(scenario?.negativeControlShift19Bps??null)}</div>
     </div>:<div className="h019-thin"><ShieldAlert size={17}/><span>{ru
       ?"Контрольные сравнения скрыты: требуется минимум 20 WAIT, 20 VETO, 7 разных UTC-дней и пригодная выборка H018. Не заменяем неизвестные результаты нулями."
       :"Separation checks withheld: require ≥20 WAIT, ≥20 VETO, ≥7 distinct UTC days and eligible H018 evidence. Unknown results are never displayed as zero."}</span></div>}
     <div className="h019-mathematics"><strong>{ru?"Почему одинаковые расходы не меняют разницу WAIT−VETO?":"Why does identical assumed friction cancel in WAIT–VETO separation?"}</strong><p>{ru
       ?"Потому что из каждого гипотетического LONG вычитается одна и та же фиксированная сумма bps. Разница групп зависит от движения рынка, а не от выбранного одинакового тарифа. Зато доля убыточных LONG меняется со стоимостью входа."
       :"The same fixed bps friction is subtracted from every hypothetical LONG. Group separation therefore reflects the conditional gross market movement, not the selected cost profile. The share of negative hypothetical longs still changes with friction."}</p></div>
   </article>
   <div className="h019-warning"><ShieldAlert size={20}/><div><b>{ru?"Нельзя выдавать это за предотвращённые реальные убытки":"Do not present this as real avoided losses"}</b>
     <p>{ru
      ?"Настоящий выбор VETO мог вообще не предполагать сделку. Поэтому CASH–LONG — только заданный исследовательский контрфакт. Цена закрытия свечи не является исполнимым входом. Нужны реальные комиссии, исторические спреды, funding, риск-политика и независимые будущие данные."
      :"The real VETO system might never have considered entering. CASH minus forced LONG is only a predefined observational counterfactual. A candle close is not an executable fill. Real spreads, funding, portfolio policy and independent prospective evidence are still missing."}</p></div>
   </div>
   <footer className="h019-footer"><span><Wallet size={15}/> {ru?"Ни одна реальная или виртуальная сделка не совершена":"No actual or virtual order placed"}</span><button type="button" onClick={exportStudy}><Download size={17}/>{ru?"Экспорт H019 JSON":"Export H019 protocol JSON"}</button></footer>
  </>}
 </section>;
}
