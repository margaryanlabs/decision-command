/**
 * VETO Charts / HELIX Private — premium collection presentation (research preview).
 * This component never starts trading, accepts exchange keys or grants membership.
 * The existing independently authenticated Paper Bot stays below this collection.
 */
import {useState} from "react";
import {Activity,ArrowLeft,ArrowRight,ArrowUpRight,BrainCircuit,
  CheckCircle2,CircleDot,Database,FlaskConical,LockKeyhole,
  Radar,Shield,ShieldCheck,Signal,Wallet,Workflow} from "lucide-react";
import {HELIX_BOT_CATALOG,HELIX_MEMBERSHIP_PROPOSAL,HELIX_VENUES,type HelixBotId} from "@/domain/veto-helix-catalog";
import {VetoHelixCommandCenter} from "./veto-helix-command-center";
import {VetoHelixRiskMandate} from "./veto-helix-risk-mandate";
import "./veto-helix-collection.css";

type View="collection"|"private";
type Props={ru:boolean;onMembership:()=>void;onExchange:()=>void;onPaper:()=>void};
const LINE_A=Array.from({length:92},(_,i)=>[i*4,85+Math.sin(i*.135)*47]);
const LINE_B=Array.from({length:92},(_,i)=>[i*4,85-Math.sin(i*.135)*47]);
const curve=(points:number[][])=>points.map((p,i)=>(i?"L":"M")+p[0]!.toFixed(2)+" "+p[1]!.toFixed(2)).join(" ");
function HelixMotif(){return <svg className="vhx-helix-art" viewBox="0 0 364 170" role="img"
  aria-label="HELIX: две переплетённые сигнальные траектории" focusable="false">
  <defs><linearGradient id="vhx-helix-silver" x1="0" x2="1"><stop stopColor="#8a8b8f"/><stop offset=".52" stopColor="#e7e7e6"/><stop offset="1" stopColor="#92969b"/></linearGradient>
  <linearGradient id="vhx-helix-wine" x1="0" x2="1"><stop stopColor="#57242d"/><stop offset=".52" stopColor="#bc6672"/><stop offset="1" stopColor="#6e303b"/></linearGradient></defs>
  {LINE_A.filter((_,i)=>i%4===0).map((p,i)=><line key={i} x1={p[0]} y1={p[1]}
    x2={LINE_B[i*4]![0]} y2={LINE_B[i*4]![1]} stroke="#56565c" strokeWidth="1" opacity=".50"/>)}
  <path d={curve(LINE_A)} fill="none" stroke="url(#vhx-helix-wine)" strokeWidth="4" strokeLinecap="round"/>
  <path d={curve(LINE_B)} fill="none" stroke="url(#vhx-helix-silver)" strokeWidth="2.5" strokeLinecap="round"/>
  </svg>;}

