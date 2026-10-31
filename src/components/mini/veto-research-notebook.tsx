/** A client-memory-only notebook. Not an agent, signal, data source or storage service. */
import { useRef, useState } from "react";
import { BookOpen, Plus, ShieldCheck, Trash2 } from "lucide-react";
import "./veto-research-notebook.css";

type ObservationTopic = "CHART" | "EYE" | "OTHER";
type Observation = { id: number; topic: ObservationTopic; asset: string; note: string };

const say=(ru:boolean,rus:string,en:string)=>ru?rus:en;
const MAX_NOTES=12;

export function VetoResearchNotebook({ ru, currentSymbol }: { ru:boolean; currentSymbol:string }) {
  const [topic,setTopic]=useState<ObservationTopic>("CHART");
  const [note,setNote]=useState("");
  const [records,setRecords]=useState<Observation[]>([]);
  const nextId=useRef(1);
  const add=()=>{
    const value=note.trim().slice(0,300);
    if(!value || records.length>=MAX_NOTES)return;
    const id=nextId.current++;
    setRecords(prev=>prev.length>=MAX_NOTES?prev:[{
      id,topic,asset:topic==="CHART"?currentSymbol:"—",note:value,
    },...prev]);
    setNote("");
  };
  return <section className="vc-notebook" aria-label={say(ru,"Исследовательский дневник","Research notebook")}>
    <header className="vc-notebook__header">
      <div className="vc-notebook__icon"><BookOpen size={21}/></div>
      <div><small>VETO / RESEARCH NOTEBOOK</small>
        <h3>{say(ru,"Дневник наблюдений","Observation notebook")}</h3>
        <p>{say(ru,
          "Запиши собственную гипотезу после Chart или EYE. Запись не проверяется движком и не является сигналом.",
          "Record your own hypothesis after Chart or EYE. Notes are not engine-verified trade signals.")}</p>
      </div>
    </header>
    <div className="vc-notebook__scope"><ShieldCheck size={15}/>
      {say(ru,"Только в памяти этой страницы · исчезнет после перезагрузки",
        "This page's memory only · clears on reload")}</div>
    <div className="vc-notebook__topics" role="group" aria-label={say(ru,"Тип наблюдения","Observation type")}>
      {(["CHART","EYE","OTHER"] as const).map(value=>
        <button type="button" key={value} aria-pressed={topic===value} onClick={()=>setTopic(value)}>
          {value==="OTHER"?say(ru,"Своё","Manual"):value}</button>)}
    </div>
    <label className="vc-notebook__entry">
      <span>{say(ru,"Моё наблюдение (неподтверждённое)","My observation (unverified)")}</span>
      <textarea value={note} maxLength={300} rows={3} onChange={e=>setNote(e.currentTarget.value)}
        placeholder={say(ru,"Что заметил? Какой источник нужно проверить?",
          "What did you observe? What source needs verification?")}/>
    </label>
    <button type="button" className="vc-notebook__add"
      disabled={!note.trim()||records.length>=MAX_NOTES} onClick={add}>
      <Plus size={18}/>{say(ru,"Добавить заметку","Add note")}
      <small>{records.length}/{MAX_NOTES}</small>
    </button>
    {records.length>0?<div className="vc-notebook__records">
      <div className="vc-notebook__list-title">
        <b>{say(ru,"Текущая сессия","Current session")}</b>
        <button type="button" onClick={()=>setRecords([])}><Trash2 size={14}/>
          {say(ru,"Очистить","Clear")}</button>
      </div>
      <ol>{records.map(record=><li key={record.id}>
        <div><span>{record.topic}{record.topic==="CHART"?" · "+record.asset:""} ·
          {say(ru,"личная заметка","user note")}</span>
          <button type="button" onClick={()=>setRecords(prev=>prev.filter(x=>x.id!==record.id))}
            aria-label={say(ru,"Удалить заметку","Delete note")}><Trash2 size={15}/></button>
        </div>
        <p>{record.note}</p>
      </li>)}</ol>
    </div>:<p className="vc-notebook__empty">
      {say(ru,"Пока нет заметок. VETO не создаёт выдуманные наблюдения.",
        "No notes yet. VETO does not generate fabricated observations.")}</p>}
  </section>;
}
