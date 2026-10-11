import { useState } from "react";
import { Activity, ArrowRight, FlaskConical, Info, LockKeyhole, ShieldAlert, SlidersHorizontal } from "lucide-react";
import "./veto-intro-sandbox.css";

export type SandboxAsset = "BTC" | "ETH" | "SOL";
type Language = "ru" | "en";
type Interval = "1H" | "1D" | "1W";
const SERIES: Record<Interval, number[]> = {
  "1H": [46,50,45,54,48,58,54,62,57,53,63,65,57,72,68,75,70,82,78,86,81,88],
  "1D": [64,58,60,53,50,47,55,58,52,59,64,63,70,66,73,69,76,74,83,78,84,88],
  "1W": [38,43,48,45,55,53,49,61,57,64,60,69,66,72,71,68,77,83,79,86,81,88],
};
const text = {
  ru: { demo:"УЧЕБНЫЙ СЦЕНАРИЙ", index:"УСЛОВНЫЙ ИНДЕКС / НЕ КОТИРОВКИ", sources:"ИСТОЧНИК ДАННЫХ", synthetic:"Модельные данные", coverage:"КАЧЕСТВО", unknown:"Не проверено", decision:"РЕШЕНИЕ", inspect:"Проверить риск →", chart:"Демонстрационный график, не рыночные котировки" },
  en: { demo:"INTERACTIVE DEMO", index:"ILLUSTRATIVE INDEX / NO QUOTES", sources:"DATA SOURCE", synthetic:"Synthetic series", coverage:"EVIDENCE", unknown:"Not verified", decision:"DECISION", inspect:"Run risk check →", chart:"Illustrative chart, not real market prices" },
};
export function MarketMiniTerminal({ asset, onAssetChange, onInspectRisk, language }: {
  asset: SandboxAsset; onAssetChange: (asset: SandboxAsset) => void; onInspectRisk: () => void; language: Language;
}) {
  const [period, setPeriod] = useState<Interval>("1D");
  const t = text[language];
  const shift = asset === "BTC" ? 0 : asset === "ETH" ? 8 : 15;
  const points = SERIES[period].map((value,index) => ({
    x: Number((360 * index / (SERIES[period].length - 1)).toFixed(1)),
    y: Number((155 - (value + Math.sin(index * .83 + shift) * shift / 2) * 1.3).toFixed(1)),
  }));
  const line = points.map((p) => p.x + "," + p.y).join(" ");
  const area = "M" + points.map((p) => p.x + " " + p.y).join(" L") + " L360 165 L0 165 Z";
  return (
    <section className="veto-intro-scene veto-sandbox veto-sandbox--terminal" aria-label={language === "ru" ? "Интерактивный учебный терминал" : "Interactive demo terminal"}>
      <header className="veto-sandbox-head"><span><Activity size={14}/> VETO / MARKET</span><strong>{t.demo}</strong></header>
      <div className="veto-sandbox-assets" role="group" aria-label="Asset" data-intro-swipe-ignore>
        {(["BTC","ETH","SOL"] as const).map((token) => <button type="button" key={token} onClick={() => onAssetChange(token)} aria-pressed={asset === token} className={asset === token ? "is-active" : ""}>{token}<small>/ USDT</small></button>)}
      </div>
      <div className="veto-sandbox-chartbox">
        <div className="veto-sandbox-chart-title"><span><small>{t.index}</small><strong>{asset} / {period}</strong></span><div className="veto-sandbox-timeframes" role="group" aria-label="Timeframe" data-intro-swipe-ignore>{(["1H","1D","1W"] as const).map((p) => <button type="button" key={p} className={period === p ? "is-active" : ""} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p}</button>)}</div></div>
        <svg className="veto-sandbox-chart" viewBox="0 0 360 165" role="img" aria-label={t.chart}>
          <defs><linearGradient id="veto-sandbox-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff7d6d" stopOpacity=".26"/><stop offset="1" stopColor="#ff7d6d" stopOpacity="0"/></linearGradient></defs>
          {[32,74,116,158].map((y) => <line key={y} x1="0" y1={y} x2="360" y2={y} stroke="#ffffff" strokeOpacity=".09" strokeDasharray="2 5"/>)}
          <path d={area} fill="url(#veto-sandbox-fill)" />
          <polyline fill="none" stroke="#ff8578" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" points={line}/>
          <circle cx={points[points.length-1]?.x ?? 360} cy={points[points.length-1]?.y ?? 40} r="4.5" fill="#ffd1c5"/>
        </svg>
      </div>
      <div className="veto-sandbox-meta">
        <div><small>{t.sources}</small><strong>{t.synthetic}</strong></div>
        <div><small>{t.coverage}</small><strong>{t.unknown}</strong></div>
        <div><small>{t.decision}</small><strong className="veto-sandbox-accent">WAIT</strong></div>
      </div>
      <button className="veto-sandbox-main-button" data-intro-swipe-ignore type="button" onClick={onInspectRisk}>{t.inspect}<ArrowRight size={15}/></button>
      <p className="veto-sandbox-disclaimer"><LockKeyhole size={12}/>{language === "ru" ? "Учебный терминал: данные синтетические; никаких ордеров, рекомендаций и подключений к биржам." : "Demo only: synthetic data, no real orders, recommendations or exchange connection."}</p>
    </section>
  );
}
export type FirewallVerdict = "WAIT" | "VETO" | "REVIEW";
export const calculateTrainingFirewall = (usd: number, verified: boolean) => {
  const estimatedLossUsd = usd * (.02 + .0025);
  const verdict: FirewallVerdict = !verified ? "WAIT" : estimatedLossUsd > 100 ? "VETO" : "REVIEW";
  return { estimatedLossUsd, verdict, budget:100, equity:10000, stopPct:2, frictionPct:.25 };
};
export function RiskMiniFirewall({asset,positionUsd,onPositionChange,evidenceReady,onEvidenceChange,language}:{
  asset:SandboxAsset;positionUsd:number;onPositionChange:(usd:number)=>void;evidenceReady:boolean;onEvidenceChange:(v:boolean)=>void;language:Language;
}) {
  const ru = language === "ru";
  const result = calculateTrainingFirewall(positionUsd, evidenceReady);
  const explain = result.verdict === "WAIT"
    ? (ru ? "Нет проверенных данных — решение отложено." : "Evidence not verified — decision deferred.")
    : result.verdict === "VETO" ? (ru ? "Расчётная потеря превышает лимит." : "Estimated loss exceeds the budget.")
    : (ru ? "Лимит не превышен — только учебный REVIEW." : "Within limit — illustrative REVIEW only.");
  const example = (size:number,verified:boolean) => {onPositionChange(size);onEvidenceChange(verified)};
  return (
    <section className="veto-intro-scene veto-sandbox veto-sandbox--risk" aria-label={ru?"Интерактивный учебный риск-контроль":"Interactive sample risk firewall"}>
      <header className="veto-sandbox-head"><span><ShieldAlert size={14}/> VETO / RISK FIREWALL</span><strong>{ru?"УЧЕБНЫЙ РАСЧЁТ":"DEMO · NO ORDERS"}</strong></header>
      <div className="veto-sandbox-risk-top">
        <div className="veto-sandbox-verdict" data-verdict={result.verdict} role="status" aria-live="polite"><small>{asset} / {ru?"СИСТЕМА РЕШЕНИЙ":"DECISION ENGINE"}</small><strong>{result.verdict}</strong><span>{explain}</span></div>
        <div className="veto-sandbox-risk-budget"><small>{ru?"ЛИМИТ РИСКА":"RISK BUDGET"}</small><strong>$100 <em>/ 1%</em></strong><div className="veto-sandbox-risk-bar"><span className={result.estimatedLossUsd>100?"over":""} style={{width:Math.min(100,result.estimatedLossUsd)+"%"}} /></div><small>{ru?"Капитал: $10 000 (пример)":"Sample equity: $10,000"}</small></div>
      </div>
      <div className="veto-sandbox-risk-control">
        <div className="veto-sandbox-size-line"><label htmlFor="veto-sandbox-position">{ru?"Размер позиции":"Position size"}</label><strong>{"$"+positionUsd.toLocaleString("en-US")}</strong></div>
        <input id="veto-sandbox-position" type="range" data-intro-swipe-ignore min="500" max="10000" step="500" value={positionUsd} onChange={(e)=>onPositionChange(Number(e.target.value))} aria-valuetext={"$"+positionUsd.toLocaleString("en-US")}/>
        <div className="veto-sandbox-range"><span>$500</span><span>$10,000</span></div>
        <label className="veto-sandbox-verify" data-intro-swipe-ignore><input type="checkbox" checked={evidenceReady} onChange={(e)=>onEvidenceChange(e.target.checked)}/><span><strong>{ru?"Данные проверены":"Evidence verified"}</strong><small>{ru?"Ручное допущение только для демонстрации":"Manual training assumption, not a real verification"}</small></span></label>
      </div>
      <div className="veto-sandbox-risk-stats"><div><small>{ru?"СТОП":"STOP"}</small><strong>2.00%</strong></div><div><small>{ru?"ИЗДЕРЖКИ":"FRICTION"}</small><strong>0.25%</strong></div><div><small>{ru?"ПОТЕРЯ":"LOSS MODEL"}</small><strong>{"$"+result.estimatedLossUsd.toFixed(2)}</strong></div></div>
      <div className="veto-sandbox-presets" role="group" aria-label={ru?"Сценарии оценки":"Risk scenarios"} data-intro-swipe-ignore>
        <button type="button" onClick={()=>example(3000,false)}>WAIT</button>
        <button type="button" onClick={()=>example(7000,true)}>VETO</button>
        <button type="button" onClick={()=>example(3000,true)}>REVIEW</button>
      </div>
      <p className="veto-sandbox-disclaimer"><Info size={12}/>{ru?"Синтетический сценарий: стоп 2% + условные издержки 0,25%. Не анализирует ваши реальные позиции; REVIEW не разрешает реальную торговлю.":"Illustrative: 2% stop + assumed 0.25% costs. Does not assess your portfolio; REVIEW never authorizes real trading."}</p>
    </section>
  );
}
const HYPOTHESES=[
  {id:"H-01",ru:"Funding и разворот",en:"Funding dislocation",ruq:"Есть ли edge после комиссий?",enq:"Does the edge survive fees?"},
  {id:"H-02",ru:"Переходы режимов",en:"Regime transition",ruq:"Сохраняется ли эффект на OOS?",enq:"Does it survive out-of-sample?"},
  {id:"H-03",ru:"Стресс ликвидности",en:"Liquidity stress",ruq:"Уничтожают ли издержки преимущество?",enq:"Does execution cost erase the edge?"},
] as const;
export function ResearchMiniLab({language}:{language:Language}) {
  const [selected,setSelected]=useState(0);
  const [showProtocol,setShowProtocol]=useState(false);
  const ru=language==="ru",selectedHypothesis=HYPOTHESES[selected]??HYPOTHESES[0];
  return (
    <section className="veto-intro-scene veto-sandbox veto-sandbox--lab" aria-label={ru?"Учебная исследовательская лаборатория":"Research laboratory demonstration"}>
      <header className="veto-sandbox-head"><span><FlaskConical size={14}/> FINANCIAL FRONTIER / LAB</span><strong>{ru?"ГИПОТЕЗЫ · НЕ ВЫВОДЫ":"HYPOTHESES · NOT RESULTS"}</strong></header>
      <div className="veto-sandbox-lab-content">
        <div className="veto-sandbox-hypotheses" role="group" aria-label={ru?"Гипотеза":"Hypothesis"} data-intro-swipe-ignore>
          {HYPOTHESES.map((h,index)=><button type="button" key={h.id} aria-pressed={selected===index} className={selected===index?"is-active":""} onClick={()=>{setSelected(index);setShowProtocol(false)}}><small>{h.id}</small>{ru?h.ru:h.en}</button>)}
        </div>
        <div className="veto-sandbox-lab-card">
          <div className="veto-sandbox-lab-card-head"><span>{selectedHypothesis.id} / RESEARCH</span><em>{ru?"НЕ ПРОВЕРЕНО":"UNVERIFIED"}</em></div>
          <h3>{ru?selectedHypothesis.ru:selectedHypothesis.en}</h3>
          <p>{ru?selectedHypothesis.ruq:selectedHypothesis.enq}</p>
          <div className="veto-sandbox-research-steps"><div><small>01</small><strong>{ru?"Данные":"Data"}</strong><span>{ru?"Нужен источник":"Source needed"}</span></div><div><small>02</small><strong>OOS</strong><span>{ru?"Нужен тест":"Test needed"}</span></div><div><small>03</small><strong>PAPER</strong><span>{ru?"Нужен журнал":"Log needed"}</span></div></div>
          <button className="veto-sandbox-protocol" type="button" data-intro-swipe-ignore aria-expanded={showProtocol} onClick={()=>setShowProtocol((x)=>!x)}>{showProtocol?(ru?"Скрыть протокол":"Hide protocol"):(ru?"Протокол проверки":"Inspect protocol")}<SlidersHorizontal size={13}/></button>
          {showProtocol&&<p className="veto-sandbox-protocol-detail">{ru?"До выводов нужны первичные данные, разделение train/OOS, стоимость сделок, устойчивость результатов и независимая репликация. Здесь эксперименты не запускаются.":"Claims require source data, train/OOS separation, trading costs, robust results and independent replication. Experiments are not run here."}</p>}
        </div>
      </div>
      <p className="veto-sandbox-disclaimer"><Info size={12}/>{ru?"Не показываем выдуманную доходность и не называем гипотезы открытиями.":"No fabricated returns or unverified discovery claims."}</p>
    </section>
  );
}
