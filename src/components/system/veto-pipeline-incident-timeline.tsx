import { Activity, CheckCircle2, Clock3, ShieldAlert } from "lucide-react";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { useI18n } from "@/lib/i18n";

type IncidentEvent = {
  id:number;
  event_type:string;
  occurred_at:string;
  detail:string|null;
  severity:string;
  previous_status:string|null;
  current_status:string|null;
};

type PipelineEvent = {
  id:number;
  symbol:string;
  stage:string;
  eventType:"PIPELINE_INTERRUPTED"|"PIPELINE_STAGE_CHANGED"|"PIPELINE_RECOVERED";
  occurredAt:string;
};

const ACCEPTED_EVENTS = new Set([
  "PIPELINE_INTERRUPTED", "PIPELINE_STAGE_CHANGED", "PIPELINE_RECOVERED",
]);
const ACCEPTED_STAGES = new Set([
  "SOURCE_CHECKPOINT_NOT_CURRENT", "SCORING_NOT_CURRENT",
  "MARKET_STATE_NOT_CURRENT", "DECISION_NOT_CURRENT", "CURRENT",
]);
const STAGE_NAME:Record<string,{ru:string;en:string}> = {
  SOURCE_CHECKPOINT_NOT_CURRENT:{ru:"Исходные данные",en:"Source checkpoint"},
  SCORING_NOT_CURRENT:{ru:"Аналитические расчёты",en:"Feature scoring"},
  MARKET_STATE_NOT_CURRENT:{ru:"Состояние рынка",en:"Market state"},
  DECISION_NOT_CURRENT:{ru:"Публикация решения",en:"Model publication"},
  CURRENT:{ru:"Поток восстановлен",en:"Pipeline recovered"},
};

export function parseVetoPipelineIncident(row:IncidentEvent):PipelineEvent|null {
  if(!ACCEPTED_EVENTS.has(row.event_type) || !Number.isSafeInteger(row.id))return null;
  const match=/^Pipeline ([A-Z]{2,8}): ([A-Z_]+) \(was ([A-Z_]+)\)$/.exec(row.detail??"");
  const symbol=match?.[1], stage=match?.[2], priorStage=match?.[3];
  if(typeof symbol!=="string" || typeof stage!=="string" || typeof priorStage!=="string" ||
    !PRODUCTION_DECISION_SYMBOLS.some(candidate=>candidate===symbol) ||
    !ACCEPTED_STAGES.has(stage) || !ACCEPTED_STAGES.has(priorStage))return null;
  if((row.event_type==="PIPELINE_RECOVERED") !== (stage==="CURRENT"))return null;
  if(!Number.isFinite(Date.parse(row.occurred_at)))return null;
  return {id:row.id,symbol,stage,
    eventType:row.event_type as PipelineEvent["eventType"],occurredAt:row.occurred_at};
}

const kindText = (event:PipelineEvent,ru:boolean) =>
  event.eventType==="PIPELINE_RECOVERED" ?
    (ru?"Восстановление подтверждено":"Recovery verified") :
  event.eventType==="PIPELINE_STAGE_CHANGED" ?
    (ru?"Место задержки изменилось":"Interruption stage changed") :
    (ru?"Зафиксирована задержка":"Interruption detected");

export function VetoPipelineIncidentTimeline(){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const evidence=usePublicEvidence<IncidentEvent>(
    "/veto_runtime_incidents_latest?select=id,event_type,occurred_at,detail,severity,previous_status,current_status&event_type=in.(PIPELINE_INTERRUPTED,PIPELINE_STAGE_CHANGED,PIPELINE_RECOVERED)&order=occurred_at.desc&limit=24",
    20_000,
  );
  const history=evidence.rows.map(parseVetoPipelineIncident).filter((x):x is PipelineEvent=>x!==null);
  const ready=evidence.transport==="LIVE"||evidence.transport==="EMPTY";
  return (
    <section className="veto-system-public__incident-panel" aria-label={ru?"Журнал надёжности":"Reliability incident log"}>
      <div className="veto-system-public__section-head">
        <div>
          <div className="veto-system-public__eyebrow"><Activity size={14}/> VETO / INCIDENT INTELLIGENCE</div>
          <h2>{ru?"История сбоев и восстановления":"Interruptions & recovery history"}</h2>
          <p>{ru
            ?"Инциденты фиксируются после устойчивой задержки, а восстановление — после повторного подтверждения. Это история наблюдений, не самостоятельная команда перезапуска или открытия сделок."
            :"Interruptions are logged after sustained degradation; recovery requires repeated verification. A recorded event is historical evidence, not a restart command or trading authorization."}</p>
        </div>
        <span className="veto-system-public__matrix-total">{ru?"Последние события":"Recent events"}</span>
      </div>
      {!ready?<p role="status" className="veto-system-public__pipeline-outage">
        {ru?"История событий сейчас недоступна; никаких фиктивных событий нет.":"Incident history unavailable; no simulated events are shown."} {evidence.transport}
      </p>:
        history.length===0?<p className="veto-system-public__incident-empty">
          {ru?"Зарегистрированных событий нового мониторинга пока нет. Это не гарантия отсутствия технических проблем.":"No per-asset monitoring events have been recorded yet. This does not guarantee that no technical problems exist."}
        </p>:
        <ol className="veto-system-public__incident-list">
          {history.map(event=>{
            const recovered=event.eventType==="PIPELINE_RECOVERED";
            return <li key={event.id} className="veto-system-public__incident" data-recovered={recovered?"yes":"no"}>
              <span className="veto-system-public__incident-icon" aria-hidden="true">
                {recovered?<CheckCircle2 size={17}/>:<ShieldAlert size={17}/>}
              </span>
              <div className="veto-system-public__incident-content">
                <div><strong>{event.symbol}</strong><span>{kindText(event,ru)}</span></div>
                <p>{ru?(STAGE_NAME[event.stage]?.ru??event.stage):(STAGE_NAME[event.stage]?.en??event.stage)}</p>
              </div>
              <span className="veto-system-public__incident-date">
                <Clock3 size={12}/>
                {new Date(event.occurredAt).toLocaleString(ru?"ru-RU":"en-US",{
                  timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit"
                })} UTC
              </span>
            </li>;
          })}
        </ol>
      }
      <p className="veto-system-public__pipeline-disclaimer">{ru
        ?"Проекция публичная и только для чтения. Текущий статус смотрите в четырёхэтапном мониторе выше; исторический инцидент нельзя автоматически считать открытым."
        :"Read-only public projection. For the current state, use the four-stage monitor above; an old interruption event must not be treated as a currently open incident."}</p>
    </section>
  );
}
