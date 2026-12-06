import {useState} from "react";
import {timeMachineEntries,historicalDialogueSelection} from "./time-machine.mjs";
export function DialogueTimeMachine({turns,ru,renderAnswer}){
 const [open,setOpen]=useState(false),[selection,setSelection]=useState(null);
 const entries=timeMachineEntries(turns),chosen=historicalDialogueSelection(turns,selection);
 const t=(en,r)=>ru?r:en;
 if(!entries.length)return null;
 return <section className="vai-research-card" data-time-machine="dialogue-only">
  <button className="eye-watch" type="button" aria-expanded={open} onClick={()=>{setOpen(v=>!v);setSelection(null)}}>AI Time Machine · {t("Past answers","Прошлые ответы")}</button>
  {open&&<>
   <p>{t("Reopen an original answer from this dialogue without refreshing evidence or running AI again.","Откройте исходный ответ из этого диалога без обновления доказательств или повторного запуска AI.")}</p>
   <label>{t("Research entry","Исследование")} <select value={chosen?String(selection.index):""} onChange={e=>setSelection(entries.find(x=>String(x.index)===e.target.value)??null)}><option value="">{t("Choose an answer","Выберите ответ")}</option>{entries.map(e=><option key={e.index} value={String(e.index)}>{e.index+1} · {e.turn.asset} · {e.turn.question.slice(0,80)}</option>)}</select></label>
   {chosen&&<div className="research-archive-answer" key={selection.index+":"+String(chosen.id)}><small>{t("Historical read-only view · original response, not reconstructed historical data","Исторический просмотр · исходный ответ, не реконструкция исторических данных")}</small><p style={{overflowWrap:"anywhere"}}>{chosen.question}</p>{renderAnswer(chosen)}<button className="eye-watch" type="button" onClick={()=>setSelection(null)}>{t("Close historical answer","Закрыть исторический ответ")}</button></div>}
   <small>{t("Limited to loaded dialogue entries. No arbitrary historical date, new market request or execution authority.","Только загруженные записи диалога. Нет произвольной исторической даты, нового рыночного запроса или полномочий исполнения.")}</small>
  </>}
 </section>;
}
