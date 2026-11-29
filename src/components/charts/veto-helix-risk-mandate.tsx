/**
 * HELIX PRIVATE / local-only risk-mandate preview.
 * Only owner-scoped DRAFT persistence; no bot activation or order API.
 */
import {useEffect,useMemo,useRef,useState} from "react";
import {AlertTriangle,Activity,LockKeyhole,Shield,SlidersHorizontal} from "lucide-react";
import {
  assessHelixRiskMandate,createHelixRiskSelection,HELIX_RISK_PRESETS,HELIX_RISK_HARD_CEILINGS,
  type HelixRiskMode,type HelixPaperSymbol,type HelixRiskSelection,
  type HelixDirectionFilter,
} from "@/domain/veto-helix-risk-mandate";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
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
    stop:"Расстояние до стопа, %",markets:"Разрешённые активы",
    direction:"Направление",side:{BOTH:"Авто",LONG_ONLY:"Только LONG",SHORT_ONLY:"Только SHORT"},
    preview:"Расчёт риск-бюджета",budget:"Бюджет риска на сделку",
    notional:"Максимальный размер позиции",estimated:"Расчётная потеря у стопа",
    dailyHalt:"Порог дневной остановки",peak:"Предел общей просадки",
    warning:"Сумма у стопа не гарантирована: гэп, задержка исполнения, ликвидация и ликвидность могут увеличить убыток.",
    restriction:"Стопы и общие лимиты потерь нельзя отключить; плечо не выше 1×.",
    illustrationNote:"Капитал и расстояние до стопа — только локальный пример расчёта и не сохраняются в профиль риска.",
    invalid:"Настройки не соответствуют правилам безопасности.",
    save:"Сохранить черновик",saving:"Сохраняю…",
    saved:"Сохранено в аккаунте",unsaved:"Черновик не сохранён",
    modified:"Несохранённые изменения",checking:"Проверяем доступ к хранилищу",
    signIn:"Войди в VETO Charts, чтобы сохранить настройки",
    accessRequired:"Для сохранения нужен активный доступ HELIX Private",membership:"Проверить подписку",
    executionCosts:"Модель учитывает торговые издержки за вход и выход",
    unavailable:"Хранилище HELIX пока недоступно в этой версии сайта",
    failed:"Ошибка сохранения — параметры остались на экране",
    noApply:"Сохранённый черновик не активирует бот и не меняет запущенный Paper.",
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
    stop:"Planned stop distance, %",markets:"Allowed markets",
    direction:"Direction",side:{BOTH:"Auto",LONG_ONLY:"LONG only",SHORT_ONLY:"SHORT only"},
    preview:"Illustrative risk budget",budget:"Per-trade risk allowance",
    notional:"Maximum modeled position",estimated:"Estimated loss at stop",
    dailyHalt:"Daily halt threshold",peak:"Peak drawdown limit",
    warning:"Planned stop loss is not guaranteed. Gaps, latency, liquidation and liquidity can increase losses.",
    restriction:"Stops and hard loss limits cannot be disabled; leverage remains at 1×.",
    illustrationNote:"Capital and stop distance are local illustrations, not stored as part of your risk profile.",
    invalid:"Selection exceeds the safety mandate.",
    save:"Save account draft",saving:"Saving…",
    saved:"Saved to account",unsaved:"Draft not saved",
    modified:"Unsaved changes",checking:"Checking secure storage",
    signIn:"Sign in to VETO Charts to save settings",
    accessRequired:"Saving requires an active HELIX Private membership",membership:"Check membership",
    executionCosts:"The model includes round-trip execution costs",
    unavailable:"HELIX storage is not available on this site version",
    failed:"Save failed — settings remain on screen only",
    noApply:"A saved draft never activates the bot or modifies an existing Paper run.",
  },
} as const;
type DraftState="CHECKING"|"SIGNED_OUT"|"ACCESS_REQUIRED"|"UNAVAILABLE"|"UNSAVED"|"MODIFIED"|"SAVING"|"SAVED"|"FAILED";
function decodeDraft(value:unknown):HelixRiskSelection|null{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const x=value as Record<string,unknown>;
  if(x["protocol_version"]!==1||x["status"]!=="DRAFT"||
    x["server_enforced"]!==false||
    !["CAPITAL_GUARD","BALANCED","DYNAMIC"].includes(String(x["mode"])))return null;
  const selection:HelixRiskSelection={
    mode:x["mode"] as HelixRiskMode,
    riskPerTradePct:Number(x["risk_per_trade_pct"]),
    dailyStopPct:Number(x["daily_stop_pct"]),
    grossExposurePct:Number(x["gross_exposure_pct"]),
    symbols:Array.isArray(x["symbols"])?x["symbols"] as HelixPaperSymbol[]:[],
    direction:x["direction"] as HelixDirectionFilter,
  };
  return assessHelixRiskMandate(selection,10000,2).accepted?selection:null;
}
const usd=(n:number)=>new Intl.NumberFormat("en-US",{
  style:"currency",currency:"USD",maximumFractionDigits:2,
}).format(n);
export function VetoHelixRiskMandate({ru}:Props){
  const t=ru?copy.ru:copy.en;
  const [selection,setSelection]=useState<HelixRiskSelection>(()=>createHelixRiskSelection("BALANCED"));
  const [equity,setEquity]=useState("10000");
  const [stopPct,setStopPct]=useState(2);
  const [draftStatus,setDraftStatus]=useState<DraftState>("CHECKING");
  const [ownerId,setOwnerId]=useState<string|null>(null);
  const edits=useRef(0);
  const preset=HELIX_RISK_PRESETS[selection.mode];
  const result=useMemo(()=>assessHelixRiskMandate(selection,Number(equity),stopPct),
    [selection,equity,stopPct]);
  useEffect(()=>{
    let active=true;
    const revision=edits.current;
    const load=async()=>{
      const db=vetoChartsSupabase();
      if(!db){if(active)setDraftStatus("UNAVAILABLE");return;}
      try{
        const auth=await db.auth.getUser();
        const uid=auth.data.user?.id;
        if(auth.error||!uid){
          if(active){setDraftStatus("SIGNED_OUT");setOwnerId(null);}return;
        }
        const access=await db.rpc("vc_helix_has_paper_access");
        if(!active)return;
        if(access.error){setDraftStatus("UNAVAILABLE");return;}
        if(access.data!==true){setDraftStatus("ACCESS_REQUIRED");return;}
        const found=await db.from("vc_helix_paper_risk_drafts")
          .select("owner_user_id,protocol_version,mode,risk_per_trade_pct,daily_stop_pct,gross_exposure_pct,symbols,direction,status,server_enforced")
          .eq("owner_user_id",uid).maybeSingle();
        if(!active)return;
        if(found.error){setDraftStatus("UNAVAILABLE");return;}
        setOwnerId(uid);
        if(edits.current!==revision){setDraftStatus("MODIFIED");return;}
        if(found.data){
          const stored=decodeDraft(found.data);
          if(!stored){setDraftStatus("FAILED");return;}
          setSelection(stored);setDraftStatus("SAVED");
        }else setDraftStatus("UNSAVED");
      }catch{if(active)setDraftStatus("UNAVAILABLE");}
    };
    void load();
    return()=>{active=false;};
  },[]);
  const changed=()=>{
    edits.current++;
    setDraftStatus(s=>
      s==="CHECKING"||s==="UNAVAILABLE"||s==="ACCESS_REQUIRED"||s==="SIGNED_OUT"?s:"MODIFIED");
  };
  const saveDraft=async()=>{
    if(!ownerId||!result.accepted||
      ["CHECKING","SAVING","UNAVAILABLE","ACCESS_REQUIRED","SIGNED_OUT"].includes(draftStatus))return;
    const revision=edits.current;
    setDraftStatus("SAVING");
    try{
      const db=vetoChartsSupabase();
      if(!db){setDraftStatus("UNAVAILABLE");return;}
      const auth=await db.auth.getUser();
      if(auth.error||auth.data.user?.id!==ownerId){
        setDraftStatus("SIGNED_OUT");setOwnerId(null);return;
      }
      const saved=await db.from("vc_helix_paper_risk_drafts").upsert({
        owner_user_id:ownerId,protocol_version:1,
        mode:selection.mode,risk_per_trade_pct:selection.riskPerTradePct,
        daily_stop_pct:selection.dailyStopPct,
        gross_exposure_pct:selection.grossExposurePct,
        symbols:[...selection.symbols],direction:selection.direction,
        status:"DRAFT",server_enforced:false,
      },{onConflict:"owner_user_id"}).select("owner_user_id,status,server_enforced").single();
      if(saved.error?.code==="42501"){
        const access=await db.rpc("vc_helix_has_paper_access");
        if(!access.error&&access.data!==true){setDraftStatus("ACCESS_REQUIRED");return;}
      }
      if(saved.error||!saved.data||saved.data.owner_user_id!==ownerId||
         saved.data.status!=="DRAFT"||saved.data.server_enforced!==false){
        setDraftStatus("FAILED");return;
      }
      setDraftStatus(edits.current===revision?"SAVED":"MODIFIED");
    }catch{setDraftStatus("FAILED");}
  };
  const update=(field:"riskPerTradePct"|"dailyStopPct"|"grossExposurePct",value:number)=>{
    changed();setSelection(prev=>({...prev,[field]:Number(value.toFixed(4))}));
  };
  const toggleSymbol=(symbol:HelixPaperSymbol)=>{changed();setSelection(prev=>{
    const symbols=prev.symbols.includes(symbol)?
      prev.symbols.filter(v=>v!==symbol):[...prev.symbols,symbol];
    return symbols.length?{...prev,symbols}:prev;
  });};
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
    <div className="vh-master-risk-boundary" data-helix-paper-boundary>
      <strong>{ru?"PAPER · Черновик мандата":"PAPER · Mandate draft"}</strong>
      <p>{t.noApply} {t.restriction}</p>
      <a href="/helix-private?view=risk&mode=live">{ru?"Отдельный мандат Live":"Separate Live mandate"}</a>
    </div>
    <div className="vhr-presets">{profiles.map(id=>{
      const m=HELIX_RISK_PRESETS[id];
      return <button type="button" key={id} aria-pressed={selection.mode===id}
        className={"vhr-preset"+(selection.mode===id?" is-selected":"")}
        onClick={()=>{changed();setSelection(createHelixRiskSelection(id));}}>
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
        <p className="vh-master-risk-illustration">{t.illustrationNote}</p>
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
            onClick={()=>{changed();setSelection(p=>({...p,direction:d}));}}>{t.side[d]}</button>)}</div></div>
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
        <p>{t.executionCosts} · {(HELIX_RISK_HARD_CEILINGS.modeledRoundTripExecutionBps/100).toFixed(2)}%</p>
        <p className="vhr-warning"><AlertTriangle size={16}/>{t.warning}</p>
      </aside>
    </div>
    <div className="vhr-draft-controls">
      <span role="status" className="vhr-draft-status">
        {draftStatus==="SAVED"?t.saved:draftStatus==="MODIFIED"?t.modified:
         draftStatus==="CHECKING"?t.checking:draftStatus==="SIGNED_OUT"?t.signIn:
         draftStatus==="ACCESS_REQUIRED"?t.accessRequired:draftStatus==="UNAVAILABLE"?t.unavailable:draftStatus==="FAILED"?t.failed:
         draftStatus==="SAVING"?t.saving:t.unsaved}
      </span>
      {draftStatus==="ACCESS_REQUIRED"&&<a className="vhr-save" href="/account?view=membership">{t.membership}</a>}
      <button className="vhr-save" type="button"
        disabled={!result.accepted||!ownerId||
          ["CHECKING","SAVING","UNAVAILABLE","ACCESS_REQUIRED","SIGNED_OUT","SAVED"].includes(draftStatus)}
        onClick={()=>void saveDraft()}>
        <LockKeyhole size={14}/>{draftStatus==="SAVING"?t.saving:t.save}
      </button>
    </div>
    <p className="vhr-draft-note">{t.noApply}</p>
    <footer className="vhr-foot"><Shield size={17}/>
      <p><strong>{t.restriction}</strong> {t.illustrationNote}</p>
      <span>PAPER PREVIEW ONLY</span>
    </footer>
  </section>;
}
