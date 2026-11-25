import {useEffect,useId,useRef,useState} from "react";
import {BookOpen,Check,ChevronLeft,ChevronRight,X} from "lucide-react";
import {CHART_GUIDE_KEY,CHART_GUIDE_STEPS,markChartGuideStep,readChartGuideProgress,type ChartGuideId} from "@/domain/chart-terminal-guide";
import "./veto-chart-terminal-guide.css";

export function VetoChartTerminalGuide({ru}:{ru:boolean}){
 const [open,setOpen]=useState(false);
 const [progress,setProgress]=useState<ChartGuideId[]>([]);
 const [index,setIndex]=useState(0);
 const [notice,setNotice]=useState("");
 const root=useRef<HTMLDivElement>(null), trigger=useRef<HTMLButtonElement>(null),heading=useRef<HTMLHeadingElement>(null);
 const panelId=useId();
 const step=CHART_GUIDE_STEPS[index]!;
 const copy=step[ru?"ru":"en"];
 useEffect(()=>{try{setProgress(readChartGuideProgress(JSON.parse(localStorage.getItem(CHART_GUIDE_KEY)??"[]")));}catch{}},[]);
 useEffect(()=>{if(open)heading.current?.focus({preventScroll:true});},[open,index]);
 const save=(next:ChartGuideId[])=>{setProgress(next);try{localStorage.setItem(CHART_GUIDE_KEY,JSON.stringify(next));}catch{}};
 const close=()=>{setOpen(false);trigger.current?.focus({preventScroll:true});};
 const navigate=()=>{
  const workspace=root.current?.closest(".v10-workspace");
  const control=workspace?.querySelector<HTMLElement>(step.target);
  if(!control||control.getClientRects().length===0||control.matches(":disabled,[aria-disabled=true]")){
   setNotice(ru?"Этот элемент недоступен в текущем режиме. Вы можете продолжить знакомство.":"This control is unavailable in the current mode. You can continue the guide.");return;
  }
  setOpen(false);
  requestAnimationFrame(()=>{
   if(!control.isConnected)return;
   control.scrollIntoView({block:"nearest",inline:"nearest"});
   control.focus({preventScroll:true});
  });
 };
 return <div className="vcp-terminal-guide" ref={root}>
  <button type="button" ref={trigger} className="vcp-guide-trigger" aria-expanded={open} aria-controls={panelId}
   onClick={()=>{setNotice("");if(!open){const next=CHART_GUIDE_STEPS.findIndex(s=>!progress.includes(s.id));setIndex(next<0?0:next);}setOpen(v=>!v);}}>
   <BookOpen size={15}/><span>{ru?"Гид по терминалу":"Terminal guide"}</span><small>{progress.length}/{CHART_GUIDE_STEPS.length}</small>
  </button>
  {open&&<section id={panelId} className="vcp-guide-panel" aria-label={ru?"Знакомство с терминалом":"Terminal walkthrough"}
   onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();close();}}}>
   <header><span>{ru?"Первые шаги":"Getting started"} · {index+1}/{CHART_GUIDE_STEPS.length}</span>
    <button type="button" aria-label={ru?"Закрыть гид":"Close guide"} onClick={close}><X size={16}/></button></header>
   <div className="vcp-guide-steps" role="group" aria-label={ru?"Шаги":"Steps"}>
    {CHART_GUIDE_STEPS.map((item,i)=><button type="button" key={item.id} aria-current={i===index?"step":undefined}
     aria-label={item[ru?"ru":"en"][0]} onClick={()=>{setIndex(i);setNotice("");}}>{progress.includes(item.id)?<Check size={13}/>:i+1}</button>)}
   </div>
   <h3 ref={heading} tabIndex={-1}>{copy[0]}</h3><p>{copy[1]}</p>
   <button type="button" className="vcp-guide-locate" onClick={navigate}>{ru?"Перейти к элементу":"Go to control"}</button>
   {notice&&<p role="status">{notice}</p>}
   <footer><button type="button" disabled={index===0} onClick={()=>{setIndex(i=>i-1);setNotice("");}}><ChevronLeft size={15}/>{ru?"Назад":"Back"}</button>
    <button type="button" onClick={()=>{save(markChartGuideStep(progress,step.id));setNotice("");if(index===CHART_GUIDE_STEPS.length-1)close();else setIndex(i=>i+1);}}>
     {index===CHART_GUIDE_STEPS.length-1?(ru?"Завершить":"Finish"):(ru?"Понятно, дальше":"Got it, next")}<ChevronRight size={15}/>
    </button></footer>
   <small>{ru?"Прогресс означает прочитанные объяснения, а не проверенные торговые навыки.":"Progress records explanations read, not verified trading skills."}</small>
   {progress.length>0&&<button type="button" onClick={()=>{save([]);setIndex(0);setNotice("");}}>{ru?"Начать заново":"Restart guide"}</button>}
  </section>}
 </div>;
}
