import {projectSentinelInbox,type InboxKind} from "@/domain/veto-copilot-inbox.mjs";
import type {SentinelSnapshot,SentinelSymbol} from "@/domain/veto-ai-sentinel";

const labels:Record<InboxKind,[string,string]>={
 CONFIRMED:["Condition confirmed","Условие подтверждено"],
 INVALIDATED:["Condition invalidated","Условие отмены достигнуто"],
 EXPIRED:["Horizon completed without exit","Срок завершён без выхода"],
 DATA_GAP:["Observation gap","Пропуск наблюдений"],
 CANCELLED:["Watch cancelled","Наблюдение отменено"],
 MONITORING_DISABLED:["Monitoring disabled","Мониторинг отключён"],
 DATA_OVERDUE:["Data overdue","Данные задерживаются"]
};
export function SentinelInbox({snapshot,symbol,verified,now,ru}:{snapshot:SentinelSnapshot|null;symbol:SentinelSymbol;verified:boolean;now:number;ru:boolean}){
 const result=projectSentinelInbox(snapshot,symbol,verified,now);
 const tr=(en:string,r:string)=>ru?r:en;
 const date=(ms:number)=>new Date(ms).toISOString();
 const number=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:12}).format(v);
 return <section className="vcp-action-preview" data-veto-sentinel-inbox data-inbox-status={result.status}>
  <strong>{tr("Watch results","Результаты наблюдений")}</strong>
  <small>{symbol} · Binance.US Spot 1H · {tr("Server snapshot only; not a delivery history or proof of worker liveness.","Только серверный снимок; не история доставки и не доказательство работы worker.")}</small>
  {result.status!=="SNAPSHOT"?<p role="status">{result.status==="INVALID"?tr("Inconsistent watch evidence. Results withheld.","Противоречивые доказательства наблюдения. Результаты скрыты."):tr("Refresh the authenticated list to view results.","Обновите авторизованный список для просмотра результатов.")}</p>:<>
   <small>{tr("Snapshot","Снимок")}: {date(snapshot!.now_ms)}</small>
   {!result.items.length&&<p>{tr("No results or warnings in the returned watch list.","В полученном списке нет результатов или предупреждений.")}</p>}
   {result.items.map(item=><div key={item.id} data-inbox-kind={item.kind} data-inbox-priority={item.priority}>
    <strong>{labels[item.kind][ru?1:0]}</strong>
    <small>{item.symbol} · {item.source}</small>
    <small>{tr("Last observed close (not notification time)","Последнее наблюдаемое закрытие (не время уведомления)")}: {date(item.lastObservedMs)} · {number(item.lastClose)} USDT</small>
    <small>{tr("Confirm","Подтверждение")} {item.direction==="UP"?">":"<"} {number(item.confirmation)} · {tr("Invalidate","Отмена")} {item.direction==="UP"?"<":">"} {number(item.invalidation)}</small>
    <details><summary>{tr("Evidence and watch ID","Доказательство и ID наблюдения")}</summary><small>{item.evidenceId}</small><small>{item.watchId}</small></details>
    <small>{tr("Condition result or data status, not hypothesis proof or trade advice.","Результат условия или статус данных, не доказательство гипотезы и не торговая рекомендация.")}</small>
   </div>)}
  </>}
 </section>;
}
