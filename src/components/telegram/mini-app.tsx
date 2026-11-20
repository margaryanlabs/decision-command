import {useEffect,useState,type FormEvent} from "react";
import {Activity, Bell, ChartNoAxesCombined, ChevronLeft, CircleHelp, CreditCard, Expand, Fingerprint, Grid2X2, Layers3, Shield, Wallet} from "lucide-react";
import {api,errorCopy,getNative,launch,words,type Lang,type Native} from "./client";
import {WalletPanel} from "./wallet";
import {Editor} from "./editor";
import "./telegram.css";

const tabs=[
  ["overview","Overview","Главная",Grid2X2],["markets","Markets","Рынки",ChartNoAxesCombined],
  ["helix","HELIX Paper","HELIX Paper",Shield],["decisions","Decisions","Решения",Layers3],
  ["notifications","Alerts","Уведомления",Bell],["wallet","Wallet","Кошелёк",Wallet],
  ["membership","Membership","Тариф",CreditCard],["assist","Ask VETO","Ask VETO",CircleHelp],
  ["account","Account","Аккаунт",Fingerprint],
] as const;
type Tab=typeof tabs[number][0];
type Prefs={enabled:boolean;critical:boolean;important:boolean;informational:boolean;daily?:boolean;weekly?:boolean;timezone:string;
  quiet:{start:string;end:string}|null;instruments:string[];venues:string[];strategies:string[];events:string[]};
type Profile={linked:boolean;pending:boolean;approved:boolean;locale:Lang;botAvailable:boolean;preferences:Prefs;ton:boolean};
type Paper={available:boolean;runs:{id:string;instrument:string;status:string;updatedAt:string;balance:number|null;
  position:{side:string;entry:number|null}|null}[];decisions:{instrument:string;action:string;reason:string;when:string;hash:string}[];
  period:{days:number;complete:boolean;closed:number|null;realized:number|null;fees:number|null;riskEvents:number|null;waitReasons:[string,number][]}|null};
type Market={symbol:string;source:string;stale:boolean;points:[number,number][];loaded:number};
type Membership={tier:string;membership:{activeUntil:string}|null;products:{plan:string;amount:number}[];
  history:{id:string;plan:string;amount:number;cancelled_at:string|null;vc_telegram_stars_receipts:{ends_at:string;refunded_at:string|null}[]}[]};

