import {useMemo,useState} from "react";
import {useVetoEyeLiveContext} from "../veto-eye-lite-context";
import {useEyeLiteMarketReport} from "../veto-eye-market-lens";
import {useEyeEvidenceClock} from "../use-eye-evidence-clock";
import {buildEyeGlobalDesk,type EyeGlobalLensId} from "@/domain/eye-global-research";
import {atlasStream} from "@/domain/veto-atlas-stream";
export function VetoGenesisAtlasPreview({ru}:{ru:boolean}){
 const {data,state,reload}=useVetoEyeLiveContext();
 const {report,state:marketState}=useEyeLiteMarketReport("BTC");
 const now=useEyeEvidenceClock();
 const desk=useMemo(()=>buildEyeGlobalDesk(data,state,report,marketState,now,"BTC"),[data,state,report,marketState,now]);
 const [topic,setTopic]=useState<EyeGlobalLensId|"ALL">("ALL");
 const [selected,setSelected]=useState<string|null>(null);
 const rows=atlasStream(desk,now,topic).slice(0,5);
 const item=rows.find(r=>r.url===selected);
 const lensName=(id:EyeGlobalLensId)=>{const lens=desk.lanes.find(l=>l.id===id);return lens?(ru?lens.titleRu:lens.titleEn):id;};
 return <div className="genesis-atlas-preview" data-genesis-atlas-stream>
 <div className="genesis-proof-tabs"><button type="button" aria-pressed={topic==="ALL"} onClick={()=>{setTopic("ALL");setSelected(null);}}>{ru?"Все":"All"}</button>{desk.lanes.map(l=><button type="button" key={l.id} aria-pressed={topic===l.id} onClick={()=>{setTopic(l.id);setSelected(null);}}>{ru?l.titleRu:l.titleEn}</button>)}</div>
 <p role="status">{state==="loading"?(ru?"Загрузка источников…":"Loading sources…"):desk.sourceIsFresh?(ru?"Актуальный снимок источников":"Current source snapshot"):(ru?"Актуальные источники недоступны":"Current sources unavailable")} · {rows.length}</p>
 <button type="button" className="genesis-link" onClick={()=>{setSelected(null);reload();}}>{ru?"Обновить":"Refresh"}</button>
 {rows.map(r=><button type="button" className="genesis-atlas-row" key={r.url} aria-pressed={r.url===selected} onClick={()=>setSelected(r.url)}><strong>{r.title}</strong><small>{r.source} · {new Date(r.observedAt).toISOString()} · {r.clock==="PUBLISHER_PUBLISHED"?(ru?"Публикация":"Published"):(ru?"Обнаружено":"Indexed")}</small></button>)}
 {item&&<div className="genesis-proof-focus"><strong>{ru?"Тематические связи":"Topic connections"}</strong><p>{item.lenses.map(lensName).join(" · ")}</p><a href={item.url} target="_blank" rel="noopener noreferrer">{ru?"Первоисточник":"Original source"}</a><p>{ru?"Классификация тем не доказывает причинность или влияние на цену.":"Topic classification does not prove causality or price impact."}</p></div>}
 </div>;
}
