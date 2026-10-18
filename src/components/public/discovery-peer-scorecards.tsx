import { useMemo } from "react";
import { FlaskConical, ShieldAlert, ShieldCheck, GitCompareArrows, Braces } from "lucide-react";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import { useI18n } from "@/lib/i18n";
import {
  summarizeDiscoveryResearch, type ResearchCase, type ResearchOutcome,
  type PeerBenchmark, type ResearchScorecard,
} from "@/domain/discovery-research-scorecard";
import "./discovery-peer-scorecards.css";

const titles: Record<string,[string,string]> = {
  ALL: ["ALL PATTERNS","ВСЕ ГИПОТЕЗЫ"],
  PRICE_DISLOCATION: ["PRICE DIVERGENCE","ОТКЛОНЕНИЕ ЦЕНЫ"],
  FUNDING_PRESSURE: ["FUNDING PRESSURE","АНОМАЛИЯ FUNDING"],
  HIGH_TURNOVER: ["HIGH OI TURNOVER","ОБОРОТ / OI"],
};
function percent(x:number|null,digits:number=1):string {
  return x===null?"—":(x*100).toFixed(digits)+"%";
}
function signed(x:number|null):string {
  return x===null?"—":(x>0?"+":"")+x.toFixed(3)+" pp";
}
function QualityCard({row,ru}:{row:ResearchScorecard;ru:boolean}){
  const enoughForRate=row.observed>=30;
  const enoughForPeers=row.paired>=30;
  return <article className="veto-peer-score__card" data-total={row.pattern==="ALL"}>
    <div className="veto-peer-score__card-head">
      <strong>{titles[row.pattern]?.[ru?1:0]??row.pattern}</strong>
      <span>{row.registered} {ru?"случаев":"cases"}</span>
    </div>
    <div className="veto-peer-score__card-grid">
      <div>
        <small>{ru?"С ПРОВЕРКОЙ / БЕЗ":"OBSERVED / MISSING"}</small>
        <b>{row.observed} / {row.missing}</b>
      </div>
      <div>
        <small>{ru?"ПОДТВЕРЖДЕНО / НЕТ":"SUPPORTED / NOT"}</small>
        <b>{row.supported} / {row.unsupported}</b>
      </div>
      <div>
        <small>{ru?"95% ИНТЕРВАЛ ДОЛИ":"95% SUPPORT RANGE"}</small>
        <b>{enoughForRate && row.observedSupport
          ? percent(row.observedSupport.low,0)+"–"+percent(row.observedSupport.high,0)
          : "N < 30"}</b>
      </div>
      <div>
        <small>{ru?"СОПОСТАВЛЕНО С PEERS":"PEER-MATCHED"}</small>
        <b>{row.paired} / {row.observed}</b>
      </div>
    </div>
    <div className="veto-peer-score__delta">
      <div>
        <span>{ru?"МЕДИАНА ПРЕВЫШЕНИЯ НАД PEERS":"MEDIAN EXCESS VS MATCHED PEERS"}</span>
        <b>{enoughForPeers?signed(row.medianExcessMovePct):"N < 30"}</b>
      </div>
      <p>{ru?"Движение цены ДО комиссий; не доходность стратегии.":"Gross price move only; not strategy P&L."}</p>
    </div>
  </article>;
}

export function DiscoveryPeerScorecards({cases,outcomes}:{
  cases:ResearchCase[];outcomes:ResearchOutcome[];
}){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const peers=usePublicEvidence<PeerBenchmark>(
    "/veto_discovery_sr_peer_benchmarks?select=hypothesis_id,evaluation,baseline_peer_count,matched_peer_count,peer_median_move_pct,target_move_pct,relative_move_pct,assessed_at&order=assessed_at.desc&limit=100",
    25_000,
  );
  const rows=useMemo(()=>summarizeDiscoveryResearch(cases,outcomes,peers.rows),
    [cases,outcomes,peers.rows]);
  const overall=rows[0]!;
  const error=peers.transport==="MISSING_ENV"||peers.transport==="DEGRADED";
  return <div className="veto-peer-score" aria-labelledby="veto-peer-score-title">
    <div className="veto-peer-score__header">
      <div>
        <span className="veto-peer-score__eyebrow"><GitCompareArrows size={15}/>
          VETO / FROZEN PEER CONTROL / 02</span>
        <h4 id="veto-peer-score-title">{ru?"Научная проверка против контрольной группы":"Prospective test against matched market peers"}</h4>
        <p>{ru
          ? "Для каждой гипотезы контрольная группа выбирается по рыночным данным, полученным в момент её регистрации. Затем сравниваем движение исходного актива и тех же активов в ОДНОМ будущем пакете котировок."
          : "Peer eligibility is fixed from the same source batch as hypothesis registration. At outcome time, the target and its original eligible peers are compared using the SAME future market response."}</p>
      </div>
      <span className="veto-peer-score__qualification" data-qualified="false"><ShieldAlert size={15}/>
        {ru?"НЕ ДОКАЗАНО ALPHA":"NO VALIDATED ALPHA"}
      </span>
    </div>
    {error ? <div role="status" className="veto-peer-score__transport">
      <ShieldAlert size={16}/> {ru?"Нельзя подтвердить чтение контрольных наблюдений — статистика скрыта.":"Peer-control read unavailable; do not trust or display statistics."}
    </div> : <>
      <div className="veto-peer-score__cards">
        {rows.map(row=><QualityCard key={row.pattern} row={row} ru={ru}/>)}
      </div>
      <div className="veto-peer-score__facts">
        <span><FlaskConical size={15}/>{ru?"Незрелых случаев":"Pending outcomes"} <b>{overall.pending}</b></span>
        <span><ShieldCheck size={15}/>{ru?"Парных наблюдений":"Matched peers"} <b>{overall.paired}</b></span>
        <span><Braces size={15}/>{ru?"Нет достаточных peers":"Insufficient peers"} <b>{overall.insufficientPeers}</b></span>
        <span>{ru?"Область просмотра: последние 100 зарегистрированных случаев; это не вся история.":"Window: 100 latest registered cases; not an all-time performance claim."}</span>
      </div>
    </>}
    <div className="veto-peer-score__limitations">
      <strong><ShieldAlert size={15}/>{ru?"ГРАНИЦЫ ДОКАЗАТЕЛЬСТВ":"SCIENTIFIC EVIDENCE LIMITS"}</strong>
      <p>{ru
        ? "Доля подтверждений — не вероятность выигрыша. Интервал Уилсона появляется только при N≥30 состоявшихся наблюдениях и не исправляет временную зависимость данных. Для медианы превышения нужен N≥30 сопоставленных случаев. Это один источник, без случайной контрольной выборки и независимого holdout; реальных сделок нет. До комиссий, проскальзывания, funding и лимитов ликвидности."
        : "The support fraction is NOT a probability of winning. Wilson ranges require ≥30 observed outcomes and do not correct serial dependence. Median excess requires ≥30 paired cases. This is one venue, without randomized controls or an independent holdout. No orders; all moves exclude fees, slippage, funding and liquidity constraints."}</p>
      <small>veto-peer-matched-control-v1 · {ru?"ТОЛЬКО ПРОСПЕКТИВНЫЕ НАБЛЮДЕНИЯ":"FUTURE-ONLY RECEIPTS"} · {ru?"НЕ ПРИГОДНО ДЛЯ РЕАЛЬНЫХ ОРДЕРОВ":"NOT TRADE ADMISSION"}</small>
    </div>
  </div>;
}
