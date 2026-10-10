import { Link } from "@tanstack/react-router";
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Database, Download, Microscope, ShieldAlert, ShieldCheck, Waypoints } from "lucide-react";
import { useHistoricalTransitionAttribution } from "@/data/intelligence/use-historical-transition-attribution";
import { attributionReceipt, type AttributionCause, type RestoreCause } from "@/domain/historical-transition-attribution";
import "./historical-attribution-panel.css";

const START:Record<AttributionCause,{name:string;ru:string;detail:string;ruDetail:string}>={
  SAFETY_BLOCK:{name:"Market safety block",ru:"Блокировка безопасности",detail:"Reported source reason: MARKET_SAFETY_BLOCK",ruDetail:"Код источника: MARKET_SAFETY_BLOCK"},
  STATE_VETO:{name:"Market state: VETO",ru:"Рыночный статус VETO",detail:"Reported state-level hard stop",ruDetail:"Запрет на уровне состояния рынка"},
  MISSING_MARKET_DATA:{name:"Market state: NO_DATA",ru:"Недостаточно рыночных данных",detail:"Reported NO_DATA state, not proof of an exchange outage",ruDetail:"Статус NO_DATA, не доказательство сбоя биржи"},
  ADMISSION_OR_OTHER:{name:"Other decision logic",ru:"Другая логика решений",detail:"Inspect underlying proof and model context",ruDetail:"Нужна проверка доказательства и модели"},
  UNCLASSIFIED:{name:"Unknown / no reason",ru:"Не классифицировано",detail:"No reliable cause from the recorded reason",ruDetail:"Нет достаточного объяснения в записи"},
};
const RESTORE:Record<RestoreCause,{name:string;ru:string}>={
  WAIT_MARKET:{name:"Market state WAIT",ru:"Состояние рынка WAIT"},
  OBSERVE_MARKET:{name:"Market state OBSERVE",ru:"Состояние рынка OBSERVE"},
  READY_ADMISSION:{name:"READY / admission",ru:"READY / допуск модели"},
  OTHER:{name:"Other or unknown",ru:"Другое / неизвестно"},
};
function Clock({value,ru}:{value:string|null;ru:boolean}){
  if(!value)return <>—</>;
  return <time dateTime={value}>{new Date(value).toLocaleString(ru?"ru-RU":"en-US",{timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit"})} UTC</time>;
}
export function HistoricalTransitionAttributionPanel({symbol,ru}:{symbol:string;ru:boolean}){
  const {study,transport}=useHistoricalTransitionAttribution(symbol);
  const ready=transport==="LIVE"&&study.sample.accepted>0;
  const n=(x:number)=>x.toLocaleString(ru?"ru-RU":"en-US");
  const exportStudy=()=>{
    if(!ready||typeof window==="undefined")return;
    const r=attributionReceipt(study,symbol);
    const blob=new Blob([JSON.stringify(r,null,2)+"\n"],{type:"application/json"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download=`veto-h017-${symbol.toLowerCase()}-${new Date().toISOString().slice(0,10)}.json`;document.body.appendChild(a);a.click();a.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <section className="veto-h017" id="h017-attribution" aria-labelledby="h017-title">
    <div className="veto-h017-header">
      <div>
        <div className="veto-h016-kicker"><Microscope size={16}/> 04 / H017 · TRANSITION SOURCE ATTRIBUTION</div>
        <h2 id="h017-title">{ru?"Почему именно система переключилась?":"What actually triggered the transition?"}</h2>
        <p className="veto-h017-lede">{ru
          ?"Теперь исследуем не только частоту WAIT → VETO → WAIT, но и коды причин, рыночные состояния и связь с зафиксированной логикой безопасности. Результаты берутся из реального журнала VETO."
          :"We go beyond counting WAIT → VETO → WAIT: inspect recorded reasons, market-state changes and the effective safety-policy projection in the actual VETO journal."}</p>
      </div>
      <div className="veto-h017-tag"><Activity size={14}/>{ready?"SOURCE CONNECTED":transport==="CONNECTING"?"CONNECTING":"NO VERIFIED SOURCE"}</div>
    </div>
    {!ready?<div className="veto-h016-empty"><Database size={24}/><h3>{transport==="CONNECTING"?(ru?"Получаем подтверждённые переходы":"Loading verified transitions"):(ru?"Данные о причинах сейчас недоступны":"Source attribution unavailable")}</h3><p>{ru?"Результаты скрыты, когда источник не подтвердил загрузку.":"Results are withheld when the read-only source has not been verified."}</p></div>:<>
      <div className="veto-h017-meta"><span><b>{symbol}</b> · {n(study.sample.accepted)} / {n(study.sample.cap)} DECISION_CHANGED</span><span><Clock value={study.sample.first} ru={ru}/> → <Clock value={study.sample.last} ru={ru}/></span><span>{study.sample.truncated?"TRUNCATED COHORT":"BOUNDED COHORT"}</span></div>
      <div className="veto-h017-overview">
        <div className="veto-h017-overview-cell"><small>WAIT → VETO</small><b>{n(study.vetoStarts)}</b><span>{ru?"Начало запрета":"Veto onset"}</span></div>
        <div className="veto-h017-overview-cell"><small>VETO → WAIT</small><b>{n(study.waitsFromVeto)}</b><span>{ru?"Снятие запрета":"Veto release"}</span></div>
        <div className="veto-h017-overview-cell"><small>{ru?"СОПРЯЖЁННЫЕ СОБЫТИЯ":"MATCHED EPISODES"}</small><b>{n(study.pairs)}</b><span>{ru?"Два соседних подтверждённых перехода":"Adjacent observed change events"}</span></div>
        <div className="veto-h017-overview-cell is-warn"><small>{ru?"WAIT + ЭФФЕКТИВНЫЙ VETO":"WAIT + EFFECTIVE VETO"}</small><b>{n(study.policyDerivedWaits)}</b><span>{ru?"Проверка смысла публикуемого поля":"Projected policy field, not raw verdict"}</span></div>
      </div>
      <div className="veto-h017-columns">
        <article className="veto-h017-panel">
          <div className="veto-h017-panel-kicker"><ShieldCheck size={16}/> 01 / WHY VETO BEGAN</div>
          <h3>{ru?"Причины включения защиты":"Recorded veto-onset reasons"}</h3>
          <p>{ru?"Каждая колонка — только события перехода WAIT → VETO. Один и тот же рыночный момент может породить несколько записей, поэтому это не вероятность рыночного убытка.":"Counts only WAIT → VETO publications. Repeated events are not independent losses or opportunities."}</p>
          <div className="veto-h017-bars">{study.categories.map(cat=>{
            const width=study.vetoStarts>0?(cat.count/study.vetoStarts)*100:0;
            return <div className="veto-h017-bar" key={cat.code} title={(ru?START[cat.code].ruDetail:START[cat.code].detail)}>
              <div className="veto-h017-bar-head"><span>{ru?START[cat.code].ru:START[cat.code].name}</span><strong>{n(cat.count)}</strong></div>
              <div className="veto-h017-track"><span style={{width:`${width}%`}}/></div>
            </div>})}</div>
        </article>
        <article className="veto-h017-panel">
          <div className="veto-h017-panel-kicker"><Waypoints size={16}/> 02 / HOW VETO ENDED</div>
          <h3>{ru?"Причины возврата в WAIT":"Recorded restoration context"}</h3>
          <p>{ru?"Варианты исходного состояния в событиях VETO → WAIT. Здесь не делается вывод о том, что безопасность перестала действовать на исполнение ордеров.":"Observed contexts for VETO → WAIT journal changes. This does not certify whether any execution safety gate was active."}</p>
          <div className="veto-h017-bars">{study.restoreCategories.map(cat=>{
            const width=study.waitsFromVeto>0?(cat.count/study.waitsFromVeto)*100:0;
            return <div className="veto-h017-bar is-slate" key={cat.code}>
              <div className="veto-h017-bar-head"><span>{ru?RESTORE[cat.code].ru:RESTORE[cat.code].name}</span><strong>{n(cat.count)}</strong></div>
              <div className="veto-h017-track"><span style={{width:`${width}%`}}/></div>
            </div>})}</div>
        </article>
      </div>
      <article className="veto-h017-interpretation">
        <div className="veto-h017-interpretation-icon"><ShieldAlert size={25}/></div>
        <div><strong>{ru?"Важная семантическая неоднозначность":"Important telemetry semantics"}</strong>
          <p>{ru
            ? "В журнале встречается решение WAIT вместе с safety_verdict = VETO. Проверка кода публикации показывает: это поле может быть вычисленным итогом защитной политики при market_state = WAIT, а не прямой копией исходного вердикта Market Safety. Такую пару нельзя автоматически называть ошибкой трейдинга или успешным обходом VETO."
            : "A WAIT decision can appear with safety_verdict = VETO. The publication code derives an effective policy verdict from market_state = WAIT; this field is not necessarily the raw Market Safety verdict. Do not mistake that combination for proven unsafe execution or a bypassed trading gate."}
          </p><small>{ru?"Совместно увиденные записи":"Observed together"}: {n(study.policyDerivedWaitsAmongRestores)} VETO→WAIT {ru?"с таким сочетанием":"with this pairing"} · {n(study.unpairedStarts)} {ru?"несопоставленных начал":"unmatched veto starts"}</small>
        </div>
      </article>
      <div className="veto-h017-cases">
        <div className="veto-h017-cases-head"><div><div className="veto-h017-panel-kicker"><ArrowDownRight size={15}/> 03 / OBSERVED EPISODES</div><h3>{ru?"Откройте каждое подтверждённое изменение":"Inspect individual recorded reversals"}</h3></div>
          <button onClick={exportStudy} type="button"><Download size={16}/>{ru?"Экспорт агрегатов":"Export study summary"}</button>
        </div>
        {study.recentPairs.length?<div className="veto-h017-case-grid">{study.recentPairs.map(pair=><article className="veto-h017-case" key={pair.start.slug}>
          <div className="veto-h017-case-top"><span>WAIT → VETO → WAIT</span><b>{pair.durationSec.toFixed(0)}s</b></div>
          <div className="veto-h017-case-reasons"><span>{ru?START[pair.start.startCause!].ru:START[pair.start.startCause!].name}</span><ArrowRight size={16}/><span>{ru?RESTORE[pair.restore.restoreCause!].ru:RESTORE[pair.restore.restoreCause!].name}</span></div>
          <div className="veto-h017-case-time"><Clock value={pair.start.observedAt} ru={ru}/> <span>→</span> <Clock value={pair.restore.observedAt} ru={ru}/></div>
          <div className="veto-h017-case-links"><Link to="/live/$proofSlug" params={{proofSlug:pair.start.slug}}>{ru?"Запрет":"Block"} <ArrowUpRight size={13}/></Link><Link to="/live/$proofSlug" params={{proofSlug:pair.restore.slug}}>{ru?"Отмена":"Release"} <ArrowUpRight size={13}/></Link></div>
        </article>)}</div>:<div className="veto-h016-empty"><HistoryFallback ru={ru}/></div>}
      </div>
      <div className="veto-h017-disclaimer">
        <ShieldCheck size={19}/><p>{ru
        ?"H017 — исследование поведения журнала, а не причинности рынка. Объяснения берутся из кодов публикации; они не доказывают первопричину в биржевых данных. Для проверки выгоды WAIT/VETO потребуется отдельная синхронизированная по времени и лицензированная выборка рыночных цен, комиссий и исполнения. Никаких автоматических изменений торгового алгоритма."
        :"H017 measures journal behavior, not market causality. Source codes describe what the publisher reported; they do not establish an underlying exchange-data root cause. Testing the value of WAIT/VETO needs licensed, time-aligned market and execution data plus independent holdouts. No trading algorithm changes."}</p>
      </div>
    </>}
  </section>;
}
function HistoryFallback({ru}:{ru:boolean}){return <p className="text-sm text-white/50">{ru?"Не найдено последовательных подтверждённых пар.":"No consecutive, eligible observed pairs."}</p>}