function useData<T>(action:string,active:boolean,lang:Lang,days?:number){
  const [value,setValue]=useState<T|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false),[version,refresh]=useState(0);
  useEffect(()=>{
    if(!active)return;
    let live=true;
    setLoading(true);setError("");
    void api<T>(action,days?{days}:{}).then(v=>{if(live)setValue(v);}).catch(e=>{if(live)setError(errorCopy(lang,e));})
      .finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;};
  },[active,action,days,lang,version]);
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
        <small>{stamp(lang,run.updatedAt)}</small>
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
function MarketPanel({lang}:{lang:Lang}){
  const result=useData<{market:Market|null}>("market",true,lang),v=result.value?.market;
  const prices=v?.points.map(p=>p[1])??[], low=Math.min(...prices),high=Math.max(...prices);
  const path=prices.map((value,i)=>`${i===0?"M":"L"} ${20+i/(prices.length-1)*600} ${136-(value-low)/(high-low||1)*108}`).join(" ");
  const last=v?.points.at(-1);
  return <section className="tg-panel">
    <div className="tg-heading"><h2>TON / USD</h2><button className="tg-control" disabled={result.loading} onClick={result.refresh}>{words(lang,"Refresh","Обновить")}</button></div>
    {result.error&&<p role="alert">{result.error}</p>}
    {result.loading&&!last?<p role="status">{words(lang,"Loading market data…","Загрузка рыночных данных…")}</p>:
      last&&v?<><strong className="tg-value">{usd(lang,last[1])}</strong>
      <svg role="img" aria-label={words(lang,"TON price over 24 hours","Цена TON за 24 часа")} className="tg-chart" viewBox="0 0 640 160">
        {[28,64,100,136].map(y=><path key={y} className="tg-gridline" d={`M20 ${y}H620`}/>)}
        <path className="tg-market-line" d={path}/></svg>
      <div className="tg-row"><span>{usd(lang,low)} – {usd(lang,high)}</span><span>24h · {v.source}</span></div>
      <p>{v.stale?words(lang,"Last retrieved observation","Последнее полученное наблюдение"):words(lang,"Observed","Наблюдение")} · {stamp(lang,new Date(last[0]).toISOString())}</p>
    </>:<Empty lang={lang} unavailable/>}
  </section>;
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
function Assist({lang}:{lang:Lang}){
  const [question,setQuestion]=useState(""),[answer,setAnswer]=useState<{text:string;source:string;evidence:string[]}|null>(null),
    [error,setError]=useState(""),[busy,setBusy]=useState(false);
  function ask(e:FormEvent){e.preventDefault();setBusy(true);setError("");setAnswer(null);
    void api<{text:string;source:string;evidence:string[]}>("ask",{question}).then(setAnswer)
      .catch(e=>setError(errorCopy(lang,e))).finally(()=>setBusy(false));}
  return <section className="tg-panel"><h2>Ask VETO</h2>
    <form className="tg-form" onSubmit={ask}><label>{words(lang,"Question","Вопрос")}
      <textarea required maxLength={800} rows={3} value={question} onChange={e=>setQuestion(e.target.value)}
        placeholder={words(lang,"Why did HELIX Paper wait?","Почему HELIX Paper выбрал WAIT?")}/></label>
      <button className="tg-primary" disabled={busy}>{words(lang,"Ask","Спросить")}</button>
    </form>{error&&<p role="alert">{error}</p>}
    {answer&&<div className="tg-preview"><strong>{answer.source}</strong><p>{answer.text}</p>
      {answer.evidence.map(hash=><code className="tg-code" key={hash}>{hash}</code>)}</div>}
  </section>;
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
function Connection({lang,state,native,refresh}:{lang:Lang;state:Profile;native:Native;refresh:()=>Promise<void>}){
  const [code,setCode]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const confirm=()=>{
    setBusy(true);setError("");void api("link-confirm").then(refresh).catch(e=>setError(errorCopy(lang,e))).finally(()=>setBusy(false));
  };
  useEffect(()=>{
    const main=native.MainButton;
    if(!state.approved||!main)return;
    main.setText(words(lang,"Confirm connection","Подтвердить привязку"));main.onClick(confirm);main.show();
    return ()=>{main.offClick(confirm);main.hide();};
  },[state.approved,lang,native,refresh]);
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
export function TelegramApp(){
  const [lang,setLang]=useState<Lang>("en"),[native,setNative]=useState<Native|null>(null),[tab,setTab]=useState<Tab>("overview"),
    [mode,setMode]=useState("boot"),[theme,setTheme]=useState("dark"),[profile,setProfile]=useState<Profile|null>(null),
    [error,setError]=useState(""),[notice,setNotice]=useState(""),[safe,setSafe]=useState({top:0,right:0,bottom:0,left:0});
  const refresh=async()=>{const result=await api<Profile>("state");setProfile(result);setLang(result.locale);};
  useEffect(()=>{
    let live=true;
    const params=new URLSearchParams(window.location.search);
    const preferred=params.get("lang")==="ru"||navigator.language.startsWith("ru")?"ru":"en";
    setLang(preferred);
    const webMode=params.get("view");
    if(webMode==="operator"||webMode==="link"){setMode(webMode);return;}
    const load=()=>{
      const bridge=getNative();
      if(!bridge?.initData){setMode("web");return;}
      const sync=()=>{
        if(!live)return;
        const color=bridge.colorScheme==="light"?"light":"dark";
        setTheme(color);
        const first=bridge.safeAreaInset, second=bridge.contentSafeAreaInset;
        setSafe({top:(first?.top??0)+(second?.top??0),right:Math.max(first?.right??0,second?.right??0),
          bottom:Math.max(first?.bottom??0,second?.bottom??0),left:Math.max(first?.left??0,second?.left??0)});
        bridge.setHeaderColor?.(color==="dark"?"#0A0A0C":"#F5F5F6");
      };
      sync();bridge.onEvent?.("themeChanged",sync);bridge.onEvent?.("safeAreaChanged",sync);bridge.onEvent?.("contentSafeAreaChanged",sync);
      bridge.ready();bridge.expand();setNative(bridge);setMode("native");
      const start=bridge.initDataUnsafe?.start_param ?? webMode;
      if(tabs.some(x=>x[0]===start))setTab(start as Tab);
      void api("signin",{initData:bridge.initData,locale:bridge.initDataUnsafe?.user?.language_code??preferred})
        .then(()=>api<Profile>("state")).then(p=>{if(live){setProfile(p);setLang(p.locale);}})
        .catch(e=>{if(live)setError(errorCopy(preferred,e));});
      return ()=>{bridge.offEvent?.("themeChanged",sync);bridge.offEvent?.("safeAreaChanged",sync);bridge.offEvent?.("contentSafeAreaChanged",sync);};
    };
    let cleanup:(()=>void)|undefined;
    const script=document.createElement("script");
    if(getNative())cleanup=load();
    else {script.src="https://telegram.org/js/telegram-web-app.js";script.onload=()=>{cleanup=load();};
      script.onerror=()=>{if(live)setMode("web");};document.head.append(script);}
    return ()=>{live=false;cleanup?.();script.remove();};
  },[]);
  useEffect(()=>{
    const back=native?.BackButton;
    if(!back)return;
    const go=()=>{setTab("overview");setNotice("");};
    if(tab==="overview"){back.hide();return;}
    back.onClick(go);back.show();
    return ()=>{back.offClick(go);back.hide();};
  },[native,tab]);
  if(mode==="operator")return <Editor/>;
  const choose=(view:Tab)=>{setTab(view);setNotice("");};
  return <main className="tg-shell" data-theme={theme} style={{paddingTop:16+safe.top,paddingLeft:16+safe.left,paddingRight:16+safe.right,paddingBottom:16+safe.bottom}}>
    <header className="tg-brand">
      <img src="/veto-mark.svg" alt="" width="30" height="30"/><span>VETO Intelligence</span>
      <div className="tg-header-actions">
        <button className="tg-control" aria-label="Language" onClick={()=>{
          const next=lang==="en"?"ru":"en";setLang(next);if(profile)void api("locale",{locale:next}).catch(e=>setError(errorCopy(next,e)));
        }}>{lang==="en"?"RU":"EN"}</button>
        {native?.isVersionAtLeast("8.0")&&<button className="tg-control" aria-label={words(lang,"Full screen","На весь экран")} onClick={()=>native.requestFullscreen?.()}><Expand size={16}/></button>}
      </div>
    </header>
    {mode==="boot"&&<section className="tg-panel" role="status">{words(lang,"Loading VETO…","Загрузка VETO…")}</section>}
    {mode==="link"&&<WebLink lang={lang}/>}
    {mode==="web"&&<section className="tg-panel tg-hero"><Activity size={28}/><h1>{words(lang,"VETO in Telegram","VETO в Telegram")}</h1>
      <p>{words(lang,"See HELIX Paper, decisions and personal alerts.","Просматривайте HELIX Paper, решения и личные уведомления.")}</p>
      <a className="tg-primary" href={launch}>{words(lang,"Open in Telegram","Открыть в Telegram")}</a>
      <a className="tg-control" href="/telegram?view=link">{words(lang,"Manage account connection","Управлять привязкой")}</a></section>}
    {error&&<p role="alert" className="tg-error">{error}</p>}
    {notice&&<p role="status" className="tg-panel">{notice}</p>}
    {native&&!profile&&!error&&<p role="status">{words(lang,"Verifying Telegram…","Проверка Telegram…")}</p>}
    {native&&profile&&<>
      {!profile.linked&&tab==="overview"&&<Connection lang={lang} state={profile} native={native} refresh={refresh}/>}
      {tab!=="overview"&&<button className="tg-control tg-back" onClick={()=>choose("overview")}><ChevronLeft size={16}/>{words(lang,"Overview","Главная")}</button>}
      {tab==="overview"&&<section className="tg-panel">
        <h1>{words(lang,"Intelligence desk","Панель VETO")}</h1>
        <nav className="tg-nav" aria-label={words(lang,"VETO sections","Разделы VETO")}>
          {tabs.filter(([key])=>key!=="overview"&&(profile.linked||key==="markets")&&(key!=="wallet"||profile.ton))
            .map(([key,en,ru,Icon])=><button className="tg-nav-button" key={key} onClick={()=>choose(key)}><Icon size={19}/>{words(lang,en,ru)}</button>)}
        </nav>
      </section>}
      {tab==="markets"&&<MarketPanel lang={lang}/>}
      {tab!=="overview"&&tab!=="markets"&&!profile.linked&&<Connection lang={lang} state={profile} native={native} refresh={refresh}/>}
      {profile.linked&&<>
        {(tab==="helix"||tab==="decisions")&&<PaperPanel lang={lang} view={tab}/>}
        {tab==="notifications"&&<Preferences lang={lang} profile={profile} saved={()=>{setNotice(words(lang,"Preferences saved","Настройки сохранены"));void refresh().catch(e=>setError(errorCopy(lang,e)));}}
          saveLabel={words(lang,"Save preferences","Сохранить настройки")}/>}
        {tab==="wallet"&&(profile.ton?<WalletPanel lang={lang}/>:<Empty lang={lang} unavailable/>)}
        {tab==="membership"&&<MembershipPanel lang={lang} native={native}/>}
        {tab==="assist"&&<Assist lang={lang}/>}
        {tab==="account"&&<section className="tg-panel"><h2>{words(lang,"Account connection","Привязка аккаунта")}</h2>
          <p>{words(lang,"Telegram is connected to your VETO account.","Telegram привязан к вашему аккаунту VETO.")}</p>
          <div className="tg-actions"><button className="tg-control" onClick={()=>{
            if(!window.confirm(words(lang,"Revoke Telegram access?","Отозвать доступ Telegram?")))return;
            void api("unlink").then(()=>native.close()).catch(e=>setError(errorCopy(lang,e)));
          }}>{words(lang,"Unlink Telegram","Отвязать Telegram")}</button>
          <button className="tg-control" onClick={()=>native.close()}>{words(lang,"Close VETO","Закрыть VETO")}</button></div>
        </section>}
      </>}
    </>}
  </main>;
}
