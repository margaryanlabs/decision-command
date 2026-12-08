import {useRef,type ReactNode} from "react";
import {receiptReplayHref} from "@/domain/veto-global-continuity";
import {LIBRARY_FILTERS,type LibraryFilter} from "@/domain/veto-intelligence-library";
import {resolveLibrarySelection,libraryReceiptStatus} from "@/domain/veto-library-navigation";
type Row={receipt_id:string;symbol:string;timeframe:string;recorded_at:string;source?:unknown;observed_close_at?:unknown;outcomes:readonly {result:string}[]};
const labels={ALL:["Все записи","All receipts"],PENDING:["Ожидают проверки","Pending"],ASSESSED:["Исход наблюдался","Assessed"],CENSORED:["Недостаточно данных","Insufficient evidence"],MIXED:["Смешанные исходы","Mixed outcomes"]} as const;
type Props<T extends Row>={ru:boolean;rows:readonly T[]|null;filter:LibraryFilter;query:string;total:number;selectedId:string|null;onFilter:(f:LibraryFilter)=>void;onQuery:(q:string)=>void;onSelect:(id:string|null)=>void;onExport:()=>void;exportMessage:string;renderDetail:(row:T)=>ReactNode};
export function VetoLibraryNavigation<T extends Row>({ru,rows,filter,query,total,selectedId,onFilter,onQuery,onSelect,onExport,exportMessage,renderDetail}:Props<T>){
 const selected=resolveLibrarySelection(rows,selectedId);
 const replayHref=selected?receiptReplayHref(selected,ru,Date.now()):null;
 const heading=useRef<HTMLHeadingElement>(null);
 const search=useRef<HTMLInputElement>(null);
 const buttons=useRef(new Map<string,HTMLButtonElement>());
 const label=(f:keyof typeof labels)=>labels[f][ru?0:1];
 function open(id:string){onSelect(id);requestAnimationFrame(()=>heading.current?.focus());}
 function back(){const id=selected?.receipt_id;onSelect(null);requestAnimationFrame(()=>{const button=id?buttons.current.get(id):null;(button??search.current)?.focus();});}
 return <section className="vl-navigation" data-library-navigation aria-label={ru?"Библиотека решений":"Decision library"}>
  <div className="vl-toolbar">
   <label>{ru?"Поиск по рынку, ID, дате, исходу":"Search market, ID, date, outcome"}<input ref={search} type="search" value={query} maxLength={160} onChange={e=>onQuery(e.target.value)}/></label>
   <button type="button" disabled={!rows?.length} onClick={onExport}>{ru?"Экспорт индекса JSON":"Export index JSON"}</button>
   {exportMessage&&<p role="alert">{exportMessage}</p>}
  </div>
  <div className="vl-layout" data-document-open={Boolean(selected)}>
   <nav className="vl-categories" aria-label={ru?"Категории исходов":"Outcome categories"}>
    <h4>{ru?"Категории":"Categories"}</h4>
    {LIBRARY_FILTERS.map(f=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>onFilter(f)}>{label(f)}</button>)}
   </nav>
   <section className="vl-list" aria-label={ru?"Список записей":"Receipt list"}>
    <header><h4>{ru?"Исследования":"Research"}</h4><p role="status">{rows===null?(ru?"Индекс не подтверждён":"Index withheld"):(ru?"Показано: ":"Showing: ")+rows.length+" / "+total}</p></header>
    {rows?.length===0&&<p>{ru?"Нет совпадений в полученном индексе.":"No matching receipts in the returned index."}</p>}
    {rows?.map(row=><button className="vl-receipt" type="button" key={row.receipt_id} ref={el=>{if(el)buttons.current.set(row.receipt_id,el);else buttons.current.delete(row.receipt_id);}} aria-pressed={selected?.receipt_id===row.receipt_id} onClick={()=>open(row.receipt_id)}>
     <strong>{row.symbol} · {row.timeframe}</strong>
     <small>{label(libraryReceiptStatus(row))}</small>
     <time dateTime={row.recorded_at}>{new Date(row.recorded_at).toLocaleString(ru?"ru-RU":"en-GB",{dateStyle:"short",timeStyle:"short",timeZone:"UTC"})} UTC</time>
    </button>)}
   </section>
   <section className="vl-detail" aria-label={ru?"Документ исследования":"Research document"}>
    {selected?<><button type="button" className="vl-back" onClick={back}>{ru?"← К списку":"← Back to list"}</button><h4 ref={heading} tabIndex={-1}>{selected.symbol} · {selected.timeframe}</h4>{replayHref?<a className="vi-action" href={replayHref} referrerPolicy="no-referrer">{ru?"Открыть историческое закрытие в Charts":"Open historical close in Charts"}</a>:<p>{ru?"Точная ссылка Replay недоступна: источник или закрытие не подтверждены.":"Exact Replay link unavailable: source or close unconfirmed."}</p>}<small>{ru?"Передаются только рынок, интервал и время свечи; данные могут отличаться от сохранённого исследования.":"Only market, interval and candle time are passed; retrieved data may differ from saved research."}</small><div key={selected.receipt_id}>{renderDetail(selected)}</div></>:<p>{ru?"Выберите запись, чтобы открыть документ и паспорт доказательств.":"Select a receipt to open its document and evidence passport."}</p>}
   </section>
  </div>
  <p>{ru?"Последние 20 серверных записей, не полная история. Экспорт — индекс; удаление квитанций недоступно.":"Latest 20 server receipts, not full history. Export is an index; receipt deletion is unavailable."}</p>
 </section>;
}
