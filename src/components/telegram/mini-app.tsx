import {lazy,Suspense,useCallback,useEffect,useRef,useState} from "react";
import {ArrowRight, Bell, CandlestickChart, ChevronLeft, ChevronRight, CircleHelp, CreditCard, Expand, House, Layers3, Shield, UserRound, Wallet} from "lucide-react";
import {MarketList,marketPref,persistMarketPref,useTelegramQuotes} from "./market-feed";
import {CHARTS_PLANS} from "@/domain/veto-charts-commerce";
import {api,errorCopy,getNative,launch,words,type Lang,type Native} from "./client";
import {Editor} from "./editor";
import "./telegram.css";

const Markets=lazy(()=>import("./markets").then(module=>({default:module.SuperMarkets})));
const WalletPanel=lazy(()=>import("./wallet").then(module=>({default:module.WalletPanel})));
const rootTabs=[
  ["overview","Home","Главная",House],["markets","Markets","Рынки",CandlestickChart],
  ["helix","HELIX","HELIX",Shield],["wallet","Wallet","Кошелёк",Wallet],["account","Account","Профиль",UserRound],
] as const;
const extraTabs=["decisions","notifications","membership","assist","connection"] as const;
type RootTab=typeof rootTabs[number][0];
type Tab=RootTab|typeof extraTabs[number];
const isTab=(value:unknown):value is Tab=>rootTabs.some(([key])=>key===value)||extraTabs.some(key=>key===value);
const parents:Record<typeof extraTabs[number],RootTab>={decisions:"helix",notifications:"overview",membership:"account",assist:"overview",connection:"account"};
const rootTab=(tab:Tab)=>tab in parents?parents[tab as keyof typeof parents]:tab as RootTab;
type Dialogue={question:string;text:string;source:string;evidence:string[]};
type Destination={tab:Tab;hash?:string|undefined;question?:string|undefined};
type Prefs={enabled:boolean;critical:boolean;important:boolean;informational:boolean;daily?:boolean;weekly?:boolean;timezone:string;
  quiet:{start:string;end:string}|null;instruments:string[];venues:string[];strategies:string[];events:string[]};
type Profile={linked:boolean;pending:boolean;approved:boolean;locale:Lang;botAvailable:boolean;preferences:Prefs;ton:boolean};
type Paper={available:boolean;runs:{id:string;instrument:string;status:string;updatedAt:string;balance:number|null;lastCaptureAt:string|null;source:string|null;
  position:{side:string;entry:number|null}|null}[];decisions:{instrument:string;action:string;reason:string;when:string;hash:string;net?:number|null;fee?:number|null}[];
  period:{days:number;complete:boolean;closed:number|null;realized:number|null;fees:number|null;riskEvents:number|null;waitReasons:[string,number][]}|null};

type Membership={tier:string;membership:{activeUntil:string}|null;products:{plan:string;amount:number}[];
  history:{id:string;plan:string;amount:number;cancelled_at:string|null;vc_telegram_stars_receipts:{ends_at:string;refunded_at:string|null}[]}[]};

