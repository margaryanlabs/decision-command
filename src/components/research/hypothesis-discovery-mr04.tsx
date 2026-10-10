import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight, ArrowUpRight, Binary, Clock3, Download, FlaskConical, LockKeyhole,
  ShieldCheck, ShieldX, Target, Workflow,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import {
  screenMr04Hypotheses, exportMr04Evidence, MR04_HYPOTHESES,
  type Mr04Hypothesis,
} from "@/domain/research-mr04-hypotheses";
import type { Mr03Report } from "@/domain/research-mr03-synchrony";
import { useI18n } from "@/lib/i18n";
import "./hypothesis-discovery-mr04.css";

const signed=(value:number|null)=>value===null?"—":(value>0?"+":"")+value.toFixed(2);
function Candidate({
  hypothesis,index,ru,
}:{
  hypothesis:Mr04Hypothesis;index:number;ru:boolean;
}){
  const status=hypothesis.status;
  const hasEvidence=hypothesis.discovery!==null;
  const label=status==="RETROSPECTIVE_CONSISTENCY"?(ru?"Совпадение в обеих половинах":"Aligned in both halves"):
    status==="PATTERN_DISAGREES"?(ru?"Вторая половина противоречит":"Later half disagrees"):
    status==="NO_PATTERN"?(ru?"Нет выраженного направления":"No directional pattern"):
    ru?"Недостаточно наблюдений":"Not assessable";
  return <article className="mr04-candidate" data-consistency={status}>
    <header className="mr04-candidate__head">
      <div><span className="mr04-candidate__number">0{index+1} / FIXED HYPOTHESIS</span>
        <h4>{hypothesis.pair.replace("-"," / ")}</h4></div>
      <span className="mr04-candidate__rank">{hypothesis.rank===null?"RANK —":"RANK "+hypothesis.rank}</span>
    </header>
    <div className="mr04-candidate__hypothesis">
      <Target size={17}/>
      <p>{ru?"Приходят ли два рынка в WAIT одновременно чаще, чем при сдвинутых контрольных последовательностях?":
        "Do both markets enter WAIT in the same minute more often than fixed shifted controls?"}</p>
    </div>
    <div className="mr04-candidate__values">
      <div><small>{ru?"ПЕРВАЯ ПОЛОВИНА":"FIRST 30 MIN"}</small>
        <strong>{signed(hypothesis.discovery?.excess??null)}</strong>
        <span>{ru?"Отклонение от сдвигов":"Excess over controls"}</span></div>
      <div><small>{ru?"ВТОРАЯ ПОЛОВИНА":"LATER 30 MIN"}</small>
        <strong>{signed(hypothesis.diagnostic?.excess??null)}</strong>
        <span>{ru?"Ретроспективная проверка":"Retrospective check"}</span></div>
    </div>
    <div className="mr04-candidate__footer">
      <span className="mr04-candidate__status"><span className="mr04-candidate__dot"/> {label}</span>
      <span>{hasEvidence&&hypothesis.direction!=="NO_DIRECTION"?hypothesis.direction.replaceAll("_"," "):"NO DIRECTION"}</span>
    </div>
  </article>;
}
export function HypothesisDiscoveryMr04({source}: {source:Mr03Report}){
  const {locale}=useI18n(),ru=locale==="ru";
  const result=screenMr04Hypotheses(source);
  const [downloadError,setDownloadError]=useState<string|null>(null);
  const comparison=result.candidates.map(c=>({
    pair:c.pair,early:c.discoveryScore===null?null:c.discovery?.excess??null,
    later:c.discoveryScore===null?null:c.diagnostic?.excess??null,
  }));
  const checked=result.candidates.filter(c=>c.rank!==null).length;
  const consistent=result.candidates.filter(c=>c.status==="RETROSPECTIVE_CONSISTENCY").length;
  const canExport=result.status==="SCREENED"||result.status==="UNDERPOWERED";
  const download=()=>{
    if(!canExport)return;
    try{
      const payload=exportMr04Evidence(source,result);
      const json=JSON.stringify(payload,null,2);
      if(json.length>150_000)throw Error("EXPORT_TOO_LARGE");
      const blob=new Blob([json],{type:"application/json"});
      const link=document.createElement("a");
      const url=URL.createObjectURL(blob);
      link.href=url;
      link.download="veto-mr04-hypothesis-observation-"+(result.observedWindowEnd??"unavailable")+".json";
      document.body.append(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),2000);
      setDownloadError(null);
    }catch(error){
      setDownloadError(error instanceof Error?error.message:"EXPORT_UNAVAILABLE");
    }
  };
  return <section id="discovery-mr04" className="mr04" aria-label={ru?"Фабрика научных гипотез MR-04":"MR-04 hypothesis discovery factory"}>
    <div className="mr04-heading">
      <div className="mr04-heading__copy">
        <div className="mr04-eyebrow"><Workflow size={17}/> MARGARYAN LABS / FINANCIAL FRONTIER / MR-04</div>
        <h3>{ru?"Гипотезы — не выводы.":"Hypotheses, not conclusions."}<br/><em>{ru?"Проверка — обязательна.":"Falsification comes first."}</em></h3>
        <p>{ru
          ?"Фабрика без случайных обещаний: три заранее определённые пары активов, фиксированные математические правила и сравнение двух половин записанной истории. Результат — исследовательские кандидаты, а не торговые сигналы."
          :"No improvised predictions: three predetermined market pairs, frozen mathematical controls and a two-half diagnostic of recorded history. The output is research candidates — not trading signals."}</p>
      </div>
      <div className="mr04-heading__side">
        <div className="mr04-heading__badge"><FlaskConical size={15}/> {result.status.replaceAll("_"," ")}</div>
        <strong>{checked}<span> / 3</span></strong>
        <span>{ru?"кандидатов с достаточными данными":"candidates with sufficient observations"}</span>
        <div><LockKeyhole size={14}/> NO LIVE / NO PAPER ORDERS</div>
      </div>
    </div>
    <div className="mr04-chain" aria-label={ru?"Научный протокол":"Scientific protocol"}>
      {[
        {n:"01",head:"OBSERVE",desc:ru?"Реальные журналы":"Live state journals"},
        {n:"02",head:"SCREEN",desc:ru?"Первая половина":"Early observed half"},
        {n:"03",head:"FALSIFY",desc:ru?"Вторая половина":"Later observed half"},
        {n:"04",head:"QUARANTINE",desc:ru?"Нет разрешения на торговлю":"No trading authority"},
      ].map((s,i)=><div className="mr04-chain__step" key={s.n}>
        <span>{s.n}</span><strong>{s.head}</strong><small>{s.desc}</small>
        {i!==3&&<ArrowRight size={15}/>}
      </div>)}
    </div>
    <div className="mr04-candidates" aria-label={ru?"Заранее определённые исследовательские пары":"Predefined research candidates"}>
      {result.candidates.map((candidate,i)=><Candidate key={candidate.pair} hypothesis={candidate} index={i} ru={ru}/>)}
    </div>
    <div className="mr04-lab">
      <article className="mr04-lab__chart">
        <div className="mr04-lab__charthead"><span>MR-04 / FROZEN SPLIT</span>
          <h4>{ru?"Первая половина против второй":"First half versus later half"}</h4>
          <p>{ru?"Отклонение числа совпадений от среднего восьми контрольных сдвигов. Положительное значение — больше совпадений; отрицательное — меньше."
            :"Same-minute overlap minus the mean of eight fixed phase shifts. Positive means more overlaps; negative means fewer."}</p></div>
        {checked>0?<div className="mr04-lab__plot" role="img" aria-label="Observed retrospective half-to-half synchrony-control comparison">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparison} margin={{top:16,right:10,bottom:7,left:0}} barGap={5}>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,.08)" strokeDasharray="4 7"/>
              <XAxis dataKey="pair" tick={{fill:"#bdc6d0",fontSize:11}} axisLine={false} tickLine={false}/>
              <YAxis tick={{fill:"#a5b1c0",fontSize:10}} axisLine={false} tickLine={false} width={36}/>
              <ReferenceLine y={0} stroke="rgba(255,255,255,.37)"/>
              <Tooltip contentStyle={{background:"#12181f",border:"1px solid rgba(255,255,255,.22)",borderRadius:11,fontSize:11}}/>
              <Legend iconSize={9} wrapperStyle={{fontSize:10}}/>
              <Bar dataKey="early" name={ru?"Ранние 30 мин":"Early 30 min"} fill="#ff9a81" radius={[4,4,0,0]} isAnimationActive={false}/>
              <Bar dataKey="later" name={ru?"Поздние 30 мин":"Later 30 min"} fill="#a8bdc9" radius={[4,4,0,0]} isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>
        </div>:<div className="mr04-lab__empty" role="status"><Binary size={24}/>
          {result.status==="CONNECTING"?(ru?"Подключаем реальные наблюдения…":"Connecting to observed evidence…"):
            result.status==="UNDERPOWERED"?(ru?"Недостаточно событий для исследовательского сравнения.":"Not enough events for a diagnostic comparison."):
              ru?"Источники неполны — никаких искусственных результатов.":"Incomplete sources — no invented measurements."}</div>}
      </article>
      <aside className="mr04-lab__method">
        <span className="mr04-lab__tag">METHOD / EXPERIMENT GOVERNANCE</span>
        <h4>{ru?"Что проверено, а что нет":"What has (and hasn't) been tested"}</h4>
        <div className="mr04-lab__gate"><span>{ru?"Пары до анализа":"Fixed candidate universe"}</span><strong>3 / 3</strong></div>
        <div className="mr04-lab__gate"><span>{ru?"Сдвиги в каждой половине":"Shifted controls / half"}</span><strong>8</strong></div>
        <div className="mr04-lab__gate"><span>{ru?"Согласованность знака":"Retrospective agreements"}</span><strong>{consistent} / {checked}</strong></div>
        <div className="mr04-lab__gate"><span>{ru?"Коррекция множественных сравнений":"Multiplicity correction"}</span><strong className="mr04-lab__blocked">NOT DONE</strong></div>
        <div className="mr04-lab__gate"><span>{ru?"Независимая будущая выборка":"Independent future holdout"}</span><strong className="mr04-lab__blocked">NOT RUN</strong></div>
        <div className="mr04-lab__gate"><span>{ru?"Доказанное преимущество":"Validated trading alpha"}</span><strong className="mr04-lab__blocked">NONE</strong></div>
        <div className="mr04-lab__warning"><ShieldX size={19}/><p>{ru
          ?"Вторая половина уже существовала при запуске анализа. Она помогает обнаружить противоречия, но не является независимой перспективной проверкой. Совпадения состояний зависят от общих источников и не означают причинности или доходности."
          :"Both halves existed before screening. The later half may expose contradictions but is NOT an independently preregistered prospective holdout. Shared source dependence prevents causal, statistical or profit claims."}</p></div>
      </aside>
    </div>
    <footer className="mr04-footer">
      <div><ShieldCheck size={18}/><span>{ru
        ?"Вычисления выполняются в браузере из доступных публичных записей VETO. Экспорт — локальный файл без удостоверения независимой регистрации."
        :"Computed in your browser from available public VETO journal entries. Export is local and does not attest independent preregistration."}</span></div>
      <div className="mr04-footer__links">
        <button type="button" onClick={download} disabled={!canExport}><Download size={15}/>{ru?"Экспорт исследовательского пакета":"Export observation packet"}</button>
        <Link to="/research-review">{ru?"К проверке методологии":"Review methodology"}<ArrowUpRight size={15}/></Link>
      </div>
    </footer>
    {downloadError&&<p className="mr04-download-error" role="alert">{downloadError}</p>}
  </section>;
}
