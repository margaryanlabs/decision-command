import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Landmark, MapPin, ShieldAlert, Activity, TrendingUp } from "lucide-react";
import { getPublicPolicyPublications, getMeasuredPolicyReaction } from "./policy-news.functions";
import type { PolicyPublication, PolicySnapshot, PolicyMarketReaction } from "@/domain/world-policy-evidence";
import { withinEyeWindow, type EyeReplayWindow } from "@/domain/eye-event-research";
import "./world-policy-desk.css";

const sourceLabel:Record<PolicyPublication["source"],string>={
  FED_MONETARY:"Federal Reserve · Monetary Policy",
  EU_SANCTIONS_GUIDANCE:"European Commission · Sanctions Guidance",
};
const fmt=(x:number,ru:boolean)=>new Date(x).toLocaleString(ru?"ru-RU":"en-US",{
  year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",
  timeZone:"UTC",
})+" UTC";
type State="LOADING"|"READY"|"ERROR";

export function WorldPolicyDesk({ru,onSelect,onPublications,replayWindow=null,selectedPolicyId=null}:{
  ru:boolean;onSelect:(record:PolicyPublication)=>void;onPublications:(records:PolicyPublication[])=>void;
  replayWindow?:EyeReplayWindow;selectedPolicyId?:string|null;
}){
  const [state,setState]=useState<State>("LOADING");
  const [snapshot,setSnapshot]=useState<PolicySnapshot|null>(null);
  const [selected,setSelected]=useState<PolicyPublication|null>(null);
  const [reaction,setReaction]=useState<PolicyMarketReaction|null>(null);
  const [measuring,setMeasuring]=useState(false);
  const pendingId=useRef("");
  useEffect(()=>{
    let alive=true;
    const load=async()=>{
      try{
        const result=await getPublicPolicyPublications();
        if(!alive)return;
        setSnapshot(result);onPublications(result.publications);setState("READY");
      }catch{
        if(alive){setState("ERROR");setSnapshot(null);onPublications([]);}
      }
    };
    void load();
    const interval=window.setInterval(()=>{void load();},10*60*1000);
    return()=>{alive=false;window.clearInterval(interval);};
  },[]);
  const events=(snapshot?.publications??[]).filter(p=>withinEyeWindow(p.publishedAt,replayWindow));
  const activeSelected=events.find(p=>p.id===selectedPolicyId) ??
    (selected?events.find(p=>p.id===selected.id):null) ?? null;
  useEffect(()=>{
    pendingId.current="";
    setReaction(null);
    setMeasuring(false);
  },[selectedPolicyId,replayWindow?.start]);
  const failed=state==="ERROR"||(snapshot?.feeds.every(x=>x.state==="ERROR")??false);
  const select=(record:PolicyPublication)=>{
    setSelected(record);setReaction(null);onSelect(record);
    pendingId.current=record.id;
  };
  const measure=async()=>{
    if(!activeSelected||measuring)return;
    setMeasuring(true);
    const id=activeSelected.id;pendingId.current=id;
    try{
      const outcome=await getMeasuredPolicyReaction({data:{eventId:id}});
      if(pendingId.current===id)setReaction(outcome);
    }catch{
      if(pendingId.current===id)setReaction({status:"NOT_MEASURED",reason:"Historical source unavailable"});
    }finally{if(pendingId.current===id)setMeasuring(false);}
  };
  return(
    <section id="veto-eye-policy" className="veto-world-policy" aria-label={ru?"Макроэкономические и санкционные публикации":"Economic and sanctions publications"}>
      <header className="veto-world-policy__head">
        <div>
          <span><Landmark size={16} aria-hidden="true"/> VETO EYE / POLICY DOCUMENTS</span>
          <h3>{ru?"Решения регуляторов и санкционные документы":"Monetary policy and sanctions bulletins"}</h3>
          <p>{ru
            ?"Подтверждённые публикации ФРС и обновления санкционных разъяснений Еврокомиссии. Точки на глобусе обозначают место издателя, а не место происшествия или экономического эффекта."
            :"Official Federal Reserve releases and European Commission sanctions guidance updates. Globe pins locate the publisher, not where an incident or market effect occurred."}</p>
        </div>
        <div className="veto-world-policy__status" role="status">
          <strong>{state==="LOADING"?(ru?"Подключение источников":"Connecting feeds"):failed?(ru?"Источники недоступны":"Feeds unavailable"):
            (ru?"Документов":"Publications")+" · "+events.length}</strong>
          <small>{snapshot?.feeds.map(f=>f.source+": "+(f.state==="READY"?f.count:"OFFLINE")).join(" · ")??(ru?"Проверяем ФРС и Еврокомиссию":"Checking Fed and European Commission")}</small>
        </div>
      </header>
      {state==="LOADING"?(
        <div className="veto-world-policy__empty" role="status">{ru?"Получаем официальные публикации…":"Fetching official policy publications…"}</div>
      ):events.length===0?(
        <div className="veto-world-policy__empty" role="status">
          {ru?"Подтверждённых свежих документов пока нет или источники недоступны. Демонстрационные события не добавляются.":"No fresh validated documents available. Demo events are never substituted."}
        </div>
      ):(
        <div className="veto-world-policy__layout">
          <div className="veto-world-policy__items">
            {events.slice(0,22).map(p=>(
              <button key={p.id} type="button" onClick={()=>select(p)}
                aria-pressed={activeSelected?.id===p.id} className="veto-world-policy__item">
                <span>{p.source==="FED_MONETARY"?"FED":"EU"}</span>
                <strong>{p.title}</strong>
                <small>{fmt(p.publishedAt,ru)}</small>
              </button>
            ))}
          </div>
          <div className="veto-world-policy__detail">
            {activeSelected?(
              <>
                <span className="veto-world-policy__eyebrow">{sourceLabel[activeSelected.source]}</span>
                <h4>{activeSelected.title}</h4>
                <p><MapPin size={15} aria-hidden="true"/> {ru?"Место издателя":"Publisher location"}: {activeSelected.publisherCity}</p>
                <p>{ru?"Опубликовано":"Published"}: {fmt(activeSelected.publishedAt,ru)}</p>
                <a href={activeSelected.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {ru?"Официальный документ":"Official document"} <ArrowUpRight size={15} aria-hidden="true"/>
                </a>
                <div className="veto-world-policy__reaction">
                  <span><Activity size={15} aria-hidden="true"/> BTC/USDT · {ru?"ДВИЖЕНИЕ ПОСЛЕ ПУБЛИКАЦИИ":"POST-PUBLICATION MOVE"}</span>
                  {reaction?.status==="OBSERVED"?(
                    <>
                      <strong data-direction={reaction.changePct>=0?"up":"down"}>
                        {reaction.changePct>=0?"+":""}{reaction.changePct.toFixed(2)}%
                      </strong>
                      <small>{ru?"60 минут · Binance Spot · реальные минутные свечи":"60 minutes · Binance Spot · observed 1m candles"}</small>
                      <p>{ru?"Это изменение цены после времени публикации, а не доказанное влияние документа.":"This is a price move after publication, not evidence of causation."}</p>
                    </>
                  ):reaction?.status==="NOT_MEASURED"?(
                    <p role="status">{ru?"Не измерено: недоступны проверенные данные для этого временного окна.":"Not measured: valid prices are unavailable for this time window."}</p>
                  ):(
                    <p>{ru?"Расчёт только по подтверждённым историческим котировкам. Никаких оценочных процентов.":"Measured only from validated historical prices. No estimated percentages."}</p>
                  )}
                  <button type="button" onClick={()=>{void measure();}} disabled={measuring}>
                    <TrendingUp size={15} aria-hidden="true"/>
                    {measuring?(ru?"Проверяем котировки…":"Checking historical quotes…"):
                      (ru?"Измерить изменение BTC за 60 минут":"Measure BTC 60-minute change")}
                  </button>
                </div>
              </>
            ):(
              <div className="veto-world-policy__prompt">
                <ShieldAlert size={23} aria-hidden="true"/>
                <strong>{ru?"Выбери подтверждённую публикацию":"Select an official publication"}</strong>
                <p>{ru?"Откроем первоисточник, точку издателя и доступность измерения BTC.":"Inspect the official source, publisher's location and BTC measurement availability."}</p>
              </div>
            )}
          </div>
        </div>
      )}
      <footer>{ru
        ?"Публичные бюллетени регуляторов ≠ полная геополитическая хроника. Санкционные разъяснения ≠ принятие нового пакета санкций. Расчёт +60 минут ≠ причинность или торговое разрешение."
        :"Official bulletins are not comprehensive geopolitical intelligence. Sanctions guidance updates do not mean new sanctions were adopted. A +60m return is neither causality nor trading permission."}</footer>
    </section>
  );
}
