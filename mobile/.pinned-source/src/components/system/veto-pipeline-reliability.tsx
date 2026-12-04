import { Activity, ShieldAlert, ShieldCheck } from "lucide-react";
import { useDataHealth } from "@/data/intelligence/use-data-health";
import {
  assessVetoPipeline, VETO_PIPELINE_STAGES,
  type PipelineDiagnosis, type VetoPipelineStage,
} from "@/domain/veto-pipeline-reliability";
import { useI18n } from "@/lib/i18n";

const STAGE_NAMES: Record<VetoPipelineStage,{en:string;ru:string}> = {
  orderbook:{en:"SOURCE ACK",ru:"ИСТОЧНИК"},
  features:{en:"SCORING",ru:"АНАЛИЗ"},
  market:{en:"MARKET STATE",ru:"СОСТОЯНИЕ"},
  decision:{en:"MODEL PUBLICATION",ru:"МОДЕЛЬ"},
};
const DIAGNOSES: Record<PipelineDiagnosis,{en:string;ru:string}> = {
  CURRENT:{en:"All four stages current",ru:"Все четыре этапа актуальны"},
  READ_MODEL_UNAVAILABLE:{en:"Public health read not verified",ru:"Публичная диагностика недоступна"},
  SOURCE_CHECKPOINT_NOT_CURRENT:{en:"Durable source checkpoint missing or stale",ru:"Нет свежего подтверждения источника"},
  SCORING_NOT_CURRENT:{en:"Source advancing; scoring may be delayed",ru:"Источник работает; анализ может запаздывать"},
  MARKET_STATE_NOT_CURRENT:{en:"Features current; state publishing delayed",ru:"Факторы актуальны; задержка состояния"},
  DECISION_NOT_CURRENT:{en:"Market state current; model publication delayed",ru:"Состояние актуально; задержка решения модели"},
};
function age(ms: number|null):string{
  if(ms===null||!Number.isFinite(ms))return "—";
  const seconds=Math.max(0,Math.floor(ms/1000));
  return seconds<60?`${seconds}s`:seconds<3600?`${Math.floor(seconds/60)}m`:`${Math.floor(seconds/3600)}h`;
}

export function VetoPipelineReliability(){
  const { locale }=useI18n();
  const ru=locale==="ru";
  const source=useDataHealth();
  const pipeline=assessVetoPipeline(source.rows,source.transport);
  return (
    <section className="veto-system-public__pipeline" aria-label={ru?"Надёжность аналитических потоков":"Analytical pipeline reliability"}>
      <div className="veto-system-public__section-head">
        <div>
          <div className="veto-system-public__eyebrow"><Activity size={14}/> VETO / PIPELINE RELIABILITY</div>
          <h2>{ru?"Где именно задерживаются данные":"Find the interrupted stage"}</h2>
          <p>{ru
            ?"Четыре подтверждения для каждого актива: сохранённый биржевой стакан, расчёт факторов, состояние рынка и публикация модели. Пульс сервера сам по себе не означает, что анализ всех монет работает."
            :"Four per-asset checks: persisted orderbook ACK, feature scoring, market state and model publication. A worker heartbeat alone does not prove that every symbol is being analyzed."}</p>
        </div>
        <div className="veto-system-public__pipeline-count" data-health={pipeline.currentAssets===pipeline.inspectedAssets?"current":"partial"}>
          {pipeline.currentAssets===pipeline.inspectedAssets?<ShieldCheck size={17}/>:<ShieldAlert size={17}/>}
          <strong>{source.transport==="CONNECTING"?"—":`${pipeline.currentAssets}/${pipeline.inspectedAssets}`}</strong>
          <span>{ru?"полных потоков":"complete pipelines"}</span>
        </div>
      </div>
      {source.transport!=="LIVE"?
        <div role="status" className="veto-system-public__pipeline-outage">
          {ru?"Нет подтверждённого доступа к публичной диагностике. Данные не заменяются примером.":"Public health source not verified. No fallback or simulated values are shown."} {source.transport}
        </div>:null}
      <div className="veto-system-public__pipeline-grid">
        {pipeline.assets.map(asset=>
          <article className="veto-system-public__pipeline-asset" data-health={asset.diagnosis==="CURRENT"?"current":"partial"} key={asset.symbol}>
            <header>
              <strong>{asset.symbol}</strong>
              <span className="veto-system-public__pipeline-flag" data-health={asset.diagnosis==="CURRENT"?"current":"partial"}>
                {asset.diagnosis==="CURRENT"?"4/4":"CHECK"}
              </span>
            </header>
            <div className="veto-system-public__pipeline-lanes">
              {VETO_PIPELINE_STAGES.map(stage=>{
                const cell=asset.stages[stage];
                return <div className="veto-system-public__pipeline-lane" data-state={source.transport==="LIVE"?cell.status:"UNAVAILABLE"} key={stage}
                  title={cell.observedAt??(ru?"Нет отметки времени":"No observation timestamp")}>
                  <span>{ru?STAGE_NAMES[stage].ru:STAGE_NAMES[stage].en}</span>
                  <strong>{source.transport==="LIVE"?cell.status:"UNKNOWN"}</strong>
                  <small>{ru?"набл.":"age"} {source.transport==="LIVE"?age(cell.evidenceAgeMs):"—"}</small>
                </div>;
              })}
            </div>
            <p className="veto-system-public__pipeline-diagnosis">
              {ru?DIAGNOSES[asset.diagnosis].ru:DIAGNOSES[asset.diagnosis].en}
            </p>
          </article>)}
      </div>
      <p className="veto-system-public__pipeline-disclaimer">
        {ru
          ?"Источник — сохранённый Bybit orderbook ACK, а не независимая проверка каждого тика. Статусы вычисляются из дат опубликованных записей и могут запаздывать. Пропуск этапа указывает место для проверки, но не доказывает первопричину. Даже 4/4 не является сигналом BUY/SELL или разрешением на сделку."
          :"Source is a durable Bybit orderbook ACK, not independent validation of each tick. Stages reflect publication timestamps and can lag. An interrupted stage suggests where to investigate, not proven root cause. Even 4/4 is not BUY/SELL advice or order authorization."}
      </p>
    </section>
  );
}