function useData<T>(action:string,active:boolean,lang:Lang,days?:number,id?:string){
  const [value,setValue]=useState<T|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false),[version,refresh]=useState(0);
  useEffect(()=>{
    if(!active)return;
    let live=true;
    setLoading(true);setError("");
    if(id)setValue(null);
    void api<T>(action,id?{id}:days?{days}:{}).then(v=>{if(live)setValue(v);}).catch(e=>{if(live)setError(errorCopy(lang,e));})
      .finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;};
  },[active,action,days,id,lang,version]);
  return {value,error,loading,refresh:()=>refresh(v=>v+1)};
}
function stamp(lang:Lang,s:string){return new Date(s).toLocaleString(lang,{dateStyle:"medium",timeStyle:"short"});}
function usd(lang:Lang,n:number|null){return n===null?"—":new Intl.NumberFormat(lang,{style:"currency",currency:"USD"}).format(n);}
function Empty({lang,unavailable=false}:{lang:Lang;unavailable?:boolean}){
  return <p>{unavailable?words(lang,"The source is temporarily unavailable.","Источник временно недоступен."):
    words(lang,"No confirmed records yet.","Подтверждённых записей пока нет.")}</p>;
}
function PaperPanel({lang,view}:{lang:Lang;view:"helix"|"decisions"}){
  const [days,setDays]=useState(1);
  const {value,error,loading,refresh}=useData<Paper>("paper",true,lang,days);
  const period=value?.period;
  return <>
    <section className="tg-panel">
      <div className="tg-heading"><h2>{view==="helix"?"HELIX Paper":words(lang,"Decision evidence","История решений")}</h2>
        <button className="tg-control" disabled={loading} onClick={refresh}>{words(lang,"Refresh","Обновить")}</button></div>
      <p>{words(lang,"Verified simulation ledger","Подтверждённый журнал симуляции")}</p>
      {loading&&!value?<p role="status">{words(lang,"Loading…","Загрузка…")}</p>:null}
      {error?<p role="alert">{error}</p>:null}
      {value&&!value.available&&<Empty lang={lang} unavailable/>}
      {value?.available&&view==="helix"&&(value.runs.length?value.runs.map(run=><article className="tg-post" key={run.id}>
        <div className="tg-heading"><h3>{run.instrument} · Paper</h3><span>{run.status}</span></div>
        <p>{words(lang,"Simulated balance","Виртуальный баланс")} · {usd(lang,run.balance)}</p>
        {run.position&&<p>{words(lang,"Open simulated position","Открытая позиция Paper")} · {run.position.side} · {usd(lang,run.position.entry)}</p>}
        <dl className="tg-dl"><dt>{words(lang,"Observation source","Источник наблюдения")}</dt><dd>{run.source??"—"}</dd>
        <dt>{words(lang,"Last ledger capture","Последняя запись")}</dt><dd>{run.lastCaptureAt?stamp(lang,run.lastCaptureAt):"—"}</dd></dl>
      </article>):<Empty lang={lang}/>)}
      {value?.available&&view==="decisions"&&(value.decisions.length?value.decisions.map(d=><article className="tg-post" key={d.hash}>
        <h3>{d.instrument} · {d.action}</h3><p>{d.reason}</p><time>{stamp(lang,d.when)}</time>
        <details><summary>Evidence SHA-256</summary><code className="tg-code">{d.hash}</code></details>
      </article>):<Empty lang={lang}/>)}
    </section>
    {view==="helix"&&<section className="tg-panel">
      <div className="tg-heading"><h2>{words(lang,"Performance","Результаты")}</h2>
        <select aria-label={words(lang,"Reporting period","Период отчёта")} value={days} onChange={e=>setDays(Number(e.target.value))}>
          <option value={1}>{words(lang,"24 hours","24 часа")}</option><option value={7}>{words(lang,"7 days","7 дней")}</option>
        </select></div>
      {period?<><dl className="tg-dl"><dt>{words(lang,"Closed trades","Закрытые сделки")}</dt><dd>{period.closed??"—"}</dd>
        <dt>Realized PnL</dt><dd>{usd(lang,period.realized)}</dd><dt>{words(lang,"Modelled fees","Комиссии Paper")}</dt><dd>{usd(lang,period.fees)}</dd>
        <dt>Risk Firewall</dt><dd>{period.riskEvents??"—"}</dd></dl>
        {!period.complete&&<p>{words(lang,"Incomplete reporting period.","Неполный отчёт за период.")}</p>}
        {period.waitReasons.length>0&&<details><summary>{words(lang,"Reasons for WAIT","Причины WAIT")}</summary>
          {period.waitReasons.map(([reason,count])=><div className="tg-row" key={reason}><span>{reason}</span><span>{count}</span></div>)}</details>}
      </>:<Empty lang={lang}/>}
    </section>}
  </>;
}
function Preferences({lang,profile,saved,saveLabel}:{lang:Lang;profile:Profile;saved:()=>void;saveLabel:string}){
  const [p,setP]=useState(profile.preferences),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const flags=["enabled","critical","important","informational","daily","weekly"] as const;
  const filters=["instruments","venues","strategies","events"] as const;
  const names={enabled:["Enable personal notifications","Включить персональные уведомления"],critical:["Critical","Критические"],
    important:["Important","Важные"],informational:["Informational","Информационные"],
    daily:["Daily report at 09:00","Отчёт каждый день в 09:00"],weekly:["Weekly report on Monday at 09:00","Отчёт по понедельникам в 09:00"],
    instruments:["Instruments","Инструменты"],
    venues:["Sources","Источники"],strategies:["Strategies","Стратегии"],events:["Event categories","Категории событий"]} as const;
  return <section className="tg-panel"><h2>{words(lang,"Alert preferences","Настройки уведомлений")}</h2>
    {!profile.botAvailable&&<p>{words(lang,"Send /start to the bot to allow private alerts.","Отправьте боту /start, чтобы получать личные уведомления.")}</p>}
    <form className="tg-form" onSubmit={e=>{e.preventDefault();setBusy(true);setError("");void api("notifications",{preferences:p})
      .then(saved).catch(e=>setError(errorCopy(lang,e))).finally(()=>setBusy(false));}}>
      {flags.map(key=><label className="tg-check" key={key}><input type="checkbox" checked={p[key]===true} onChange={e=>setP({...p,[key]:e.target.checked})}/>{words(lang,names[key][0],names[key][1])}</label>)}
      <label>{words(lang,"Time zone","Часовой пояс")}<input required maxLength={64} value={p.timezone} onChange={e=>setP({...p,timezone:e.target.value})} placeholder="Asia/Tbilisi"/></label>
      <label className="tg-check"><input type="checkbox" checked={!!p.quiet} onChange={e=>setP({...p,quiet:e.target.checked?{start:"23:00",end:"07:00"}:null})}/>
        {words(lang,"Quiet hours","Тихие часы")}</label>
      {p.quiet&&<div className="tg-grid">{(["start","end"] as const).map(k=><label key={k}>{k==="start"?words(lang,"From","С"):words(lang,"To","До")}
        <input type="time" required value={p.quiet?.[k]??""} onChange={e=>{if(p.quiet)setP({...p,quiet:{...p.quiet,[k]:e.target.value}});}}/></label>)}</div>}
      {filters.map(k=><label key={k}>{words(lang,names[k][0],names[k][1])}
        <input defaultValue={p[k].join(", ")} maxLength={600} onChange={e=>setP({...p,[k]:e.target.value.split(",").map(v=>v.trim()).filter(Boolean)})}
          placeholder={k==="instruments"?"BTC, ETH":words(lang,"All","Все")}/></label>)}
      <button className="tg-primary" disabled={busy}>{saveLabel}</button>
    </form>{error&&<p role="alert">{error}</p>}
  </section>;
}
function Assist({lang,initial="",hash,go,messages,onReply}:{lang:Lang;initial?:string|undefined;hash?:string|undefined;go:(d:Destination)=>void;messages:Dialogue[];onReply:(message:Dialogue)=>void}){
  const [question,setQuestion]=useState(initial);
  const [error,setError]=useState(""),[pending,setPending]=useState("");
  const prompts=[words(lang,"Why did HELIX Paper wait?","Почему HELIX Paper выбрал WAIT?"),
    words(lang,"Show my recent risk decisions","Покажи мои последние решения по риску"),words(lang,"What is my plan?","Какой у меня тариф?")];
  function ask(input:string){
    const q=input.trim();if(!q||pending)return;
    setError("");setPending(q);setQuestion("");
    void api<{text:string;source:string;evidence:string[]}>("ask",{question:q,...(hash?{hash}:{})}).then(answer=>
      onReply({question:q,...answer})).catch(e=>{setQuestion(q);setError(errorCopy(lang,e));}).finally(()=>setPending(""));
  }
  return <>
    <ScreenTitle title="Ask VETO" description={words(lang,"Answers from VETO Help, Billing and your Paper evidence.","Ответы на основе справки VETO, Billing и ваших данных Paper.")}/>
    <section className="tg-panel tg-assistant">
      {!messages.length&&!pending&&<div className="tg-assist-prompts">{prompts.map(q=><button type="button" className="tg-control" key={q} onClick={()=>ask(q)}>{q}</button>)}</div>}
      <div className="tg-thread" aria-live="polite">{messages.map((m,i)=><div className="tg-turn" key={i}>
        <div className="tg-question">{m.question}</div><article className="tg-answer"><small>{m.source}</small><p>{m.text}</p>
        {m.evidence.map((id,index)=><button className="tg-control" key={id} onClick={()=>go({tab:"decisions",hash:id})}>Evidence {index+1}</button>)}</article></div>)}
        {pending&&<div className="tg-turn"><div className="tg-question">{pending}</div><Loading lang={lang}/></div>}</div>
      {error&&<p role="alert">{error}</p>}
      <form className="tg-chat-form" onSubmit={e=>{e.preventDefault();ask(question);}}>
        <textarea rows={2} aria-label={words(lang,"Question","Вопрос")} required maxLength={800} value={question} onChange={e=>setQuestion(e.target.value)}
          placeholder={words(lang,"Ask about a Paper decision…","Спросите о решении Paper…")}/>
        <button className="tg-primary" disabled={!!pending||!question.trim()}>{words(lang,"Send","Отправить")}</button>
      </form>
    </section>
  </>;
}
function MembershipPanel({lang,native}:{lang:Lang;native:Native}){
  const r=useData<Membership>("membership",true,lang);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false);
  return <section className="tg-panel"><h2>{words(lang,"Membership","Подписка")}</h2>
    {r.error&&<p role="alert">{r.error}</p>}
    {r.value&&<><strong className="tg-value">{r.value.tier}</strong>
      {r.value.membership&&<p>{words(lang,"Access through","Доступ до")} · {stamp(lang,r.value.membership.activeUntil)}</p>}
      {native.openInvoice&&r.value.products.map(p=><button className="tg-primary" key={p.plan} disabled={busy} onClick={()=>{
        setBusy(true);setError("");void api<{url:string}>("stars-invoice",{plan:p.plan}).then(a=>{
          native.openInvoice?.(a.url,status=>{setBusy(false);if(status==="paid"||status==="pending")r.refresh();});
        }).catch(e=>{setError(errorCopy(lang,e));setBusy(false);});
      }}>{p.plan} · {p.amount} ⭐ / 30d</button>)}
      {!r.value.products.length&&<p>{words(lang,"New Stars subscriptions are currently unavailable.","Новые подписки через Stars сейчас недоступны.")}</p>}
      {!!r.value.history.length&&<h3>{words(lang,"Stars receipts","История Stars")}</h3>}
      {r.value.history.map(h=><article className="tg-post" key={h.id}>
        <h3>{h.plan} · {h.amount} ⭐</h3>
        {h.vc_telegram_stars_receipts.map(x=><p key={x.ends_at}>{stamp(lang,x.ends_at)} · {x.refunded_at?words(lang,"Refunded","Возвращено"):words(lang,"Paid through","Оплачено до")}</p>)}
        {!h.cancelled_at&&<button className="tg-control" disabled={busy} onClick={()=>{
          if(!window.confirm(words(lang,"Turn off the next Stars renewal?","Отключить следующее продление Stars?")))return;
          setBusy(true);setError("");void api("stars-cancel",{id:h.id}).then(r.refresh)
            .catch(e=>setError(errorCopy(lang,e))).finally(()=>setBusy(false));
        }}>{words(lang,"Turn off renewals","Отключить продление")}</button>}
      </article>)}
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
function WebLink({lang}:{lang:Lang}){
  const [status,setStatus]=useState<{linked:boolean;username:string|null}|null>(null),[code,setCode]=useState(""),
    [error,setError]=useState(""),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
  const needsLogin=error===errorCopy(lang,new Error("VETO_LOGIN_REQUIRED"));
  useEffect(()=>{void api<{linked:boolean;username:string|null}>("web-status",{},true).then(setStatus)
    .catch(e=>setError(errorCopy(lang,e)));},[lang]);
  return <section className="tg-panel"><h1>{words(lang,"Connect Telegram to VETO","Привязка Telegram к VETO")}</h1>
    {error&&<p role="alert">{error}</p>}
    {needsLogin?<a className="tg-primary" href="/login?returnTo=%2Ftelegram%3Fview%3Dlink">{words(lang,"Sign in to VETO","Войти в VETO")}</a>:
      status?.linked?<><p>{words(lang,"Telegram connected","Telegram привязан")}{status.username?" · @"+status.username:""}</p>
      <button className="tg-control" disabled={busy} onClick={()=>{
        if(!window.confirm(words(lang,"Disconnect Telegram and revoke its sessions?","Отвязать Telegram и отозвать сессии?")))return;
        setBusy(true);void api("web-unlink",{},true).then(()=>setStatus({linked:false,username:null}))
          .catch(e=>setError(errorCopy(lang,e))).finally(()=>setBusy(false));
      }}>{words(lang,"Unlink Telegram","Отвязать Telegram")}</button></>:
      done?<p role="status">{words(lang,"Return to Telegram and confirm the connection there.","Вернитесь в Telegram и подтвердите привязку там.")}</p>:
      status&&<form className="tg-form" onSubmit={e=>{e.preventDefault();setBusy(true);setError("");
        void api("web-approve",{code},true).then(()=>setDone(true)).catch(e=>setError(errorCopy(lang,e))).finally(()=>setBusy(false));}}>
        <label>{words(lang,"One-time code from VETO in Telegram","Одноразовый код из VETO в Telegram")}
          <input autoComplete="one-time-code" maxLength={24} required value={code} onChange={e=>setCode(e.target.value)}/></label>
        <button className="tg-primary" disabled={busy}>{words(lang,"Approve connection","Подтвердить привязку")}</button>
      </form>}
  </section>;
}
function Connection({lang,state,native,refresh,onLinked}:{lang:Lang;state:Profile;native:Native;refresh:()=>Promise<void>;onLinked:()=>void}){
  const [code,setCode]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const confirm=useCallback(()=>{
    setBusy(true);setError("");void api("link-confirm").then(refresh).then(onLinked).catch(e=>setError(errorCopy(lang,e))).finally(()=>setBusy(false));
  },[refresh,onLinked,lang]);
  useEffect(()=>{
    const main=native.MainButton;
    if(!state.approved||!main)return;
    main.setText(words(lang,"Confirm connection","Подтвердить привязку"));main.onClick(confirm);main.show();
    return ()=>{main.offClick(confirm);main.hide();};
  },[state.approved,lang,native,confirm]);
  return <section className="tg-panel">
    <h2>{words(lang,"Connect your VETO account","Привяжите аккаунт VETO")}</h2>
    <p>{words(lang,"On the VETO website in your browser, open /telegram?view=link and approve the code while signed in. Then confirm here.",
      "В браузере откройте на сайте VETO /telegram?view=link и подтвердите код в своём аккаунте. Затем завершите привязку здесь.")}</p>
    {code&&<code className="tg-code tg-link-code">{code.match(/.{1,4}/g)?.join(" ")}</code>}
    <div className="tg-actions">
      {!state.approved&&<button className="tg-primary" disabled={busy} onClick={()=>{
        setBusy(true);setError("");void api<{code:string}>("link").then(a=>setCode(a.code)).then(refresh)
          .catch(e=>setError(errorCopy(lang,e))).finally(()=>setBusy(false));
      }}>{code?words(lang,"Get new code","Обновить код"):words(lang,"Get link code","Получить код")}</button>}
      {code&&!state.approved&&<a className="tg-control" href={`/telegram?view=link&lang=${lang}`} target="_blank"
        rel="noopener noreferrer" onClick={event=>{
          if(!native.openLink)return;
          event.preventDefault();
          native.openLink(event.currentTarget.href);
        }}>{words(lang,"Approve on VETO","Подтвердить на сайте VETO")}</a>}
      {(state.pending||code)&&<button className="tg-control" disabled={busy} onClick={confirm}>{words(lang,"Confirm here","Подтвердить здесь")}</button>}
    </div>{error&&<p role="alert">{error}</p>}
  </section>;
}
function Loading({lang}:{lang:Lang}){
  return <div className="tg-loading" role="status" aria-label={words(lang,"Loading","Загрузка")}><i/><i/><i/></div>;
}
function ScreenTitle({title,description}:{title:string;description?:string}){
  return <header className="tg-screen-title"><h1>{title}</h1>{description&&<p>{description}</p>}</header>;
}
function Tile({icon:Icon,title,detail,action}:{icon:typeof Shield;title:string;detail:string;action:()=>void}){
  return <button className="tg-tile" onClick={action}><span className="tg-tile-icon"><Icon size={19}/></span>
    <span><b>{title}</b><small>{detail}</small></span><ChevronRight size={17}/></button>;
}
type Mandate={run_id:string;risk_per_trade_pct:number;daily_stop_pct:number;gross_exposure_pct:number;peak_drawdown_pct:number;max_trades_per_day:number;direction:string;created_at:string};
function Helix({lang,go}:{lang:Lang;go:(d:Destination)=>void}){
  const [view,setView]=useState("overview");
  const risk=useData<{mandates:Mandate[]}>("paper-risk",view==="risk",lang);
  return <>
    <ScreenTitle title="HELIX" description={words(lang,"Strategy monitoring and simulation ledger.","Мониторинг стратегии и журнал симуляций.")}/>
    <div className="tg-segment tg-wide" role="group" aria-label="HELIX">
      {[["overview","Paper","Paper"],["risk","Risk Firewall","Risk Firewall"]].map(([key,en,ru])=><button key={key} aria-pressed={view===key} onClick={()=>setView(key!)}>{words(lang,en!,ru!)}</button>)}
      <button onClick={()=>go({tab:"decisions"})}>{words(lang,"Decisions","Решения")}</button>
    </div>
    {view==="overview"?<PaperPanel lang={lang} view="helix"/>:<section className="tg-panel">
      <h2>Risk Mandate</h2>
      {risk.loading&&!risk.value&&<Loading lang={lang}/>}
      {risk.error&&<div role="alert"><p>{risk.error}</p><button className="tg-control" onClick={risk.refresh}>{words(lang,"Retry","Повторить")}</button></div>}
      {risk.value?.mandates.length===0&&<p>{words(lang,"A mandate appears here once HELIX creates a Paper run with enforced limits.",
        "Здесь появятся лимиты после запуска HELIX Paper с активным Risk Mandate.")}</p>}
      {risk.value?.mandates.map(m=><article className="tg-post" key={m.run_id}>
        <div className="tg-heading"><strong>{words(lang,"Paper risk limits","Лимиты Paper")}</strong><small>{stamp(lang,m.created_at)}</small></div>
        <dl className="tg-dl"><dt>{words(lang,"Risk per trade","Риск на сделку")}</dt><dd>{m.risk_per_trade_pct}%</dd>
          <dt>{words(lang,"Daily stop","Дневной стоп")}</dt><dd>{m.daily_stop_pct}%</dd>
          <dt>{words(lang,"Gross exposure","Валовая экспозиция")}</dt><dd>{m.gross_exposure_pct}%</dd>
          <dt>{words(lang,"Peak drawdown","Просадка от пика")}</dt><dd>{m.peak_drawdown_pct}%</dd>
          <dt>{words(lang,"Trades per day","Сделок в день")}</dt><dd>{m.max_trades_per_day}</dd></dl>
      </article>)}
    </section>}
  </>;
}
type MemoryRow={receipt_id:string;recorded_at:string;symbol:string;timeframe:string;receipt_sha256:string;outcomes?:{direction:string;result:string}[]};
type Evidence={evidence?:{source?:string;methodology?:string;receiptSha256?:string;hypotheses?:{direction:string;trigger:number;invalidation:number;outcome:{result:string}|null}[]}};
function Decisions({lang,hash,go}:{lang:Lang;hash?:string|undefined;go:(d:Destination)=>void}){
  const [view,setView]=useState<"paper"|"memory">("paper");
  const paper=useData<Paper>("paper",view==="paper",lang,7);
  const memory=useData<{receipts:MemoryRow[]}>("memory",view==="memory",lang);
  const [receipt,setReceipt]=useState<string>();
  const evidence=useData<Evidence>("memory-evidence",!!receipt,lang,undefined,receipt);
  const rows=paper.value?.decisions??[];
  const ordered=hash&&rows.some(d=>d.hash===hash)?[...rows.filter(d=>d.hash===hash),...rows.filter(d=>d.hash!==hash)]:rows;
  return <>
    <ScreenTitle title={words(lang,"Decisions","Решения")} description={words(lang,"Paper receipts and the decision history from your VETO account.","Квитанции Paper и история решений вашего аккаунта VETO.")}/>
    <div className="tg-segment tg-wide"><button aria-pressed={view==="paper"} onClick={()=>setView("paper")}>HELIX Paper</button>
      <button aria-pressed={view==="memory"} onClick={()=>setView("memory")}>Decision Memory</button></div>
    {view==="paper"?<section className="tg-panel"><h2>{words(lang,"Decision evidence","Свидетельства решений")}</h2>
      {paper.loading&&!paper.value&&<Loading lang={lang}/>}
      {paper.error&&<div role="alert"><p>{paper.error}</p><button className="tg-control" onClick={paper.refresh}>{words(lang,"Retry","Повторить")}</button></div>}
      {paper.value&&!ordered.length&&<Empty lang={lang} unavailable={!paper.value.available}/>}
      {hash&&paper.value&&!rows.some(d=>d.hash===hash)&&<p>{words(lang,"That receipt is outside the available recent history.","Квитанция выходит за доступное окно истории.")}</p>}
      {ordered.map(d=><details className="tg-post" key={d.hash} open={hash===d.hash||undefined}>
        <summary><b>{d.instrument} · {d.action}</b><time>{stamp(lang,d.when)}</time></summary>
        <p>{d.reason}</p>
        {(d.net!=null||d.fee!=null)&&<dl className="tg-dl">
          {d.net!=null&&<><dt>Realized Paper PnL</dt><dd>{usd(lang,d.net)}</dd></>}
          {d.fee!=null&&<><dt>{words(lang,"Modelled fee","Комиссия Paper")}</dt><dd>{usd(lang,d.fee)}</dd></>}
        </dl>}
        <small>Evidence SHA-256</small><code className="tg-code">{d.hash}</code>
        <button className="tg-control" onClick={()=>go({tab:"assist",hash:d.hash,question:words(lang,"Explain this HELIX Paper decision","Объясни это решение HELIX Paper")})}>Ask VETO</button>
      </details>)}
    </section>:<section className="tg-panel"><h2>Decision Memory</h2>
      {memory.loading&&!memory.value&&<Loading lang={lang}/>}
      {memory.error&&<div role="alert"><p>{memory.error}</p><button className="tg-control" onClick={memory.refresh}>{words(lang,"Retry","Повторить")}</button></div>}
      {memory.value?.receipts.length===0&&<Empty lang={lang}/>}
      {memory.value?.receipts.map(row=><article className="tg-post" key={row.receipt_id}>
        <div className="tg-heading"><b>{row.symbol} · {row.timeframe}</b><time>{stamp(lang,row.recorded_at)}</time></div>
        <p>{row.outcomes?.length?row.outcomes.map(x=>x.direction+" · "+x.result).join(" / "):words(lang,"Outcome pending","Исход ожидается")}</p>
        <button className="tg-control" aria-expanded={receipt===row.receipt_id} onClick={()=>setReceipt(old=>old===row.receipt_id?undefined:row.receipt_id)}>Evidence Passport</button>
        {receipt===row.receipt_id&&<div className="tg-preview">
          {evidence.loading?<Loading lang={lang}/>:evidence.error?<p role="alert">{evidence.error}</p>:evidence.value&&<>
            <p>{evidence.value.evidence?.source} · {evidence.value.evidence?.methodology}</p>
            <code className="tg-code">{row.receipt_sha256}</code>
            {evidence.value.evidence?.hypotheses?.map((item,i)=><div className="tg-row" key={i}><b>{item.direction}</b><span>{item.trigger} / {item.invalidation} · {item.outcome?.result??"—"}</span></div>)}
          </>}
        </div>}
      </article>)}
    </section>}
  </>;
}
type Inbox={unread:number;events:(Paper["decisions"][number]&{unread:boolean;priority:string})[]};
function Notifications({lang,profile,refresh,go}:{lang:Lang;profile:Profile;refresh:()=>Promise<void>;go:(d:Destination)=>void}){
  const [view,setView]=useState("inbox"),[filter,setFilter]=useState("all"),[error,setError]=useState("");
  const r=useData<Inbox>("paper-inbox",view==="inbox",lang);
  const events=r.value?.events.filter(x=>filter==="all"||x.priority===filter)??[];
  return <>
    <ScreenTitle title={words(lang,"Notifications","Уведомления")} description={words(lang,"HELIX Paper events and delivery preferences.","События HELIX Paper и настройки доставки.")}/>
    <div className="tg-segment tg-wide"><button aria-pressed={view==="inbox"} onClick={()=>setView("inbox")}>{words(lang,"Activity","События")}{r.value?.unread?" · "+r.value.unread:""}</button>
      <button aria-pressed={view==="settings"} onClick={()=>setView("settings")}>{words(lang,"Preferences","Настройки")}</button></div>
    {view==="settings"?<Preferences lang={lang} profile={profile} saved={()=>void refresh()} saveLabel={words(lang,"Save preferences","Сохранить настройки")}/>:<section className="tg-panel">
      <div className="tg-heading"><select value={filter} onChange={e=>setFilter(e.target.value)} aria-label={words(lang,"Priority","Приоритет")}>
        <option value="all">{words(lang,"All priorities","Все приоритеты")}</option><option value="critical">{words(lang,"Risk events","События риска")}</option>
        <option value="important">{words(lang,"Paper fills","Исполнения Paper")}</option><option value="informational">WAIT</option></select>
        <button className="tg-control" disabled={!r.value?.unread} onClick={()=>{setError("");void api("paper-inbox-read").then(r.refresh).catch(e=>setError(errorCopy(lang,e)));}}>{words(lang,"Mark read","Прочитано")}</button></div>
      {(error||r.error)&&<div role="alert"><p>{error||r.error}</p><button className="tg-control" onClick={r.refresh}>{words(lang,"Retry","Повторить")}</button></div>}
      {r.loading&&!r.value&&<Loading lang={lang}/>}
      {r.value&&!events.length&&<Empty lang={lang}/>}
      {events.map(x=><button className="tg-tile tg-inbox-event" key={x.hash} onClick={()=>go({tab:"decisions",hash:x.hash})}>
        <span className="tg-tile-icon"><Bell size={17}/></span><span><b>{x.instrument} · {x.action}{x.unread&&<i className="tg-unread"/>}</b><small>{x.reason}</small></span>
        <time>{stamp(lang,x.when)}</time></button>)}
    </section>}
  </>;
}
const featureNames:Record<string,[string,string]>={
  chart:["Charts","Графики"],public_context:["Public market context","Рыночный контекст"],
  academy_open:["Open Academy","Открытая Академия"],community_open:["Community","Сообщество"],paper_demo:["Paper demo","Демо Paper"],
  decision_card:["Decision Card","Карточка решения"],risk_budget:["Risk Budget","Бюджет риска"],journal:["Journal","Журнал"],basic_alerts:["Basic alerts","Базовые уведомления"],
  plus:["Everything in Plus","Всё из Plus"],ai_context:["AI context","Контекст ИИ"],strategy_lab:["Strategy Lab","Лаборатория стратегий"],
  paper_bot:["Paper Bot","Paper Bot"],challenge_engine:["Challenge Engine","Проверка гипотез"],
};
function Membership({lang,native,linked}:{lang:Lang;native:Native|null;linked:boolean}){
  return <>
    <ScreenTitle title={words(lang,"Membership","Подписка")} description={words(lang,"One VETO account across Charts and Telegram.","Один аккаунт VETO для Charts и Telegram.")}/>
    {linked&&native&&<MembershipPanel lang={lang} native={native}/>}
    <div className="tg-plan-grid">
      {(["FREE","PLUS","PRO"] as const).map((plan,i)=><article className="tg-plan" key={plan} data-pro={i===2||undefined}>
        <div className="tg-heading"><h2>{["Free","Plus","Pro"][i]}</h2><span className="tg-status">{i===0?"VETO": "Stars"}</span></div>
        <ul>{CHARTS_PLANS[plan].features.map(f=><li key={f}>{featureNames[f]?words(lang,...featureNames[f]):f}</li>)}</ul>
      </article>)}
    </div>
    <section className="tg-panel"><h2>{words(lang,"Payment support","Поддержка платежей")}</h2>
      <p>{words(lang,"Use /paysupport in the VETO bot for subscriptions and refunds.","Для вопросов о подписке и возврате используйте /paysupport в боте VETO.")}</p>
      <a className="tg-control" href="https://t.me/vetointelligence_bot">{words(lang,"Open bot","Открыть бота")}</a>
    </section>
  </>;
}
function GuestCTA({lang,native,go}:{lang:Lang;native:Native|null;go:(d:Destination)=>void}){
  return <section className="tg-panel tg-connection-prompt">
    <span className="tg-tile-icon"><UserRound size={20}/></span>
    <h2>{words(lang,"Connect your VETO account","Подключите аккаунт VETO")}</h2>
    <p>{words(lang,"Connect to view your HELIX Paper runs, decisions and notifications.","Подключите аккаунт, чтобы увидеть свои запуски HELIX Paper, решения и уведомления.")}</p>
    {native?<button className="tg-primary" onClick={()=>go({tab:"connection"})}>{words(lang,"Connect account","Подключить аккаунт")} <ArrowRight size={17}/></button>:
      <a className="tg-primary" href={launch}>{words(lang,"Open in Telegram","Открыть в Telegram")} <ArrowRight size={17}/></a>}
  </section>;
}
function Home({lang,profile,native,go,quotes}:{lang:Lang;profile:Profile|null;native:Native|null;go:(d:Destination)=>void;quotes:ReturnType<typeof useTelegramQuotes>["value"]}){
  const paper=useData<Paper>("paper",!!profile?.linked,lang);
  const latest=paper.value?.decisions[0];
  const active=paper.value?.runs.filter(x=>x.status==="RUNNING").length;
  const name=native?.initDataUnsafe?.user?.first_name?.trim().slice(0,35);
  return <>
    <section className="tg-home-hero">
      <div className="tg-hero-graphic" aria-hidden="true"/>
      <div className="tg-hero-main">
        <span className="tg-kicker"><i/> VETO INTELLIGENCE</span>
        <h1>{name&&profile?(lang==="ru"?"Привет, ":"Welcome, ")+name:words(lang,"Market overview","Обзор рынка")}</h1>
        <p>{words(lang,"TON markets and your HELIX Paper workspace.","Рынки TON и ваш рабочий раздел HELIX Paper.")}</p>
        <button className="tg-primary" onClick={()=>go({tab:"markets"})}><CandlestickChart size={17}/>{words(lang,"Open Charts","Открыть графики")}<ArrowRight size={17}/></button>
      </div>
    </section>
    <section className="tg-panel tg-home-markets">
      <div className="tg-heading"><h2>{words(lang,"TON ecosystem","Экосистема TON")}</h2>
        <button className="tg-text-button" onClick={()=>go({tab:"markets"})}>{words(lang,"Markets","Рынки")}<ChevronRight size={15}/></button></div>
      <MarketList lang={lang} quotes={quotes?.quotes??[]} open={()=>go({tab:"markets"})}/>
      <small>GeckoTerminal · USD · {words(lang,"REST snapshots","снимки REST")}</small>
    </section>
    <section className="tg-panel tg-home-workspace">
      <div className="tg-heading"><h2>{words(lang,"Your workspace","Рабочее пространство")}</h2>
        <span className="tg-status">{profile?.linked?"Paper":words(lang,"Guest","Гость")}</span></div>
      <Tile icon={Shield} title="HELIX Paper" detail={paper.value?.available&&active!==undefined?
        (lang==="ru"?`Активных запусков: ${active}`:`${active} active runs`):words(lang,"Simulations, positions and risk","Симуляции, позиции и риск")} action={()=>go({tab:"helix"})}/>
      {paper.value?.period?.riskEvents!=null&&<Tile icon={Shield} title="Risk Firewall"
        detail={words(lang,"Risk events · ","События риска · ")+paper.value.period.riskEvents}
        action={()=>go({tab:"helix"})}/>}
      <Tile icon={Layers3} title={words(lang,"Decision evidence","Свидетельства решений")} detail={latest?`${latest.instrument} · ${latest.action}`:words(lang,"Paper receipts and Decision Memory","Квитанции Paper и Decision Memory")}
        action={()=>go({tab:"decisions",hash:latest?.hash})}/>
      <Tile icon={CircleHelp} title="Ask VETO" detail={words(lang,"Help, account and Paper context","Справка, аккаунт и контекст Paper")} action={()=>go({tab:"assist"})}/>
      <Tile icon={Bell} title={words(lang,"Notifications","Уведомления")} detail={profile?.botAvailable?words(lang,"Bot delivery available","Доставка через бота доступна"):words(lang,"Paper activity and preferences","События Paper и настройки")} action={()=>go({tab:"notifications"})}/>
    </section>
    {!profile?.linked&&<GuestCTA lang={lang} native={native} go={go}/>}
  </>;
}
function getLaunchDestination(raw:unknown):Destination|null{
  if(isTab(raw))return {tab:raw};
  if(typeof raw==="string"&&/^decision_[a-f0-9]{64}$/.test(raw))return {tab:"decisions",hash:raw.slice(9)};
  return null;
}

export function TelegramApp(){
  const [lang,setLang]=useState<Lang>("en"),[native,setNative]=useState<Native|null>(null);
  const [stack,setStack]=useState<Destination[]>([{tab:"overview"}]),[standalone,setStandalone]=useState<"link"|"operator">();
  const [theme,setTheme]=useState<"dark"|"light">("dark"),[profile,setProfile]=useState<Profile|null>(null);
  const [error,setError]=useState(""),[full,setFull]=useState(false);
  const [transcript,setTranscript]=useState<Dialogue[]>([]);
  const [safe,setSafe]=useState({top:0,right:0,bottom:0,left:0});
  const pendingScroll=useRef(false);
  const quotes=useTelegramQuotes();
  const view=stack.at(-1)??{tab:"overview" as const};
  const refresh=useCallback(async()=>{const result=await api<Profile>("state");setProfile(result);setLang(result.locale);},[]);
  const back=useCallback(()=>{
    const sheet=document.querySelector<HTMLDialogElement>(".tg-app .tg-sheet[open]");
    if(sheet){sheet.close();return;}
    if(full){setFull(false);return;}
    pendingScroll.current=true;
    setStack(old=>old.length>1?old.slice(0,-1):old[0]?.tab!=="overview"?[{tab:"overview"}]:old);
  },[full]);
  function go(next:Destination,root=false){
    if(next.tab===view.tab&&!next.hash&&!next.question)return;
    native?.HapticFeedback?.selectionChanged?.();
    setFull(false);pendingScroll.current=true;
    setStack(old=>root?[next]:[...old.slice(-7),next]);
    if(root)persistMarketPref("veto-tg-tab",next.tab);
  }
  useEffect(()=>{if(pendingScroll.current){window.scrollTo(0,0);pendingScroll.current=false;}},[view.tab,view.hash]);
  useEffect(()=>{
    let live=true,cleanup:(()=>void)|undefined;
    const params=new URLSearchParams(window.location.search);
    const siteView=params.get("view");
    const selected=params.get("lang");
    const preferred=selected==="ru"||(!selected&&navigator.language.startsWith("ru"))?"ru":"en";
    const deviceScheme=window.matchMedia("(prefers-color-scheme: light)");
    setLang(preferred);
    const fromUrl=getLaunchDestination(siteView);
    const saved=getLaunchDestination(marketPref("veto-tg-tab",""));
    const setDevice=()=>setTheme(deviceScheme.matches?"light":"dark");
    setDevice();
    deviceScheme.addEventListener("change",setDevice);
    if(siteView==="operator"||siteView==="link"){setStandalone(siteView);return ()=>deviceScheme.removeEventListener("change",setDevice);}
    if(fromUrl||saved)setStack([fromUrl??saved!]);
    function load(){
      const bridge=getNative();
      if(!live||!bridge?.initData)return;
      deviceScheme.removeEventListener("change",setDevice);
      const sync=()=>{
        if(!live)return;
        const color=bridge.colorScheme==="light"?"light":"dark";
        setTheme(color);
        const first=bridge.safeAreaInset,second=bridge.contentSafeAreaInset;
        setSafe({top:(first?.top??0)+(second?.top??0),right:Math.max(first?.right??0,second?.right??0),
          bottom:Math.max(first?.bottom??0,second?.bottom??0),left:Math.max(first?.left??0,second?.left??0)});
        bridge.setHeaderColor?.(color==="dark"?"#0A0A0C":"#F5F5F6");
        bridge.setBackgroundColor?.(color==="dark"?"#0A0A0C":"#F5F5F6");
      };
      const authenticate=()=>api("signin",{initData:bridge.initData,locale:bridge.initDataUnsafe?.user?.language_code??preferred})
        .then(()=>api<Profile>("state")).then(result=>{if(live){setProfile(result);setLang(result.locale);setError("");}})
        .catch(e=>{if(live)setError(errorCopy(preferred,e));});
      const resume=()=>{if(!document.hidden)void api<Profile>("state").then(value=>{if(live)setProfile(value);}).catch(()=>{});};
      const changes=["themeChanged","safeAreaChanged","contentSafeAreaChanged","viewportChanged"];
      sync();changes.forEach(event=>bridge.onEvent?.(event,sync));
      document.addEventListener("visibilitychange",resume);
      bridge.ready();bridge.expand();setNative(bridge);
      const launched=getLaunchDestination(bridge.initDataUnsafe?.start_param);
      if(launched)setStack([launched]);
      void authenticate();
      return ()=>{
        changes.forEach(event=>bridge.offEvent?.(event,sync));document.removeEventListener("visibilitychange",resume);
      };
    }
    const script=document.createElement("script");
    if(getNative())cleanup=load();
    else{script.src="https://telegram.org/js/telegram-web-app.js";script.onload=()=>{cleanup=load();};document.head.append(script);}
    return ()=>{live=false;cleanup?.();script.remove();deviceScheme.removeEventListener("change",setDevice);};
  },[]);
  useEffect(()=>{
    const button=native?.BackButton;
    if(!button)return;
    if(view.tab==="overview"&&stack.length===1&&!full){button.hide();return;}
    button.onClick(back);button.show();
    return ()=>{button.offClick(back);button.hide();};
  },[native,view.tab,stack.length,full,back]);
  useEffect(()=>{
    if(!full)return;
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")setFull(false);};
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  },[full]);
  if(standalone==="operator")return <Editor/>;
  const linked=!!profile?.linked;
  const shellStyle={"--tg-safe-top":safe.top+"px","--tg-safe-bottom":safe.bottom+"px","--tg-safe-left":safe.left+"px","--tg-safe-right":safe.right+"px"} as React.CSSProperties;
  return <main className="tg-shell tg-app" data-theme={theme} style={shellStyle} data-full={full||undefined} data-native={!!native||undefined}>
    <header className="tg-app-header"><div className="tg-header-inner">
      {stack.length>1&&!native&&<button className="tg-icon" aria-label={words(lang,"Back","Назад")} onClick={back}><ChevronLeft size={20}/></button>}
      <button className="tg-brand-button" onClick={()=>go({tab:"overview"},true)}><img src="/veto-mark.svg" width="34" height="34" alt=""/><span>VETO <strong>INTELLIGENCE</strong></span></button>
      <div className="tg-header-actions">
        <button className="tg-icon tg-lang" aria-label={words(lang,"Language","Язык")} onClick={()=>{
          const next=lang==="en"?"ru":"en";setLang(next);if(profile)void api("locale",{locale:next}).catch(e=>setError(errorCopy(next,e)));
        }}>{lang==="en"?"RU":"EN"}</button>
        {!standalone&&<button className="tg-icon" aria-label={words(lang,"Notifications","Уведомления")} onClick={()=>go({tab:"notifications"})}><Bell size={18}/></button>}
        {native?.isVersionAtLeast?.("8.0")&&native.requestFullscreen&&<button className="tg-icon" aria-label={words(lang,"Expand app","Развернуть приложение")} onClick={()=>native.requestFullscreen?.()}><Expand size={16}/></button>}
      </div>
    </div></header>
    <div className="tg-content">
      {error&&<div className="tg-error" role="alert">{error} <a href={launch}>{words(lang,"Open bot","Открыть бота")}</a></div>}
      {standalone==="link"?<WebLink lang={lang}/>:<Suspense fallback={<Loading lang={lang}/>}>
        {view.tab==="overview"&&<Home lang={lang} native={native} profile={profile} go={go} quotes={quotes.value}/>}
        {view.tab==="markets"&&<Markets lang={lang} theme={theme} quotes={quotes.value?.quotes??[]} full={full} onFull={setFull}/>}
        {view.tab==="helix"&&(linked?<Helix lang={lang} go={go}/>:<>
          <ScreenTitle title="HELIX" description={words(lang,"Your private Paper strategy workspace.","Личное рабочее пространство HELIX Paper.")}/>
          <GuestCTA lang={lang} native={native} go={go}/></>)}
        {view.tab==="decisions"&&(linked?<Decisions lang={lang} hash={view.hash} go={go}/>:<>
          <ScreenTitle title={words(lang,"Decisions","Решения")}/><GuestCTA lang={lang} native={native} go={go}/></>)}
        {view.tab==="wallet"&&<>
          <ScreenTitle title={words(lang,"TON Wallet","Кошелёк TON")} description={words(lang,"Verify a TON address and view its balance and recent activity.","Подтвердите адрес TON и просматривайте баланс и историю операций.")}/>
          {!linked?<GuestCTA lang={lang} native={native} go={go}/>:profile?.ton?<WalletPanel lang={lang}/>:<section className="tg-panel tg-wallet-hero">
            <span className="tg-tile-icon"><Wallet size={25}/></span><h2>TON Connect</h2>
            <p>{words(lang,"Wallet linking is paused until the compatible-wallet check is complete.","Подключение кошелька откроется после проверки совместимого кошелька.")}</p>
          </section>}
        </>}
        {view.tab==="membership"&&<Membership lang={lang} native={native} linked={linked}/>}
        {view.tab==="assist"&&(linked?<Assist key={view.hash??"assist"} lang={lang} hash={view.hash} initial={view.question} go={go} messages={transcript} onReply={answer=>setTranscript(old=>[...old.slice(-29),answer])}/>:<>
          <ScreenTitle title="Ask VETO"/><GuestCTA lang={lang} native={native} go={go}/></>)}
        {view.tab==="notifications"&&(linked&&profile?<Notifications lang={lang} profile={profile} refresh={refresh} go={go}/>:<>
          <ScreenTitle title={words(lang,"Notifications","Уведомления")}/><GuestCTA lang={lang} native={native} go={go}/></>)}
        {view.tab==="connection"&&!profile&&!error&&<Loading lang={lang}/>}
        {view.tab==="connection"&&profile&&native&&!linked&&<Connection lang={lang} state={profile} native={native} refresh={refresh} onLinked={()=>go({tab:"account"},true)}/>}
        {view.tab==="account"&&<>
          <ScreenTitle title={words(lang,"Account","Профиль")} description={words(lang,"Your identity, access and preferences.","Ваш аккаунт, доступ и настройки.")}/>
          {linked?<section className="tg-panel tg-account">
            <div className="tg-account-name"><span className="tg-tile-icon"><UserRound size={24}/></span>
              <div><strong>{native?.initDataUnsafe?.user?.first_name||"VETO"}</strong><p>{words(lang,"VETO account connected","Аккаунт VETO подключён")}</p></div></div>
            <button className="tg-control" onClick={()=>{if(!window.confirm(words(lang,"Revoke Telegram access?","Отозвать доступ Telegram?")))return;
              void api("unlink").then(()=>{setProfile(null);setTranscript([]);native?.close();}).catch(e=>setError(errorCopy(lang,e)));}}>{words(lang,"Unlink Telegram","Отвязать Telegram")}</button>
          </section>:<GuestCTA lang={lang} native={native} go={go}/>}
          <section className="tg-panel">
            <Tile icon={CreditCard} title={words(lang,"Membership","Подписка")} detail={words(lang,"Plans and payment history","Тарифы и история платежей")} action={()=>go({tab:"membership"})}/>
            <Tile icon={Bell} title={words(lang,"Notifications","Уведомления")} detail={words(lang,"Alerts and quiet hours","Оповещения и тихие часы")} action={()=>go({tab:"notifications"})}/>
            {!native&&<a className="tg-control" href="/telegram?view=link">{words(lang,"Manage account connection","Управлять привязкой")}</a>}
            <button className="tg-control" onClick={()=>setTheme(old=>old==="dark"?"light":"dark")}>{theme==="dark"?words(lang,"Light theme","Светлая тема"):words(lang,"Dark theme","Тёмная тема")}</button>
          </section>
        </>}
      </Suspense>}
    </div>
    {!standalone&&!full&&<nav className="tg-dock" aria-label={words(lang,"App navigation","Навигация приложения")}>
      <div className="tg-dock-inner">{rootTabs.map(([tab,en,ru,Icon])=><button type="button" key={tab}
        aria-current={rootTab(view.tab)===tab?"page":undefined} onClick={()=>go({tab},true)}><Icon size={20} strokeWidth={1.9}/><span>{words(lang,en,ru)}</span></button>)}</div>
    </nav>}
  </main>;
}
