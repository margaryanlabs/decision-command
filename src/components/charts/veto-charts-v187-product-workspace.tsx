/**
 * V187 / Product-first personal research workspace.
 * Navigation only: this screen cannot create orders, invent performance or bypass access.
 */
import {Link} from "@tanstack/react-router";
import {
  ArrowRight,ArrowUpRight,BellRing,BookOpen,ChartCandlestick,
  CheckCircle2,ChevronRight,Clock3,FlaskConical,Layers3,
  Radar,ShieldCheck,Target,Bot,Activity
} from "lucide-react";
import "./veto-charts-v187-product-workspace.css";

type Destination="bots"|"watch"|"journal"|"quant"|"watchlist";
type Props={
  ru:boolean;
  lastSymbol:string|null;
  lastInterval:string|null;
  favoriteCount:number;
  signedIn:boolean;
  onSection:(section:Destination)=>void;
};
type Copy={
  eyebrow:string;title:string;titleAccent:string;lead:string;
  openChart:string;research:string;researchHint:string;
  routeLabel:string;routeSteps:string[];
  sectionLabel:string;sectionTitle:string;sectionBody:string;
  continueLabel:string;firstMarket:string;continueButton:string;favorites:string;
  researchStatus:string;accountStatus:string;
  cards:{kicker:string;name:string;body:string;action:string}[];
  noteTitle:string;note:string;secondary:string;
};
const CONTENT:Record<"ru"|"en",Copy>={
  ru:{
    eyebrow:"VETO  /  RESEARCH WORKSPACE",
    title:"Не больше сигналов.",
    titleAccent:"Больше ясности.",
    lead:"Один рабочий процесс: исследуй рынок, проверь гипотезу, оцени риск и только потом наблюдай результат. Без выдуманной точности и обещаний доходности.",
    openChart:"Открыть терминал",research:"Проверить стратегию",
    researchHint:"BTC / ETH · закрытые свечи 1D + 4H",
    routeLabel:"КАК РАБОТАЕТ VETO",
    routeSteps:["Наблюдение","Проверка","Решение","Paper","Результат"],
    sectionLabel:"ВАШ ИНСТРУМЕНТАРИЙ",
    sectionTitle:"От графика к обоснованному решению.",
    sectionBody:"Не разрозненные меню. Каждая функция помогает ответить на конкретный вопрос трейдера.",
    continueLabel:"ПРОДОЛЖИТЬ РАБОТУ",firstMarket:"Начните с графика BTC",continueButton:"К графику",
    favorites:"В избранном",researchStatus:"ИССЛЕДОВАНИЕ",accountStatus:"ЛИЧНЫЙ РАЗДЕЛ",
    cards:[
      {kicker:"01 / MARKET INTELLIGENCE",name:"Читать рынок",body:"Свечи, структура, уровни и сценарии. Видно, какие данные подтверждены, а где лучше подождать.",action:"Открыть анализ"},
      {kicker:"02 / STRATEGY PROOF",name:"Проверить гипотезу",body:"Адаптивный тренд и подтверждённый пробой: исходные свечи, основания для отказа и экспорт исследования.",action:"К исследованию"},
      {kicker:"03 / QUANT LAB",name:"Сравнить стратегии",body:"Наблюдаемые результаты виртуальных стратегий и условия, которые ещё не выполнены для доверия.",action:"Открыть Strategy Lab"},
      {kicker:"04 / PAPER",name:"Испытать без риска",body:"Виртуальные стратегии, исполнение и история наблюдений. Никаких операций с реальными деньгами.",action:"К Paper Bot"},
      {kicker:"05 / WATCH",name:"Следить за условиями",body:"Наблюдения за сценариями. Локальные оповещения работают только при открытом терминале.",action:"Открыть Watch Center"},
      {kicker:"06 / JOURNAL",name:"Учиться на результате",body:"История виртуальных решений и исполнений, чтобы разбирать ошибки и оценивать стратегию.",action:"Открыть дневник"}
    ],
    noteTitle:"Доверие начинается с границ данных.",
    note:"VETO не выдаёт недоступные котировки за свежие, виртуальные сделки — за реальные, а гипотезы — за доказанную прибыльность.",
    secondary:"История, подписка и настройки — ниже."
  },
  en:{
    eyebrow:"VETO  /  RESEARCH WORKSPACE",
    title:"Less signal noise.",
    titleAccent:"More clarity.",
    lead:"One workflow: observe the market, challenge a hypothesis, assess risk, then measure the outcome. No fabricated certainty or promised returns.",
    openChart:"Open terminal",research:"Challenge a strategy",researchHint:"BTC / ETH · closed 1D + 4H bars",
    routeLabel:"HOW VETO WORKS",routeSteps:["Observe","Challenge","Decide","Paper","Measure"],
    sectionLabel:"YOUR RESEARCH TOOLS",sectionTitle:"From charts to reasoned decisions.",
    sectionBody:"Not scattered menus. Each tool helps answer a specific trader question.",
    continueLabel:"PICK UP WHERE YOU LEFT OFF",firstMarket:"Start with the BTC chart",continueButton:"Open chart",
    favorites:"Favorited markets",researchStatus:"RESEARCH ONLY",accountStatus:"PERSONAL WORKSPACE",
    cards:[
      {kicker:"01 / MARKET INTELLIGENCE",name:"Read the market",body:"Candles, structure, levels, and scenarios. Understand verified facts and when to wait.",action:"Open analysis"},
      {kicker:"02 / STRATEGY PROOF",name:"Challenge a hypothesis",body:"Adaptive Trend and Confirmed Breakout: source candles, reasons for withholding, and downloadable evidence.",action:"Explore research"},
      {kicker:"03 / QUANT LAB",name:"Compare strategies",body:"Recorded virtual outcomes and the criteria strategies must meet before they can be trusted.",action:"Open Strategy Lab"},
      {kicker:"04 / PAPER",name:"Test without capital risk",body:"Virtual strategies and recorded observations. Never connected to real-money execution.",action:"Open Paper Bot"},
      {kicker:"05 / WATCH",name:"Monitor conditions",body:"Watch scenarios. In-page notifications require the terminal to stay open.",action:"Open Watch Center"},
      {kicker:"06 / JOURNAL",name:"Learn from outcomes",body:"Review virtual decisions and fills to examine mistakes and evaluate a strategy.",action:"Open journal"}
    ],
    noteTitle:"Trust begins with clear boundaries.",
    note:"VETO never pretends stale prices are live, virtual fills are real trades, or research candidates are profitable strategies.",
    secondary:"History, membership, and settings are below."
  }
};
const ITEMS=[
  {id:"market",icon:ChartCandlestick,status:"public"},
  {id:"proof",icon:Target,status:"research"},
  {id:"quant",icon:FlaskConical,status:"account"},
  {id:"bots",icon:Bot,status:"account"},
  {id:"watch",icon:Radar,status:"account"},
  {id:"journal",icon:BookOpen,status:"account"}
] as const;
export function VetoChartsV187ProductWorkspace({ru,lastSymbol,lastInterval,favoriteCount,signedIn,onSection}:Props){
  const t=CONTENT[ru?"ru":"en"];
  const resume=lastSymbol ? (lastSymbol+" / "+(lastInterval||"4h").toUpperCase()) : t.firstMarket;
  return <div className="v187-workspace" data-v187-product-workspace>
    <section className="v187-hero" aria-labelledby="v187-title">
      <div className="v187-hero-copy">
        <span className="v187-eyebrow"><span className="v187-signal-dot"/> {t.eyebrow}</span>
        <h2 id="v187-title">{t.title}<span>{t.titleAccent}</span></h2>
        <p>{t.lead}</p>
        <div className="v187-hero-actions">
          <Link to="/veto-charts" className="v187-cta-primary">{t.openChart}<ArrowUpRight size={18}/></Link>
          <a className="v187-cta-secondary" href="/veto-charts?research=proof">{t.research}<ArrowRight size={17}/></a>
        </div>
        <span className="v187-research-hint"><Layers3 size={13}/>{t.researchHint}</span>
      </div>
      <div className="v187-process" aria-label={t.routeLabel}>
        <div className="v187-process-head"><Activity size={14}/><span>{t.routeLabel}</span><span>01 — 05</span></div>
        {t.routeSteps.map((step,i)=><div className="v187-process-line" key={step}>
          <span>{String(i+1).padStart(2,"0")}</span>
          <strong>{step}</strong>
          {i===4?<CheckCircle2 size={15}/>:<span aria-hidden="true" className="v187-process-point"/>}
        </div>)}
        <span className="v187-process-foot">EXPLAIN <b>·</b> CHALLENGE <b>·</b> DECIDE</span>
      </div>
    </section>
    <div className="v187-resume">
      <div className="v187-resume-icon"><Clock3 size={19}/></div>
      <div className="v187-resume-info"><span>{t.continueLabel}</span><strong>{resume}</strong></div>
      <div className="v187-resume-count"><small>{t.favorites}</small><strong>{favoriteCount}</strong></div>
      <Link to="/veto-charts" className="v187-resume-action">{t.continueButton}<ArrowRight size={16}/></Link>
    </div>
    <header className="v187-section-heading">
      <div><span className="v187-eyebrow">{t.sectionLabel}</span><h3>{t.sectionTitle}</h3><p>{t.sectionBody}</p></div>
      <span className="v187-index">TOOLS / 06</span>
    </header>
    <div className="v187-tools">
      {ITEMS.map((item,i)=>{
        const c=t.cards[i]!,Icon=item.icon;
        const body=<><div className="v187-card-top"><span className="v187-card-icon"><Icon size={22}/></span><span className="v187-card-status">{item.status==="research"?t.researchStatus:item.status==="account"?(signedIn?t.accountStatus:(ru?"НУЖЕН ВХОД":"SIGN IN")):"MARKET"}</span></div>
          <div className="v187-card-main"><small>{c.kicker}</small><h4>{c.name}</h4><p>{c.body}</p></div>
          <span className="v187-card-link">{c.action}<ArrowUpRight size={16}/></span></>;
        if(item.id==="market")return <Link to="/veto-charts" key={item.id} className="v187-tool-card v187-tool-featured">{body}</Link>;
        if(item.id==="proof")return <a key={item.id} href="/veto-charts?research=proof" className="v187-tool-card">{body}</a>;
        const id=({quant:"quant",bots:"bots",watch:"watch",journal:"journal"} as const)[item.id];
        return <button key={item.id} type="button" className="v187-tool-card" onClick={()=>onSection(id)}>{body}</button>;
      })}
    </div>
    <div className="v187-trust-note"><ShieldCheck size={21}/><div><strong>{t.noteTitle}</strong><p>{t.note}</p></div><ChevronRight size={16}/></div>
    <p className="v187-under-note">{t.secondary}</p>
  </div>;
}
