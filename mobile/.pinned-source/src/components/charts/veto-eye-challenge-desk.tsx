import {Activity,ArrowDownUp,GitBranch,ShieldAlert,ShieldCheck} from "lucide-react";
import {buildEyeChallengeDesk,type EyeChallengeCard} from "@/domain/eye-hypothesis-challenge";
import type {EyePulse} from "@/domain/eye-market-pulse";
import type {EyeAutopsySnapshot} from "@/domain/eye-market-autopsy";
import "./veto-eye-challenge-desk.css";

const format=(n:number|null)=>n===null?"—":(n>=0?"+":"")+n.toFixed(2)+"%";
function contentOf(card:EyeChallengeCard,ru:boolean){
  if(card.id==="BROAD_PARTICIPATION")return {
    title:ru?"Общее движение рынка":"Broad market participation",
    question:ru?"Выбранный актив движется вместе с другими крипторынками?":"Does this asset move with other crypto markets?",
    finding:card.status==="INSUFFICIENT_EVIDENCE"?
      (ru?"Недостаточно сопоставимых рыночных наблюдений.":"Not enough comparable peer observations."):
      (ru?card.counts.same+" в одном направлении, "+card.counts.opposite+" в противоположном, из "+card.counts.compared+" наблюдаемых.":card.counts.same+" moving together, "+card.counts.opposite+" in the opposite direction, among "+card.counts.compared+" observed peers."),
    challenge:ru?"Сходное направление не доказывает общего макрофактора. Проверить корреляцию часовых доходностей, временную последовательность и независимые рынки.":"Similar price direction does not establish a common macro driver. Test aligned returns, timing and independent markets."
  };
  if(card.id==="ASSET_CATALYST")return {
    title:ru?"Событие конкретного актива":"Asset-specific catalyst",
    question:ru?"Есть ли событие, непосредственно связанное с активом?":"Is there an event explicitly naming the asset?",
    finding:card.status==="INSUFFICIENT_EVIDENCE"?
      (ru?"Актуальная лента источников недоступна.":"Current source feed unavailable."):
      card.counts.directMentions>0
      ?(ru?"Прямых упоминаний: "+card.counts.directMentions+". Само упоминание не доказывает влияние.":"Direct headline mentions: "+card.counts.directMentions+". A mention is not proof of impact.")
      :(ru?"В доступной выборке нет прямого упоминания. Это не доказывает отсутствие события.":"No direct mention in the retrieved sample. This does not prove no catalyst exists."),
    challenge:ru?"Измерить движение до и после отметки источника. Проверить, когда событие впервые стало известно рынку, и альтернативные причины.":"Measure before/after the source clock. Verify when information became known and investigate alternative explanations."
  };
  return {
    title:ru?"Противоречие временных горизонтов":"Timeframe contradiction",
    question:ru?"Последние 4 часа соответствуют движению за 24 часа?":"Does the last 4h move agree with the 24h move?",
    finding:card.status==="INSUFFICIENT_EVIDENCE"?
      (ru?"Не хватает подтверждённых закрытых свечей.":"Insufficient verified closed-candle history."):
      (ru?"4H: "+format(card.observed.change4hPct)+" · 24H: "+format(card.observed.change24hPct):
        "4H: "+format(card.observed.change4hPct)+" · 24H: "+format(card.observed.change24hPct)),
    challenge:ru?"Противоположные направления могут означать коррекцию, но не подтверждают разворот. Нужны объёмы, структура и последующие закрытия.":"Opposite directions may reflect a pullback, but cannot confirm reversal. Check volume, structure and subsequent closes."
  };
}
function statusLabel(card:EyeChallengeCard,ru:boolean){
  switch(card.status){
    case "DIRECTIONALLY_ALIGNED":return ru?"Движение совпадает":"Directional alignment";
    case "MIXED_PEER_DIRECTIONS":return ru?"Противоречивые движения":"Mixed evidence";
    case "DIRECT_HEADLINE_MENTIONS":return ru?"Есть прямые упоминания":"Source mentions";
    case "NO_DIRECT_MENTIONS":return ru?"Упоминания не найдены":"No direct mentions";
    case "TIMEFRAME_DIVERGENCE":return ru?"Разные направления":"Timeframe divergence";
    case "TIMEFRAME_ALIGNMENT":return ru?"Согласованные горизонты":"Timeframes aligned";
    default:return ru?"Не хватает доказательств":"Insufficient evidence";
  }
}
export function VetoEyeChallengeDesk({
  ru,pulse,autopsy
}:{
  ru:boolean;pulse:EyePulse;autopsy:EyeAutopsySnapshot|null;
}){
  const cards=buildEyeChallengeDesk(pulse,autopsy);
  return <section className="vel-challenge-root" aria-label={ru?"Проверка рыночных гипотез":"Market hypothesis challenge"}>
    <header className="vel-challenge-header">
      <div>
        <span className="vel-challenge-kicker"><ShieldAlert size={15} aria-hidden="true"/> VETO / CHALLENGE DESK</span>
        <h3>{ru?"Что подтверждает движение — и что ему противоречит?":"What supports the move — and what challenges it?"}</h3>
        <p>{ru?"Три независимые проверяемые версии. Доказательства отделены от объяснений.":"Three testable research questions. Observations are separated from explanations."}</p>
      </div>
    </header>
    <div className="vel-challenge-grid">
      {cards.map(card=>{
        const copy=contentOf(card,ru);
        return <article className="vel-challenge-card" key={card.id}>
          <div className="vel-challenge-card-top">
            <span><GitBranch size={13} aria-hidden="true"/>{copy.title}</span>
            <small data-status={card.status}>{statusLabel(card,ru)}</small>
          </div>
          <strong>{copy.question}</strong>
          <div className="vel-challenge-evidence">
            <span><Activity size={13} aria-hidden="true"/>{ru?"Наблюдение":"Observation"}</span>
            <p>{copy.finding}</p>
          </div>
          <details>
            <summary><ArrowDownUp size={13} aria-hidden="true"/>{ru?"Проверить противоположную версию":"Challenge this interpretation"}</summary>
            <p>{copy.challenge}</p>
          </details>
        </article>;
      })}
    </div>
    <footer className="vel-challenge-disclosure">
      <ShieldCheck size={14} aria-hidden="true"/>
      {ru?"Результаты основаны только на доступных наблюдениях Hyperliquid и заголовках источников. Это план проверки гипотез, а не оценка вероятности, доказанная причина или торговый сигнал.":"Only sourced headlines and observed Hyperliquid data are used. These are falsification prompts, not probabilities, proven causes or trade signals."}
    </footer>
  </section>;
}
