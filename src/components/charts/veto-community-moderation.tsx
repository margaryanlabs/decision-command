import {useCallback,useEffect,useMemo,useState} from "react";
import {Link} from "@tanstack/react-router";
import {ArrowLeft,BookOpen,Check,Flag,LockKeyhole,RefreshCw,ShieldAlert,ShieldCheck,Undo2,X} from "lucide-react";
import type {User} from "@supabase/supabase-js";
import {useI18n} from "@/lib/i18n";
import {chartsCommunityClient} from "@/lib/veto-charts-community-data";
import {
  listModeratorQueue,moderateCommunityContent,
  type CommunityReport,type CommunityReportStatus,
} from "@/lib/veto-charts-community-moderation";
import "./veto-charts-community.css";
import "./veto-community-moderation.css";
import "./veto-community-obsidian.css";

const copy={
  ru:{
    title:"Центр модерации",subtitle:"Контроль безопасности сообщества, прозрачные решения и журнал действий.",
    kicker:"VETO / TRUST & SAFETY",back:"В сообщество",login:"Войти в Charts",
    noAccess:"Доступ только для назначенных модераторов VETO Community.",
    unavailable:"Нет соединения с системой модерации.",loading:"Проверка прав модератора…",
    loadingQueue:"Загрузка жалоб…",empty:"Жалоб с таким статусом пока нет.",
    queue:"Жалобы участников",status:"Статус",statuses:{open:"Открытые",reviewed:"Рассмотренные",dismissed:"Отклонённые",all:"Все"},
    idea:"Торговая идея",comment:"Комментарий",reason:"Причина жалобы",excerpt:"Содержание",
    reportedAt:"Получено",caseId:"Жалоба",actions:"Действия",hide:"Скрыть контент",restore:"Вернуть",review:"Пометить рассмотренной",dismiss:"Отклонить жалобу",
    note:"Решения о скрытии записываются в журнал; исходный текст идеи остаётся сохранённым.",
    actionReason:"Обоснование решения (от 8 символов)",reasonPlaceholder:"Укажите конкретную причину решения и контекст…",
    confirm:"Применить",cancel:"Отмена",busy:"Выполняется…",done:"Действие сохранено и отражено в журнале.",
    failed:"Не удалось применить действие.",refresh:"Обновить",noCase:"Выберите жалобу из очереди.",
    loginRequired:"Чтобы войти в модерацию, авторизуйтесь в своём аккаунте Charts.",
    notAFinancialSignal:"Модерация не является подтверждением правильности торгового прогноза.",
  },
  en:{
    title:"Moderation Center",subtitle:"Community safety, accountable decisions and an auditable action history.",
    kicker:"VETO / TRUST & SAFETY",back:"Back to Community",login:"Sign in to Charts",
    noAccess:"Restricted to assigned VETO Community moderators.",
    unavailable:"Moderation service is unavailable.",loading:"Verifying moderator access…",
    loadingQueue:"Loading reports…",empty:"No reports match this status.",
    queue:"Member reports",status:"Status",statuses:{open:"Open",reviewed:"Reviewed",dismissed:"Dismissed",all:"All"},
    idea:"Trading idea",comment:"Comment",reason:"Reason for report",excerpt:"Reported content",
    reportedAt:"Received",caseId:"Case",actions:"Actions",hide:"Hide content",restore:"Restore",review:"Mark reviewed",dismiss:"Dismiss report",
    note:"Content decisions are recorded in an audit log; the original idea remains preserved.",
    actionReason:"Decision rationale (8+ characters)",reasonPlaceholder:"State a specific reason and the relevant context…",
    confirm:"Apply action",cancel:"Cancel",busy:"Applying…",done:"Action saved to the audit trail.",
    failed:"Unable to apply action.",refresh:"Refresh",noCase:"Select a report from the queue.",
    loginRequired:"Sign in to your Charts account to access moderation.",
    notAFinancialSignal:"Moderation is not a verification of any trading prediction.",
  },
} as const;
type Operation="hide"|"restore"|"review"|"dismiss";
export function VetoCommunityModeration(){
  const {locale,setLocale}=useI18n();
  const lang=locale==="ru"?"ru":"en",t=copy[lang];
  const client=useMemo(()=>chartsCommunityClient(),[]);
  const [user,setUser]=useState<User|null>(null);
  const [authReady,setAuthReady]=useState(false);
  const [reports,setReports]=useState<CommunityReport[]>([]);
  const [filter,setFilter]=useState<CommunityReportStatus>("open");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [forbidden,setForbidden]=useState(false);
  const [selected,setSelected]=useState<CommunityReport|null>(null);
  const [operation,setOperation]=useState<Operation|null>(null);
  const [rationale,setRationale]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");

  useEffect(()=>{
    if(!client){setAuthReady(true);return;}
    let live=true;
    void client.auth.getUser().then(({data,error})=>{
      if(live){setUser(error?null:data.user);setAuthReady(true);}
    }).catch(()=>{if(live)setAuthReady(true);});
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
      if(live){setUser(session?.user??null);setAuthReady(true);}
    });
    return()=>{live=false;subscription.unsubscribe();};
  },[client]);

  const refresh=useCallback(async()=>{
    if(!client||!user){setReports([]);setLoading(false);return;}
    setLoading(true);setError("");
    try{
      const next=await listModeratorQueue(client,filter);
      setForbidden(false);setReports(next);
      setSelected(previous=>next.find(item=>item.report_id===previous?.report_id)||null);
    }catch(e){
      const message=e instanceof Error?e.message:String(e);
      if(message==="MODERATION_FORBIDDEN"){setForbidden(true);setReports([]);}
      else setError(message);
    }finally{setLoading(false);}
  },[client,user?.id,filter]);

  useEffect(()=>{if(authReady)void refresh();},[authReady,refresh]);

  const submit=async()=>{
    if(!client||!selected||!operation||rationale.trim().length<8)return;
    setBusy(true);setError("");setNotice("");
    try{
      if(operation==="hide"||operation==="restore"){
        await moderateCommunityContent(client,operation,
          selected.target_type==="idea_report"?"idea":"comment",
          selected.target_id,rationale);
        // The report's status can be reviewed independently if this call fails.
        if(selected.status==="open"&&operation==="hide"){
          await moderateCommunityContent(client,"review",selected.target_type,
            selected.report_id,rationale);
        }
      }else{
        await moderateCommunityContent(client,operation,selected.target_type,
          selected.report_id,rationale);
      }
      setOperation(null);setRationale("");setNotice(t.done);
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:t.failed);}
    finally{setBusy(false);}
  };
  const onOpen=(item:CommunityReport)=>{setSelected(item);setOperation(null);setRationale("");};
  const isAvailable=!!client&&authReady&&!!user&&!forbidden;
  return <main className="vcom-root vcom-moderation">
    <div className="vcom-mod-shell">
      <header className="vcom-mod-header">
        <Link to="/community" className="vcom-mod-brand"><img src="/veto-mark.svg" alt="" width="30" height="30"/><strong>VETO</strong><span>TRUST & SAFETY</span></Link>
        <div className="vcom-mod-nav"><button type="button" aria-pressed={lang==="ru"} onClick={()=>setLocale("ru")}>RU</button><button type="button" aria-pressed={lang==="en"} onClick={()=>setLocale("en")}>EN</button><Link to="/community"><ArrowLeft size={15}/>{t.back}</Link></div>
      </header>
      <div className="vcom-mod-intro">
        <div className="vcom-eyebrow"><ShieldCheck size={13}/>{t.kicker}</div>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
      </div>
      {!authReady?<div role="status" className="vcom-mod-gate"><RefreshCw size={24}/>{t.loading}</div>
        : !client?<div role="alert" className="vcom-mod-gate"><ShieldAlert size={24}/>{t.unavailable}</div>
        : !user?<div className="vcom-mod-gate"><LockKeyhole size={26}/>{t.loginRequired}<Link to="/login" className="vcom-primary">{t.login}</Link></div>
        : forbidden?<div role="status" className="vcom-mod-gate"><LockKeyhole size={26}/>{t.noAccess}</div>
        : <>
          {notice&&<div role="status" className="vcom-mod-notice">{notice}<button type="button" onClick={()=>setNotice("")} aria-label={t.cancel}><X size={14}/></button></div>}
          {error&&<div role="alert" className="vcom-mod-error"><ShieldAlert size={16}/>{error}</div>}
          <div className="vcom-mod-columns">
            <section className="vcom-mod-list" aria-label={t.queue}>
              <div className="vcom-mod-list-head"><h2>{t.queue}</h2><button type="button" onClick={()=>void refresh()} aria-label={t.refresh}><RefreshCw size={16}/></button></div>
              <label className="vcom-mod-filter">{t.status}<select value={filter} onChange={e=>setFilter(e.target.value as CommunityReportStatus)}>
                {(["open","reviewed","dismissed","all"] as CommunityReportStatus[]).map(value=><option value={value} key={value}>{t.statuses[value]}</option>)}
              </select></label>
              {loading?<div role="status" className="vcom-mod-empty">{t.loadingQueue}</div>:reports.length===0?<div className="vcom-mod-empty">{t.empty}</div>
                :reports.map(item=><button type="button" key={item.report_id} aria-pressed={selected?.report_id===item.report_id} onClick={()=>onOpen(item)} className="vcom-mod-report">
                  <div><span>{item.target_type==="idea_report"?<BookOpen size={14}/>:<Flag size={14}/>} {item.target_type==="idea_report"?t.idea:t.comment}</span><small>{new Date(item.created_at).toLocaleString(lang==="ru"?"ru-RU":"en-US")}</small></div>
                  <strong>{item.reported_text||item.reason}</strong><p>{item.reason}</p>
                </button>)}
            </section>
            <section className="vcom-mod-case" aria-label={t.actions}>
              {!selected?<div className="vcom-mod-empty"><ShieldCheck size={25}/>{t.noCase}</div>
                : <>
                <div className="vcom-mod-case-kicker"><span>{t.caseId} · {selected.report_id.slice(0,8).toUpperCase()}</span><span>{t.statuses[selected.status]}</span></div>
                <h2>{selected.target_type==="idea_report"?t.idea:t.comment}</h2>
                <div className="vcom-mod-panel"><small>{t.excerpt}</small><p>{selected.reported_text||"—"}</p></div>
                <div className="vcom-mod-panel"><small>{t.reason}</small><p>{selected.reason}</p></div>
                <div className="vcom-mod-actions">
                  <h3>{t.actions}</h3><div className="vcom-mod-buttons">
                    <button onClick={()=>setOperation("hide")} type="button"><ShieldAlert size={16}/>{t.hide}</button>
                    <button onClick={()=>setOperation("restore")} type="button"><Undo2 size={16}/>{t.restore}</button>
                    {selected.status==="open"&&<>
                      <button onClick={()=>setOperation("review")} type="button"><Check size={16}/>{t.review}</button>
                      <button onClick={()=>setOperation("dismiss")} type="button"><X size={16}/>{t.dismiss}</button>
                    </>}
                  </div>
                </div>
                {operation&&<div className="vcom-mod-confirm">
                  <label>{t.actionReason}<textarea autoFocus value={rationale} maxLength={1000} rows={3}
                    onChange={e=>setRationale(e.target.value)} placeholder={t.reasonPlaceholder}/></label>
                  <div><button type="button" className="vcom-secondary" onClick={()=>{setOperation(null);setRationale("");}}>{t.cancel}</button>
                    <button type="button" className="vcom-primary" disabled={busy||rationale.trim().length<8} onClick={()=>void submit()}>{busy?t.busy:t.confirm}</button></div>
                </div>}
                <p className="vcom-mod-note"><ShieldCheck size={15}/>{t.note}</p>
              </>}
            </section>
          </div>
        </>}
      <footer>{t.notAFinancialSignal}</footer>
    </div>
  </main>;
}
