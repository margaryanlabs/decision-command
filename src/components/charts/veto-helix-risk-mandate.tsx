/**
 * HELIX PRIVATE / local-only risk-mandate preview.
 * No credential, database mutation, orders or server profile switch.
 */
import {useMemo,useState} from "react";
import {AlertTriangle,Activity,LockKeyhole,Shield,SlidersHorizontal} from "lucide-react";
import {
  assessHelixRiskMandate,createHelixRiskSelection,HELIX_RISK_PRESETS,
  type HelixRiskMode,type HelixPaperSymbol,type HelixRiskSelection,
  type HelixDirectionFilter,
} from "@/domain/veto-helix-risk-mandate";
import "./veto-helix-risk-mandate.css";

type Props={ru:boolean};
const profiles:readonly HelixRiskMode[]=["CAPITAL_GUARD","BALANCED","DYNAMIC"];
const markets:readonly HelixPaperSymbol[]=["BTC","ETH","SOL"];
const directions:readonly HelixDirectionFilter[]=["BOTH","LONG_ONLY","SHORT_ONLY"];
const copy={
  ru:{
    eyebrow:"RISK MANDATE / 001",title:"Настрой характер HELIX",
    desc:"Выбирай допустимый риск, а не обещаемую доходность. Серверные ограничения нельзя отключить.",
    badge:"ПРЕДПРОСМОТР · НЕ АКТИВИРОВАН",
    modes:{
      CAPITAL_GUARD:["Защита капитала","Меньше сделок и экспозиция"],
      BALANCED:["Сбалансированный","Умеренный бюджет риска"],
      DYNAMIC:["Динамичный","Максимум в пределах HELIX"],
    },
    risk:"Риск на сделку",daily:"Дневной лимит потерь",
    exposure:"Предельная экспозиция",capital:"Виртуальный капитал, USD",
    stop:"Расстояние до стопа",markets:"Разрешённые активы",
    direction:"Направление",side:{BOTH:"Авто",LONG_ONLY:"Только LONG",SHORT_ONLY:"Только SHORT"},
    preview:"Расчёт риск-бюджета",budget:"Бюджет риска на сделку",
    notional:"Максимальный размер позиции",estimated:"Расчётная потеря у стопа",
    dailyHalt:"Порог дневной остановки",peak:"Предел общей просадки",
    warning:"Сумма у стопа не гарантирована: гэп, задержка исполнения, ликвидация и ликвидность могут увеличить убыток.",
    restriction:"Стопы и общие лимиты потерь нельзя отключить; плечо не выше 1×.",
    unsaved:"Настройки пока существуют только на экране, не сохранены в аккаунте и не влияют на торговлю.",
    invalid:"Настройки не соответствуют правилам безопасности.",
  },
  en:{
    eyebrow:"RISK MANDATE / 001",title:"Define your HELIX risk mandate",
    desc:"Choose risk limits, not promised returns. The server safety rules cannot be disabled.",
    badge:"PREVIEW · NOT ACTIVATED",
    modes:{
      CAPITAL_GUARD:["Capital Guard","Lower exposure and fewer entries"],
      BALANCED:["Balanced","Moderate risk budgets"],
      DYNAMIC:["Dynamic","Highest permitted HELIX limits"],
    },
    risk:"Risk per trade",daily:"Daily loss limit",
    exposure:"Maximum exposure",capital:"Virtual capital, USD",
    stop:"Planned stop distance",markets:"Allowed markets",
    direction:"Direction",side:{BOTH:"Auto",LONG_ONLY:"LONG only",SHORT_ONLY:"SHORT only"},
    preview:"Illustrative risk budget",budget:"Per-trade risk allowance",
    notional:"Maximum modeled position",estimated:"Estimated loss at stop",
    dailyHalt:"Daily halt threshold",peak:"Peak drawdown limit",
    warning:"Planned stop loss is not guaranteed. Gaps, latency, liquidation and liquidity can increase losses.",
    restriction:"Stops and hard loss limits cannot be disabled; leverage remains at 1×.",
    unsaved:"Changes remain on this screen, are not saved to your account and do not affect trading.",
    invalid:"Selection exceeds the safety mandate.",
  },
} as const;
const usd=(n:number)=>new Intl.NumberFormat("en-US",{
  style:"currency",currency:"USD",maximumFractionDigits:2,
}).format(n);
export function VetoHelixRiskMandate({ru}:Props){
  const t=ru?copy.ru:copy.en;
  const [selection,setSelection]=useState<HelixRiskSelection>(()=>createHelixRiskSelection("BALANCED"));
  const [equity,setEquity]=useState("10000");
  const [stopPct,setStopPct]=useState(2);
  const preset=HELIX_RISK_PRESETS[selection.mode];
  const result=useMemo(()=>assessHelixRiskMandate(selection,Number(equity),stopPct),
    [selection,equity,stopPct]);
  const update=(field:"riskPerTradePct"|"dailyStopPct"|"grossExposurePct",value:number)=>
    setSelection(prev=>({...prev,[field]:Number(value.toFixed(4))}));
  const toggleSymbol=(symbol:HelixPaperSymbol)=>setSelection(prev=>{
    const symbols=prev.symbols.includes(symbol)?
      prev.symbols.filter(v=>v!==symbol):[...prev.symbols,symbol];
    return symbols.length?{...prev,symbols}:prev;
  });
  const parameters=([
    ["riskPerTradePct",t.risk,.01,preset.maxRiskPerTradePct,.01],
    ["dailyStopPct",t.daily,.1,preset.maxDailyStopPct,.1],
    ["grossExposurePct",t.exposure,1,preset.maxGrossExposurePct,1],
  ] as const);
  return <section className="vhr-root" data-helix-risk-preview aria-label={t.title}>
    <header className="vhr-head">
      <div><span className="vhr-overline"><SlidersHorizontal size={14}/>{t.eyebrow}</span>
        <h3>{t.title}</h3><p>{t.desc}</p></div>
      <span className="vhr-badge"><LockKeyhole size={13}/>{t.badge}</span>
    </header>
    <div className="vhr-presets">{profiles.map(id=>{
      const m=HELIX_RISK_PRESETS[id];
      return <button type="button" key={id} aria-pressed={selection.mode===id}
        className={"vhr-preset"+(selection.mode===id?" is-selected":"")}
        onClick={()=>setSelection(createHelixRiskSelection(id))}>
        <span className="vhr-code">HELIX / {id.replaceAll("_"," ")}</span>
        <strong>{t.modes[id][0]}</strong><small>{t.modes[id][1]}</small>
        <span className="vhr-preset-foot">{m.maxRiskPerTradePct}% / TRADE · {m.maxDailyStopPct}% / DAY</span>
      </button>;
    })}</div>
    <div className="vhr-layout">
      <div className="vhr-controls">
        <div className="vhr-section-label"><Activity size={15}/> RISK FIREWALL / LIMITS</div>
        {parameters.map(([key,title,min,max,step])=>
          <label className="vhr-slider" key={key}>
            <span><span>{title}</span><strong>{selection[key].toFixed(key==="grossExposurePct"?0:2)}%</strong></span>
            <input type="range" min={min} max={max} step={step} value={selection[key]}
              onChange={event=>update(key,Number(event.currentTarget.value))}/>
            <small>MAX {max}%</small>
          </label>)}
        <div className="vhr-inputs">
          <label>{t.capital}<input type="number" min="100" max="1000000000" step="100"
            value={equity} onChange={e=>setEquity(e.currentTarget.value)}/></label>
          <label>{t.stop}<input type="number" min="0.1" max="20" step="0.1"
            value={stopPct} onChange={e=>setStopPct(Number(e.currentTarget.value))}/></label>
        </div>
        <div className="vhr-picker"><span>{t.markets}</span><div>{markets.map(m=>
          <button key={m} type="button" aria-pressed={selection.symbols.includes(m)}
            onClick={()=>toggleSymbol(m)}>{m}</button>)}</div></div>
        <div className="vhr-picker"><span>{t.direction}</span><div>{directions.map(d=>
          <button type="button" key={d} aria-pressed={selection.direction===d}
            onClick={()=>setSelection(p=>({...p,direction:d}))}>{t.side[d]}</button>)}</div></div>
      </div>
      <aside className="vhr-outcome">
        <div className="vhr-section-label"><Shield size={15}/>{t.preview}</div>
        {result.accepted&&result.estimated?<><div className="vhr-hero">
          <small>{t.budget}</small><strong>{usd(result.estimated.riskBudgetUsd)}</strong>
        </div><dl className="vhr-facts">
          <div><dt>{t.notional}</dt><dd>{usd(result.estimated.maxNotionalUsd)}</dd></div>
          <div><dt>{t.estimated}</dt><dd>{usd(result.estimated.estimatedLossAtPlannedStopUsd)}</dd></div>
          <div><dt>{t.dailyHalt}</dt><dd>{usd(result.estimated.dailyCircuitBreakerUsd)}</dd></div>
          <div><dt>{t.peak}</dt><dd>{usd(result.estimated.peakDrawdownCircuitBreakerUsd)}</dd></div>
        </dl><div className="vhr-meta">
          <span>1×</span><span>{preset.maxTradesPerDay} MAX TRADES/DAY</span>
          <span>{preset.maxHoldingHours}H HOLD</span>
          <span>{preset.maxSpreadBps} BPS SPREAD</span>
        </div></>:<p className="vhr-invalid" role="alert">{t.invalid}</p>}
        <p className="vhr-warning"><AlertTriangle size={16}/>{t.warning}</p>
      </aside>
    </div>
    <footer className="vhr-foot"><Shield size={17}/>
      <p><strong>{t.restriction}</strong> {t.unsaved}</p>
      <span>PAPER PREVIEW ONLY</span>
    </footer>
  </section>;
}
