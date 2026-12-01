import {useRef,useState} from "react";
import {History} from "lucide-react";
import {getPublicWorldReplay} from "./world-feed.functions";
import {parseEyeReplayUtc,type EyeReplaySnapshot} from "@/domain/eye-event-replay";

const utc=(at:number)=>new Date(at).toISOString().slice(0,19).replace("T"," ")+" UTC";
export function EyeEventTimeMachine({ru}:{ru:boolean}){
  const [value,setValue]=useState("");
  const [result,setResult]=useState<EyeReplaySnapshot|null>(null);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState(false);
  const revision=useRef(0);
  const tr=(r:string,e:string)=>ru?r:e;
  async function open(){
    const at=parseEyeReplayUtc(value);
    const token=++revision.current;
    setResult(null);setError(false);
    if(at===null||at>Date.now()){setError(true);setPending(false);return;}
    setPending(true);
    try{
      const data=await getPublicWorldReplay({data:{asOf:at}});
      if(token!==revision.current)return;
      if(!data||data.requestedAt!==at)setError(true);
      else setResult(data);
    }catch{if(token===revision.current)setError(true);}
    finally{if(token===revision.current)setPending(false);}
  }
  return <section className="veto-eye-tm" aria-label="Global Time Machine">
    <header className="veto-eye-tool-heading"><span className="veto-eye-tool-icon"><History size={19} aria-hidden="true"/></span><div><strong>{tr("Машина времени","Time Machine")}</strong><p>{tr("Исторические снимки NASA / USGS отдельно от карты.","Historical NASA / USGS snapshots, separate from the globe.")}</p></div></header>
    <div className="veto-eye-tm__controls">
      <label>{tr("Дата и время (UTC)","Date and time (UTC)")}<input type="datetime-local" value={value} onChange={e=>{revision.current++;setValue(e.target.value);setResult(null);setPending(false);setError(false);}}/></label>
      <button className="veto-eye-tool-primary" type="button" disabled={pending||!value} onClick={()=>void open()}>{pending?tr("Загрузка…","Loading…"):tr("Открыть снимок","Open snapshot")}</button>
      <button type="button" onClick={()=>{revision.current++;setValue("");setResult(null);setError(false);setPending(false);}}>{tr("Закрыть","Clear")}</button>
    </div>
    <p className="veto-eye-tm__note">{tr("История хранится в памяти одного сервера, до 256 снимков. Перезапуск очищает её. Это не полный архив мира и не непрерывная запись.","History is process-local, up to 256 captures. A restart clears it. Not a complete world archive or continuous recording.")}</p>
    <div role="status" aria-live="polite">
      {error&&<p>{tr("Снимок недоступен или время некорректно.","Snapshot unavailable or invalid time.")}</p>}
      {result&&<p>{tr("Запрошено: ","Requested: ")}{utc(result.requestedAt)} · {result.state==="AVAILABLE"&&result.capturedAt!==null?tr("Получено: ","Captured: ")+utc(result.capturedAt):result.state==="OUTSIDE_RETENTION"?tr("Вне сохранённого окна","Outside retained window"):tr("Нет снимка на этот момент","No capture at this time")}</p>}
    </div>
    {result?.snapshot&&<>
      <div className="veto-eye-tm__sources">{result.snapshot.feeds.map(f=><span key={f.source}>{f.source} · {f.state==="ready"?tr("Получено","Collected"):tr("Недоступно","Unavailable")} · {f.count}</span>)}</div>
      <p>{tr("Наблюдений: ","Observations: ")}{result.snapshot.events.length}. {tr("Рыночные реакции и публикации регуляторов не архивируются здесь.","Market reactions and policy publications are not archived here.")}</p>
      <div className="veto-eye-tm__list">{result.snapshot.events.map(e=><article key={e.id}><strong>{e.title}</strong><small>{e.source} · {utc(e.observedAt)}</small><a href={e.sourceUrl} target="_blank" rel="noopener noreferrer">{tr("Источник","Source")}</a></article>)}</div>
    </>}
  </section>;
}
