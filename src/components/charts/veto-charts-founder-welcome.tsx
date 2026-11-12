import {useEffect,useState} from "react";
import {ArrowRight,BookOpen,Bot,ChartCandlestick,X} from "lucide-react";
import type {ChartsLocale} from "@/domain/veto-charts-commerce";

type FounderWelcomeProps={
  userId:string;
  createdAt:string;
  locale:ChartsLocale;
  displayName?:string;
  onOpenPaper:()=>void;
};

/** A local, dismissible welcome panel. It does not send marketing email. */
export function VetoChartsFounderWelcome({userId,createdAt,locale,displayName,onOpenPaper}:FounderWelcomeProps){
  const [visible,setVisible]=useState(false);
  const ru=locale==="ru";
  useEffect(()=>{
    const joined=Date.parse(createdAt);
    const withinFirst21Days=Number.isFinite(joined)&&joined<=Date.now()&&Date.now()-joined<=21*86_400_000;
    if(!withinFirst21Days){setVisible(false);return;}
    try{
      setVisible(localStorage.getItem("veto.charts.founder.welcome.dismissed."+userId)!=="1");
    }catch{setVisible(true);}
  },[userId,createdAt]);
  if(!visible)return null;
  function dismiss(){
    try{localStorage.setItem("veto.charts.founder.welcome.dismissed."+userId,"1");}catch{}
    setVisible(false);
  }
  return <section aria-label={ru?"Приветствие основателя VETO":"A welcome from the VETO founder"}
    className="relative mt-4 overflow-hidden rounded-2xl border border-[#74465a]/45 bg-[radial-gradient(ellipse_at_right_top,rgba(111,49,76,.24),transparent_65%),linear-gradient(120deg,#1b151d,#101016)] p-5 text-[#f3edf1] sm:p-7"
    data-charts-founder-welcome="true">
    <button type="button" aria-label={ru?"Скрыть приветствие":"Dismiss welcome"} onClick={dismiss}
      className="absolute right-4 top-4 rounded-full border border-white/10 p-2 text-[#ad9eab] hover:text-white"><X size={16}/></button>
    <div className="pr-9 text-[10px] font-bold uppercase tracking-[.18em] text-[#c99aab]">VETO / A NOTE FROM THE FOUNDER</div>
    <h3 className="mt-3 text-2xl font-semibold tracking-[-.045em]">
      {ru?"Рады, что вы с нами":"Welcome to VETO"}{displayName?", "+displayName:""}.
    </h3>
    <p className="mt-3 max-w-2xl text-sm leading-7 text-[#cbbec8]">
      {ru
        ?"Я Арман Маргарян, основатель VETO. Здесь мы исследуем рынок и проверяем решения, а не обещаем прибыль. Что вам интереснее всего? Выберите, с чего начать."
        :"I'm Arman Margaryan, founder of VETO. We investigate market evidence and challenge decisions instead of promising returns. What would you like to explore first?"}
    </p>
    <div className="mt-5 grid gap-2 sm:grid-cols-3">
      <a className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[#886070]/45 bg-[#6a3445]/35 px-3 py-2 text-xs font-semibold" href="/veto-charts">
        <ChartCandlestick size={18}/>{ru?"Графики":"Charts"}<ArrowRight size={14}/>
      </a>
      <button type="button" className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[#886070]/45 bg-[#6a3445]/20 px-3 py-2 text-left text-xs font-semibold" onClick={onOpenPaper}>
        <Bot size={18}/>{ru?"Paper Bot":"Paper Bot"}<ArrowRight size={14}/>
      </button>
      <a className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[#886070]/45 bg-[#6a3445]/20 px-3 py-2 text-xs font-semibold" href="/academy">
        <BookOpen size={18}/>Academy<ArrowRight size={14}/>
      </a>
    </div>
    <p className="mt-5 text-[11px] text-[#a99ba8]">{ru?"Арман Маргарян · Founder, VETO":"Arman Margaryan · Founder, VETO"}</p>
  </section>;
}
