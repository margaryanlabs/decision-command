import type {HistoricalCandleForensics} from "@/domain/veto-historical-candle-forensics";
import {VetoExactCandleEvidence} from "./veto-exact-candle-evidence";
import {formatVetoPrice} from "@/domain/veto-price-format";
export function VetoHistoricalCandleForensics({forensic,source,ru}:{forensic:HistoricalCandleForensics|null;source:string;ru:boolean}){
 return <section data-veto-historical-forensics>
        <strong>{ru?"СТРУКТУРА НА МОМЕНТ ЗАКРЫТИЯ":"STRUCTURE AT CANDLE CLOSE"}</strong>
        {!forensic?<p role="status">{ru?"Недостаточно непрерывных проверенных данных для реконструкции.":"Insufficient contiguous verified data for reconstruction."}</p>:<>
          <small>{ru?"Пересчёт на закрытой истории до этой свечи включительно":"Recomputed using closed history through this candle"} · {forensic.historyBars}</small>
          {forensic.level?<p>{ru?"Ближайшая реконструированная зона":"Nearest reconstructed zone"} · {forensic.level.kind==="support"?(ru?"Поддержка":"Support"):(ru?"Сопротивление":"Resistance")} {formatVetoPrice(forensic.level.price)} · {forensic.distance===null?"—":forensic.distance.toFixed(2)+"%"}</p>:<p>{ru?"Подтверждённой зоны нет.":"No confirmed zone available."}</p>}
          {!forensic.structureReady?<p>{ru?"Структурные события требуют больше истории.":"Structural events require more history."}</p>:forensic.events.length===0?<p>{ru?"Нет подтверждённой записи события на этой свече.":"No verified event receipt on this candle."}</p>:forensic.events.map((event,i)=><div key={event.kind+":"+i}>
            <strong>{event.kind.startsWith("SHIFT")?(ru?"Кандидат смены структуры":"Structure shift candidate"):event.kind} · {formatVetoPrice(event.pivotPrice)}</strong>
            <VetoExactCandleEvidence bar={event.evidence.pivot} source={source} ru={ru} label={ru?"Свеча swing":"Swing candle"}/>
            <VetoExactCandleEvidence bar={event.evidence.confirmation} source={source} ru={ru} label={ru?"Подтверждение swing":"Swing confirmation"}/>
            <VetoExactCandleEvidence bar={event.evidence.event} source={source} ru={ru} label={ru?"Свеча пробоя":"Break candle"}/>
          </div>)}
          <small>{ru?"Реконструкция по текущей загруженной истории, не архив ранее показанного сигнала.":"Reconstruction from loaded history, not an archive of a previously displayed signal."}</small>
        </>}
      </section>;
}