const en={
  eyebrow:"VETO / AUTONOMOUS RESEARCH",collection:"Bot Collection",lead:"HELIX Private combines market intelligence, risk control and an exchange execution architecture. Real-money trading is not yet released.",
  paper:"Open general Paper Bot",details:"About the strategy",standardNote:"This is a research protocol, not a separate live bot. Returns are unverified; the action switches to the existing Paper Trading mode.",explore:"Explore HELIX",back:"Back to collection",
  private:"HELIX / PRIVATE PROGRAM",heading:"The private intelligence-powered trading bot.",
  body:"Market regimes, competing hypotheses, Risk Mandate and controlled exchange execution — in one private bot. Live orders require separate safety certification.",
  research:"Research preview",monthly:"per month · proposed",
  access:"Review membership",venues:"Exchange infrastructure",connect:"View connections",
  legacy:"Current paper strategies",warning:"No independently validated returns. No live orders. HELIX execution has not launched.",
  proof:"Evidence trail",proofText:"Independently verified HELIX live execution receipts are not yet available.",
  capacity:"Maximum unique members in year one",none:"No reserved or occupied seat count is claimed.",
  footer:"Virtual execution is available separately under Paper Trading. This HELIX preview does not place live orders.",
};
const ruCopy={
  eyebrow:"VETO / АВТОНОМНЫЕ ИССЛЕДОВАНИЯ",collection:"Коллекция ботов",lead:"HELIX Private объединяет рыночный интеллект, контроль риска и архитектуру исполнения на биржах. Реальная торговля пока не запущена.",
  paper:"Открыть общий Paper Bot",details:"О стратегии",standardNote:"Это исследовательский протокол, а не отдельный Live-бот. Доходность не подтверждена; кнопка переключает на действующий Paper Trading.",explore:"Исследовать HELIX",back:"Назад в коллекцию",
  private:"HELIX / ЗАКРЫТАЯ ПРОГРАММА",heading:"Приватный интеллектуальный торговый бот.",
  body:"Режим рынка, альтернативные гипотезы, Risk Mandate и контролируемое биржевое исполнение — в одном приватном боте. Live-ордера требуют отдельной сертификации.",
  research:"Исследовательский прототип",monthly:"в месяц · планируемая цена",
  access:"Условия участия",venues:"Биржевая инфраструктура",connect:"Посмотреть подключения",
  legacy:"Доступные Paper-стратегии",warning:"Доходность не подтверждена независимыми тестами. Реальные ордера выключены. HELIX ещё не исполняет сделки.",
  proof:"История доказательств",proofText:"Независимо подтверждённых реальных исполнений HELIX пока нет.",
  capacity:"Лимит уникальных участников в первый год",none:"Количество занятых мест не показываем без подтверждённого серверного учёта.",
  footer:"Виртуальная торговля доступна отдельно, в разделе Paper Trading. Этот экран HELIX не отправляет реальные ордера.",
};
const stages=[
  {label:"SCOUT",detail:"Market structure and sources",icon:Radar},
  {label:"ALPHA",detail:"Regime-aware hypotheses",icon:BrainCircuit},
  {label:"SHIELD",detail:"Risk and execution veto",icon:ShieldCheck},
  {label:"MEMORY",detail:"Evidence and outcomes",icon:Database},
];
export function VetoHelixCollection({ru,onMembership,onExchange,onPaper}:Props){
  const [view,setView]=useState<View>("collection");
  const [selectedStandardBot,setSelectedStandardBot]=useState<HelixBotId|null>(null);
  const selectedProtocol=HELIX_BOT_CATALOG.find(b=>b.id===selectedStandardBot&&b.category==="STANDARD_PAPER");
  const t=ru?ruCopy:en;
  return <section className="vhx-root" aria-label={t.collection} data-helix-research-preview>
    <header className="vhx-topline">
      <div><span className="vhx-eyebrow"><CircleDot size={12}/>{t.eyebrow}</span>
        <h2>{view==="collection"?t.collection:"HELIX PRIVATE"}</h2>
        <p>{view==="collection"?t.lead:t.heading}</p>
      </div>
      <div className="vhx-topmeta"><span>RESEARCH / 001</span><span>PRIVATE BETA</span></div>
    </header>
    {view==="collection"?<>
      <article className="vhx-feature" aria-labelledby="vhx-helix-name">
        <div className="vhx-feature-copy">
          <div className="vhx-feature-top"><span className="vhx-private-code"><LockKeyhole size={13}/> VETO / PRIVATE SYSTEM 001</span><span className="vhx-stage">ACCESS NOT OPEN</span></div>
          <div className="vhx-feature-title"><span>THE ADAPTIVE ALPHA ENGINE</span><h3 id="vhx-helix-name">HELIX<span className="vhx-trademark">™</span></h3></div>
          <p>{t.body}</p>
          <div className="vhx-feature-foot">
            <button type="button" className="vhx-primary" onClick={()=>setView("private")}>{t.explore}<ArrowUpRight size={17}/></button>
            <span className="vhx-honest"><Shield size={14}/>{t.research}</span>
          </div>
        </div>
        <div className="vhx-feature-visual"><span className="vhx-art-supra">VETO / ENGINE ARCHITECTURE</span>
          <HelixMotif/><span className="vhx-art-serial">HΞ / 001 — SYSTEM DESIGN</span></div>
      </article>
      <div className="vhx-section-head"><div><span>01 / PROTOCOLS</span><h3>{t.legacy}</h3></div><span>PAPER ONLY</span></div>
      <div className="vhx-bot-grid">
        {HELIX_BOT_CATALOG.filter(b=>b.category==="STANDARD_PAPER").map((b,i)=><button className="vhx-bot" type="button"
          key={b.id} onClick={()=>setSelectedStandardBot(old=>old===b.id?null:b.id)}
          aria-expanded={selectedStandardBot===b.id} aria-controls="vhx-standard-strategy-info"
          aria-label={b.label+" — "+t.details}>
          <span className="vhx-bot-top"><span className="vhx-bot-num">VP — {String(i+1).padStart(2,"0")}</span>
            {i===3?<Shield size={19}/>:i===2?<Workflow size={19}/>:i===1?<Signal size={19}/>:<Activity size={19}/>}</span>
          <strong>{b.label}</strong><small>{b.subtitle}</small>
          <span className="vhx-bot-bottom">{t.details}<ArrowRight size={13}/></span>
        </button>)}
      </div>
      {selectedProtocol?<section className="vhx-selected-strategy" id="vhx-standard-strategy-info" aria-live="polite">
        <span>{ru?"ИССЛЕДОВАТЕЛЬСКИЙ ПРОТОКОЛ":"RESEARCH PROTOCOL"} · {selectedProtocol.protocol}</span>
        <h4>{selectedProtocol.label}</h4>
        <p>{t.standardNote}</p>
        <button type="button" className="vhx-primary" onClick={onPaper}>{t.paper}<ArrowRight size={15}/></button>
      </section>:<span id="vhx-standard-strategy-info" hidden/>}
    </>:<>
      <button className="vhx-back" type="button" onClick={()=>setView("collection")}><ArrowLeft size={15}/>{t.back}</button>
      <div className="vhx-private-detail">
        <div className="vhx-private-heading"><span className="vhx-eyebrow"><LockKeyhole size={13}/>{t.private}</span>
          <h3>HELIX<span> / PRIVATE</span></h3><p>{t.body}</p></div>
        <div className="vhx-detail-main">
          <div className="vhx-stage-grid">{stages.map((s,i)=><div className="vhx-stage-item" key={s.label}>
            <span>{String(i+1).padStart(2,"0")} / {s.label}</span><s.icon size={23}/><strong>{s.detail}</strong>
          </div>)}</div>
          <aside className="vhx-membership">
            <span>HELIX PRIVATE / MEMBERSHIP</span>
            <div className="vhx-price">$ {HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd}<small> USD</small></div>
            <p>{t.monthly}</p>
            <div className="vhx-rule"/><strong>{HELIX_MEMBERSHIP_PROPOSAL.uniqueFirstYearMemberCap} / YEAR 01</strong>
            <p>{t.capacity}</p><button type="button" className="vhx-primary" onClick={onMembership}>{t.access}<ArrowRight size={16}/></button>
          </aside>
        </div>
        <div className="vhx-subgrid">
          <div className="vhx-information"><span><FlaskConical size={17}/>{t.proof}</span><p>{t.proofText}</p>
            <small>{t.none}</small></div>
          <div className="vhx-information"><span><Wallet size={17}/>{t.venues}</span>
            <div className="vhx-venue-list">{HELIX_VENUES.map(v=><div key={v.id}><strong>{v.name}</strong>
              <small>{v.publicReadOnly?"READ ONLY":"NOT CONNECTED"}</small></div>)}</div>
            <button type="button" className="vhx-quiet" onClick={onExchange}>{t.connect}<ArrowRight size={14}/></button>
          </div>
        </div>
        <VetoHelixRiskMandate ru={ru}/>
        <VetoHelixCommandCenter ru={ru}/>
      </div>
    </>}
    <footer className="vhx-disclosure"><CheckCircle2 size={16}/><p><strong>{t.warning}</strong> {t.footer}</p></footer>
  </section>;
}
