import { ArrowRight, Database, ShieldAlert } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useMarketState } from "@/data/intelligence/use-market-state";
import { projectPublicMarketMatrix } from "@/domain/market-state-visual";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { useI18n } from "@/lib/i18n";
import "./canonical-market-matrix.css";

export function CanonicalMarketMatrix({
  selected,
  onSelect,
}:{
  selected: string;
  onSelect: (symbol: string) => void;
}) {
  const { locale }=useI18n();
  const ru=locale==="ru";
  const now=useEvidenceClock();
  const source=useMarketState();
  const cells=projectPublicMarketMatrix(source.rows,source.trustedBySymbol,PRODUCTION_DECISION_SYMBOLS,now);
  const count=cells.filter(c=>c.verified).length;
  return <section className="veto-canonical-matrix" aria-label={ru?"Проверенный рыночный статус движка":"Verified worker market-state matrix"}>
    <div className="veto-canonical-matrix__heading">
      <div>
        <div className="veto-canonical-matrix__kicker"><Database size={15}/> VETO / CANONICAL MARKET STATES</div>
        <h2>{ru?"Что видит наш движок.":"What the VETO engine observes."}</h2>
        <p>{ru
          ?"Прямые проверенные Market State записи из работающего backend. Этот слой может быть актуален, даже если браузерная WebSocket-котировка недоступна."
          :"Fresh worker Market State records — independently of a browser WebSocket. The worker may be healthy while the client quote is unavailable."}</p>
      </div>
      <div className="veto-canonical-matrix__badge"><i/>{count} / {cells.length}<small>{ru?"актуальных":"current"}</small></div>
    </div>
    <div className="veto-canonical-matrix__grid" role="group" aria-label={ru?"Выберите актив":"Select asset"}>
      {cells.map(c=><button key={c.symbol} type="button" aria-pressed={selected===c.symbol} onClick={()=>onSelect(c.symbol)}>
        <div className="veto-canonical-matrix__tile-head"><strong>{c.symbol}</strong><small className={c.verified?"is-current":"is-missing"}>{c.verified?(ru?"СВЕЖИЕ ДАННЫЕ":"CURRENT"):(ru?"НЕТ СВЕЖИХ ДАННЫХ":"NO CURRENT DATA")}</small></div>
        <div className="veto-canonical-matrix__verdict" data-state={c.state}>{c.state==="UNAVAILABLE"?"—":c.state}</div>
        <div className="veto-canonical-matrix__metric"><span>{ru?"Качество наблюдений":"Data quality"}</span><b>{c.quality===null?"—":c.quality.toFixed(0)+"%"}</b></div>
        <div className="veto-canonical-matrix__track"><span style={{width:c.quality===null?"0%":c.quality+"%"}} className={c.quality===null?"is-missing":""}/></div>
        <div className="veto-canonical-matrix__metric is-safety"><span>{ru?"Safety score":"Safety score"}</span><b>{c.safety===null?"—":c.safety.toFixed(0)+"/100"}</b></div>
      </button>)}
    </div>
    {count===0&&<div className="veto-canonical-matrix__empty" role="status"><ShieldAlert size={17}/>{source.transport==="CONNECTING"
      ?(ru?"Получаем проверенные записи движка.":"Loading the verified engine read model.")
      :(ru?"Нет актуальных публичных записей. Старые показатели не отображаются как текущие.":"No current public records. Stale values are not shown as current.")}</div>}
    <footer className="veto-canonical-matrix__foot">
      <p>{ru
        ?"READY / WAIT / OBSERVE — состояния рыночной безопасности, НЕ сигналы на покупку или продажу. Графики не дают права на исполнение."
        :"READY / WAIT / OBSERVE describe market safety, NOT buy or sell signals. These visual records grant no execution authority."}</p>
      <Link to="/history-lab">{ru?"История наблюдений":"Historical evidence"}<ArrowRight size={14}/></Link>
    </footer>
  </section>;
}
