/**
 * Founder Welcome — private Charts onboarding. No external mail is sent.
 * Goal is stored locally per verified user; no behavioral profiling is sent.
 */
import {useEffect,useState} from "react";
import {
 ArrowRight,BookOpen,Bot,ChartCandlestick,Check,Globe2,
 ShieldCheck,Sparkles,X,
} from "lucide-react";
import type {ChartsLocale} from "@/domain/veto-charts-commerce";
import "./veto-charts-founder-welcome.css";

type FounderWelcomeProps={
 userId:string;createdAt:string;locale:ChartsLocale;displayName?:string;onOpenPaper:()=>void;
};
type Goal="charts"|"context"|"paper"|"academy";
type GoalChoice={id:Goal;title:string;detail:string};
const GOALS:Record<ChartsLocale,GoalChoice[]>={
 ru:[
  {id:"charts",title:"Разобраться в графиках",detail:"Структура рынка и сценарии"},
  {id:"context",title:"Понять контекст",detail:"События и настроение рынка"},
  {id:"paper",title:"Проверить стратегию",detail:"Paper Bot и виртуальные сделки"},
  {id:"academy",title:"Начать с обучения",detail:"Уроки, исследования и практика"},
 ],
 en:[
  {id:"charts",title:"Read the charts",detail:"Market structure and scenarios"},
  {id:"context",title:"Understand context",detail:"Events and market sentiment"},
  {id:"paper",title:"Test my strategy",detail:"Paper Bot and virtual trades"},
  {id:"academy",title:"Build my skills",detail:"Lessons, research and practice"},
 ],
};
const ICONS={charts:ChartCandlestick,context:Globe2,paper:Bot,academy:BookOpen};
function localKey(userId:string,kind:"dismissed"|"goal"){
 return "veto.charts.founder."+kind+"."+userId;
}
export function VetoChartsFounderWelcome({
 userId,createdAt,locale,displayName,onOpenPaper,
}:FounderWelcomeProps){
 const [visible,setVisible]=useState(false);
 const [goal,setGoal]=useState<Goal|null>(null);
 const ru=locale==="ru";
 useEffect(()=>{
  setVisible(false);setGoal(null);
  const joined=Date.parse(createdAt);
  if(!Number.isFinite(joined)||joined>Date.now()||Date.now()-joined>21*86_400_000)return;
  try{
   setVisible(window.localStorage.getItem(localKey(userId,"dismissed"))!=="1");
   const candidate=window.localStorage.getItem(localKey(userId,"goal"));
   if(candidate==="charts"||candidate==="context"||candidate==="paper"||candidate==="academy")
    setGoal(candidate);
  }catch{setVisible(true);}
 },[userId,createdAt]);
 function dismiss(){
  try{window.localStorage.setItem(localKey(userId,"dismissed"),"1");}catch{}
  setVisible(false);
 }
 function choose(next:Goal){
  setGoal(next);
  try{window.localStorage.setItem(localKey(userId,"goal"),next);}catch{}
 }
 function start(){
  if(goal==="paper"){onOpenPaper();dismiss();}
  else if(goal==="context")window.location.assign("/eye-lite");
  else if(goal==="academy")window.location.assign("/academy");
  else window.location.assign("/veto-charts");
 }
 if(!visible)return null;
 return <section className="vc-founder" data-charts-founder-welcome="personal"
  aria-label={ru?"Личное приветствие основателя":"A personal note from the founder"}>
  <div className="vc-founder-decoration" aria-hidden="true">V</div>
  <div className="vc-founder-upper">
   <span><i aria-hidden="true"/> VETO CHARTS / WELCOME DESK</span>
   <button type="button" onClick={dismiss}
     aria-label={ru?"Скрыть приветствие":"Dismiss welcome"}><X size={18}/></button>
  </div>
  <div className="vc-founder-intro">
   <div className="vc-founder-monogram" aria-hidden="true">AM<span>FOUNDER</span></div>
   <div>
    <small>{ru?"ЛИЧНОЕ ОБРАЩЕНИЕ":"A PERSONAL NOTE"}</small>
    <h3>{ru?"Рад видеть тебя в VETO":"Welcome to VETO"}{displayName?", "+displayName:""}.</h3>
    <p>{ru
     ?"Я Арман Маргарян, основатель VETO. Мы строим не машину обещаний, а исследовательский терминал, где каждую гипотезу можно поставить под сомнение и проверить. С чего тебе было бы интереснее начать?"
     :"I'm Arman Margaryan, founder of VETO. We're building a research terminal, not a machine for promises. Challenge each hypothesis and follow its evidence. What would you like to explore first?"}</p>
    <span className="vc-founder-signature">{ru?"Арман Маргарян · Основатель VETO":"Arman Margaryan · Founder, VETO"}</span>
   </div>
  </div>
  <div className="vc-founder-question">
   <div className="vc-founder-question-head"><span>01 / {ru?"ВЫБЕРИ СВОЮ ЦЕЛЬ":"CHOOSE YOUR GOAL"}</span>
    <small>{ru?"Персональный первый шаг":"Your first step"}</small></div>
   <div className="vc-founder-goals" role="group" aria-label={ru?"Что хотите изучить":"Choose your focus"}>
    {GOALS[locale].map(choice=>{
     const Icon=ICONS[choice.id];
     return <button type="button" key={choice.id} aria-pressed={goal===choice.id}
      onClick={()=>choose(choice.id)}>
      <Icon size={20} aria-hidden="true"/>
      <strong>{choice.title}</strong>
      <span>{choice.detail}</span>
      {goal===choice.id?<Check className="vc-founder-goal-check" size={15} aria-hidden="true"/>:null}
     </button>;
    })}
   </div>
  </div>
  <div className="vc-founder-lower">
   <div className="vc-founder-lower-message"><ShieldCheck size={16}/>
    <span>{ru?"Только виртуальные сделки · без гарантий прибыли":"Virtual trading only · no return guarantees"}</span>
   </div>
   <div>
    <button type="button" className="vc-founder-dismiss" onClick={dismiss}>
     {ru?"Позже":"Maybe later"}
    </button>
    <button type="button" className="vc-founder-start" disabled={!goal} onClick={start}>
     {ru?"Начать исследование":"Start exploring"}<ArrowRight size={16}/>
    </button>
   </div>
  </div>
  <div className="vc-founder-local-note"><Sparkles size={13}/>
   {ru?"Выбор сохранится только на этом устройстве":"Your selection is saved on this device only"}
  </div>
 </section>;
}
