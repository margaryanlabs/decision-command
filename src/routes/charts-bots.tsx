/** VETO Charts / public Bot Command mode selector.
 * Informational landing only; no credentials, orders, entitlement toggles or trading execution.
 */
import {useState} from "react";
import {createFileRoute} from "@tanstack/react-router";
import {Activity,ArrowRight,Bot,LockKeyhole,ShieldCheck,Wallet} from "lucide-react";
import {useI18n} from "@/lib/i18n";
import "@/components/charts/veto-charts-v210-bot-hub.css";

export const Route=createFileRoute("/charts-bots")({
 head:()=>({meta:[{title:"VETO Charts — Trading Bots | Paper & Live"},
  {name:"description",content:"VETO Charts bot modes: paper simulation, connected exchange trading workspace, and HELIX Private."}]}),
 component:VetoBotModesPage,
});
function VetoBotModesPage(){
 const {locale}=useI18n();
 const ru=locale==="ru";
 const [mode,setMode]=useState<"paper"|"live">("paper");
 return <div className="vc210-public vc210-bot-hub" data-vc210-public-bots="true">
  <header className="vc210-public-header">
   <a href="/" aria-label="VETO Charts home"><img src="/veto-mark.svg" alt="" width={34} height={34}/><span>VETO<small>CHARTS</small></span></a>
   <a className="vc210-quiet-link" href="/veto-charts">{ru?"Открыть терминал":"Open terminal"} <ArrowRight size={16}/></a>
  </header>
  <main className="vc210-public-main">
   <span className="vc210-public-eyebrow">VETO / BOT COMMAND</span>
   <h1>{ru?"Один центр управления. Два режима торговли.":"One command center. Two trading modes."}</h1>
   <p className="vc210-public-lead">{ru
    ?"Paper Trading — проверка стратегий виртуальными сделками. Live Trading — отдельный контур реальных бирж с проверками доступа, капитала и исполнения."
    :"Paper Trading tests strategies with virtual fills. Live Trading is a separate real-exchange workflow with access, capital and execution safeguards."}</p>
   <div className="vc210-mode-switch" role="group" aria-label={ru?"Выбор торгового режима":"Trading mode"}>
    <button type="button" aria-pressed={mode==="paper"} onClick={()=>setMode("paper")}>
     <Bot size={22}/><span><strong>Paper Trading</strong><small>{ru?"Виртуальные сделки · доступно":"Virtual execution · available"}</small></span>
    </button>
    <button type="button" aria-pressed={mode==="live"} onClick={()=>setMode("live")}>
     <Wallet size={22}/><span><strong>Live Trading</strong><small>{ru?"Реальные биржи · нужен допуск":"Real exchanges · gated"}</small></span>
    </button>
   </div>
   <section className="vc210-mode-panel" aria-live="polite">
    <span className="vc210-public-eyebrow">{mode==="paper"?"PAPER / FORWARD SIMULATION":"LIVE / EXCHANGE EXECUTION"}</span>
    <h2>{mode==="paper"?(ru?"Торгуй виртуально. Проверяй по фактам.":"Test virtually. Review the evidence."):
       (ru?"Реальные биржи. Строгий контроль исполнения.":"Real exchanges. Controlled execution.")}</h2>
    <p>{mode==="paper"
      ?(ru?"Серверный бот регистрирует виртуальные исполнения, комиссии, риск и результат. Это не сделки с реальными деньгами.":"The server bot records simulated fills, fees, risk and outcomes; no real-money orders.")
      :(ru?"Отдельный интерфейс биржевых подключений и контроля ордеров. Реальное исполнение пока не сертифицировано и заблокировано сервером; доступная интеграция использует testnet.":"A separate venue connection and order-control workspace. Real-money execution is not yet certified and remains server-blocked; the available exchange integration uses testnet.")}</p>
    <div className="vc210-steps" aria-label={ru?"Этапы торгового режима":"Trading workflow"}>
     {mode==="paper"?<>
      <div><small>01 / EVIDENCE</small><strong>{ru?"Проверить стратегию":"Validate strategy"}</strong></div>
      <div><small>02 / VIRTUAL</small><strong>{ru?"Виртуальное исполнение":"Simulated execution"}</strong></div>
      <div><small>03 / REVIEW</small><strong>{ru?"Риск и результат":"Risk and outcome"}</strong></div>
     </>:<>
      <div><small>01 / CONNECTION</small><strong>{ru?"Биржа и ключи":"Venue and credentials"}</strong></div>
      <div><small>02 / RISK</small><strong>Risk Firewall</strong></div>
      <div><small>03 / EXECUTION</small><strong>{ru?"Допуск и сверка":"Authority and reconciliation"}</strong></div>
     </>}
    </div>
    <a className="vc210-main-action" href={mode==="paper"?"/account?view=bots":"/account?view=bots&mode=live"}>
     {ru?(mode==="paper"?"Открыть Paper Bot":"Открыть Live Trading"):mode==="paper"?"Open Paper Bot":"Open Live Trading"}
     <ArrowRight size={18}/>
    </a>
    <span className="vc210-next-note">{mode==="live"
      ?<><LockKeyhole size={13} style={{verticalAlign:"middle",marginRight:5}}/>{ru?"Выбор Live не включает отправку ордеров.":"Selecting Live never enables real orders."}</>
      :<><ShieldCheck size={13} style={{verticalAlign:"middle",marginRight:5}}/>{ru?"Виртуальный режим не использует реальные средства.":"Virtual mode does not use real funds."}</>}</span>
   </section>
   <section className="vc210-helix-heading" style={{padding:"28px 4px 12px"}}>
    <small>HELIX PRIVATE / INTELLIGENT TRADING BOT</small>
    <strong>{ru?"HELIX — отдельный приватный торговый бот.":"HELIX — a separate private trading bot."}</strong>
    <p>{ru?"Интеллектуальный движок, Risk Mandate и контролируемое биржевое исполнение. Подключение HELIX и реальные ордера требуют самостоятельной проверки и разрешения.":"Intelligence engine, Risk Mandate and controlled exchange execution. HELIX requires separate approval and verified execution readiness."}</p>
   </section>
   <a className="vc210-quiet-link" href="/pricing">{ru?"Узнать о HELIX Private":"Explore HELIX Private"} <ArrowRight size={15}/></a>
  </main>
 </div>;
}
