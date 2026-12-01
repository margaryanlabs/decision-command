import {useState} from "react";
import {appendThesisRevision,exportThesisHistory,type ThesisDraft,type ThesisEvidence,type ThesisRevision} from "@/domain/veto-invest-thesis";
import {useI18n} from "@/lib/i18n";
const fields=[["hypothesis","Investment hypothesis","Инвестиционная гипотеза"],["support","Supporting evidence","Аргументы за"],["counterevidence","Counterevidence and risks","Контраргументы и риски"],["invalidation","Conditions that invalidate the thesis","Условия опровержения тезиса"]] as const;
const blank:ThesisDraft={hypothesis:"",support:"",counterevidence:"",invalidation:""};
export function VetoInvestThesis({evidence}:{evidence:ThesisEvidence}){
  const {locale}=useI18n(),ru=locale==="ru";
  const tr=(en:string,translated:string)=>ru?translated:en;
  const [draft,setDraft]=useState<ThesisDraft>(blank),[history,setHistory]=useState<ThesisRevision[]>([]),[status,setStatus]=useState("");
  const save=()=>{
    const next=appendThesisRevision(history,evidence,draft,new Date().toISOString());
    if(!next){setStatus(tr("Complete all fields, revise the previous thesis or check the filing date.","Заполните все поля, измените предыдущий тезис или проверьте дату отчёта."));return;}
    setHistory(next);setStatus(tr("Revision recorded in this session.","Версия записана в этой сессии."));
  };
  const exportHistory=()=>{
    if(!history.length)return;
    const url=URL.createObjectURL(new Blob([exportThesisHistory(history)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="veto-thesis-"+evidence.symbol+".json";
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <section className="veto-invest-filings__valuation veto-invest-thesis" aria-label={tr("Investment thesis","Инвестиционный тезис")}>
    <h2>{tr("Investment thesis","Инвестиционный тезис")}</h2>
    <p>{tr("Record a falsifiable hypothesis before assessing its outcome. Every revision is linked to the selected SEC filing.","Зафиксируйте проверяемую гипотезу до оценки её результата. Каждая версия связана с выбранным отчётом SEC.")}</p>
    <p>{evidence.symbol} · {evidence.periodEnd} · <a href={evidence.filingUrl} target="_blank" rel="noopener noreferrer">SEC ↗</a></p>
    <form onSubmit={e=>{e.preventDefault();save();}}>
      <div className="veto-invest-thesis__fields">{fields.map(([key,en,translated])=><label key={key}>{tr(en,translated)}<textarea value={draft[key]} required maxLength={2000} rows={3} onChange={e=>setDraft(old=>({...old,[key]:e.target.value}))}/></label>)}</div>
      <div className="veto-invest-thesis__actions"><button type="submit" disabled={history.length>=50}>{tr("Record revision","Записать версию")}</button><button type="button" disabled={!history.length} onClick={exportHistory}>{tr("Export JSON","Экспорт JSON")}</button></div>
    </form>
    <p role="status" aria-live="polite">{status}</p>
    <p>{tr("Session only: export before navigating away or reloading. No account sync or AI assessment.","Только текущая сессия: экспортируйте данные до перехода или перезагрузки. Нет синхронизации с аккаунтом и оценки ИИ.")}</p>
    {history.length>0&&<div className="veto-invest-thesis__history">{[...history].reverse().map(r=><details key={r.version}><summary>V{r.version} · {r.createdAt.slice(0,16).replace("T"," ")} UTC</summary><p>{r.evidence.periodEnd} · <a href={r.evidence.filingUrl} target="_blank" rel="noopener noreferrer">SEC ↗</a></p>{fields.map(([key,en,translated])=><div key={key}><strong>{tr(en,translated)}</strong><p>{r.draft[key]}</p></div>)}</details>)}</div>}
  </section>;
}
