import { useState } from "react";
import { ArrowRight, CheckCircle2, LockKeyhole, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

/** Private Genesis idea intake. Server-side RLS always decides read/write access. */
type Kind = "missing" | "feature" | "future";
export type GenesisIdeaDraft = { kind: Kind; problem: string; suggestion: string; author: string; updatedAt: string };
type SubmittedIdea = { id: string; kind: Kind; problem: string; status: string; created_at: string; public_opt_in: boolean; published_at: string | null };
type SendState = "idle" | "sent" | "auth" | "limit" | "unavailable" | "failed";
type HistoryState = "idle" | "loading" | "loaded" | "auth" | "unavailable";
const TABLE = "veto_genesis_idea_submissions";

function friendlyStatus(status: string, ru: boolean): string {
  const labels: Record<string, [string, string]> = {
    received: ["Получено", "Received"], reviewing: ["Рассматриваем", "Reviewing"],
    investigating: ["Исследуем", "Investigating"], planned: ["Запланировано", "Planned"],
    shipped: ["Реализовано", "Shipped"], declined: ["Закрыто", "Closed"],
  };
  return (labels[status] ?? ["Неизвестно", "Unknown"])[ru ? 0 : 1]!;
}

export function GenesisIntake({ ru, draft }: { ru: boolean; draft: GenesisIdeaDraft | null }) {
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendState, setSendState] = useState<SendState>("idle");
  const [historyState, setHistoryState] = useState<HistoryState>("idle");
  const [history, setHistory] = useState<SubmittedIdea[]>([]);
  const [consentBusy, setConsentBusy] = useState<string | null>(null);
  const [consentMessage, setConsentMessage] = useState<string | null>(null);

  async function send() {
    if (!draft || !consent || sending) return;
    if (!supabase) { setSendState("unavailable"); return; }
    if (draft.problem.trim().length < 20 || draft.suggestion.trim().length < 20) return;
    setSending(true);
    setSendState("idle");
    try {
      const { data: userData, error: authError } = await supabase.auth.getUser();
      const user = userData.user;
      if (authError || !user) { setSendState("auth"); return; }
      const { data, error } = await supabase.from(TABLE).insert({
        user_id: user.id,
        kind: draft.kind,
        problem: draft.problem.trim(),
        suggestion: draft.suggestion.trim(),
        author_alias: draft.author.trim().slice(0, 60) || "Anonymous",
      }).select("id,kind,problem,status,created_at,public_opt_in,published_at").single();
      if (error) {
        setSendState(error.code === "23505" ? "limit" : ["PGRST205", "42P01", "42501", "PGRST301"].includes(error.code) ? "unavailable" : "failed");
        return;
      }
      if (!data || typeof data.id !== "string") { setSendState("failed"); return; }
      setHistory(prev => [data as SubmittedIdea, ...prev.filter(x => x.id !== data.id)].slice(0, 10));
      setHistoryState("loaded");
      setSendState("sent");
      setConsent(false);
    } catch { setSendState("failed"); }
    finally { setSending(false); }
  }

  async function refresh() {
    if (!supabase) { setHistoryState("unavailable"); return; }
    setHistoryState("loading");
    try {
      const { data: userData, error: authError } = await supabase.auth.getUser();
      if (authError || !userData.user) { setHistoryState("auth"); return; }
      const { data, error } = await supabase.from(TABLE)
        .select("id,kind,problem,status,created_at,public_opt_in,published_at")
        .eq("user_id", userData.user.id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error || !data) { setHistoryState("unavailable"); return; }
      setHistory(data as SubmittedIdea[]);
      setHistoryState("loaded");
    } catch { setHistoryState("unavailable"); }
  }

  async function togglePublicPermission(item: SubmittedIdea) {
    if(!supabase || consentBusy) return;
    setConsentBusy(item.id);setConsentMessage(null);
    try{
      const {data: userData,error:authError}=await supabase.auth.getUser();
      if(authError||!userData.user){setConsentMessage(ru?"Сначала войди в VETO.":"Sign in first.");return;}
      const next=!item.public_opt_in;
      const {data,error}=await supabase.rpc("veto_genesis_set_public_consent",{p_idea_id:item.id,p_allow:next});
      if(error||data!==next){setConsentMessage(ru?"Изменение не подтверждено. Разрешение не менялось.":"Consent change not confirmed.");return;}
      setHistory(prev=>prev.map(v=>v.id===item.id?{...v,public_opt_in:next,published_at:null}:v));
      setConsentMessage(next?(ru?"Ты разрешил рассмотрение для публикации. Идея останется приватной до одобрения оператора.":"You opted in; publication still requires operator approval."):(ru?"Разрешение отозвано. Публичная публикация снята.":"Consent withdrawn; the idea was unpublished."));
    }catch{setConsentMessage(ru?"Ошибка соединения. Изменение не подтверждено.":"Connection error; change was not confirmed.");}
    finally{setConsentBusy(null);}
  }

  return <section className="vg-intake" aria-label={ru ? "Отправка идеи команде" : "Submit idea to VETO"}>
    <div className="vg-intake-head"><span className="vg-label">SUBMIT TO VETO / PRIVATE REVIEW</span><span>{ru ? "БЕСПЛАТНО" : "FREE"}</span></div>
    <h4>{ru ? "Хочешь отправить идею команде?" : "Want to send your idea to VETO?"}</h4>
    <p>{ru ? "После входа в аккаунт VETO ты сможешь передать идею на закрытое рассмотрение и посмотреть её статус. Никакой автоматической публикации или обещания внедрения." : "Sign in to VETO to send a private suggestion and see its status. Nothing is automatically published and no feature is guaranteed."}</p>
    <label className="vg-intake-consent">
      <input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setSendState("idle"); }} />
      <span>{ru ? "Разрешаю сохранить моё предложение и псевдоним в VETO для внутреннего рассмотрения. Понимаю, что публикация и реализация не гарантируются." : "I authorize VETO to store my suggestion and alias for internal review. Publication and implementation are not promised."}</span>
    </label>
    <button type="button" className="vg-button vg-button-primary vg-intake-submit" disabled={!draft || !consent || sending} onClick={send}>
      <Send size={16} /> {sending ? (ru ? "Отправка..." : "Submitting...") : (ru ? "Отправить в VETO" : "Submit to VETO")} <ArrowRight size={16}/>
    </button>
    {!draft && <small className="vg-intake-note">{ru ? "Сначала нажми «Сформировать предложение» в редакторе." : "First click Create my proposal in the editor."}</small>}
    {sendState === "sent" && <p role="status" className="vg-intake-success"><CheckCircle2 size={17}/>{ru ? "Сервер подтвердил приём. Идея сохранена в закрытом реестре." : "Server confirmed receipt. Your idea is in the private queue."}</p>}
    {sendState === "auth" && <p role="status" className="vg-intake-message">{ru ? "Для отправки нужен аккаунт. Черновик останется на устройстве." : "You need an account. Your draft remains on this device."} <a href="/auth?next=%2Fgenesis">{ru ? "Войти / зарегистрироваться" : "Sign in / create account"}</a></p>}
    {sendState === "limit" && <p role="status" className="vg-intake-message">{ru ? "Можно отправить одно предложение в календарный день по UTC. Сегодняшний лимит уже использован." : "One submission per UTC calendar day; today's quota has been used."}</p>}
    {sendState === "unavailable" && <p role="status" className="vg-intake-message">{ru ? "Приём заявок ещё не включён или временно недоступен. Идея НЕ отправлена." : "Intake is not active or temporarily unavailable. Your idea was NOT sent."}</p>}
    {sendState === "failed" && <p role="status" className="vg-intake-message">{ru ? "Не удалось подтвердить сохранение на сервере. Не считай заявку отправленной." : "Server did not confirm submission. Your idea has NOT been received."}</p>}
    <div className="vg-intake-history">
      <div className="vg-intake-head"><span className="vg-label">{ru ? "МОИ ОТПРАВЛЕННЫЕ ИДЕИ" : "MY SUBMISSIONS"}</span><button type="button" onClick={refresh} disabled={historyState === "loading"}><RefreshCw size={14} />{ru ? "Проверить" : "Refresh"}</button></div>
      {historyState === "idle" && <p>{ru ? "Только твои записи — они не видны другим пользователям." : "Author-only records; other users cannot see them."}</p>}
      {historyState === "loading" && <p role="status">{ru ? "Загружаем..." : "Loading..."}</p>}
      {historyState === "auth" && <p>{ru ? "Нужен вход в VETO." : "Sign in to VETO first."} <a href="/auth?next=%2Fgenesis">{ru ? "Войти" : "Sign in"}</a></p>}
      {historyState === "unavailable" && <p role="status">{ru ? "Сейчас не удалось проверить историю. Это не означает, что заявок нет." : "History is unavailable. This does not imply there are no submissions."}</p>}
      {consentMessage&&<p role="status" className="vg-intake-message">{consentMessage}</p>}
      {historyState === "loaded" && (history.length ? <div className="vg-intake-list">{history.map(item => <article key={item.id}>
        <span>{friendlyStatus(item.status, ru)}</span><strong>{item.problem}</strong><small>{new Date(item.created_at).toLocaleDateString(ru ? "ru-RU" : "en-US")}</small>
        <div className="vg-author-public-consent"><span>{item.published_at?(ru?"Публично после проверки":"Public after review"):item.public_opt_in?(ru?"Разрешена публикация после проверки":"Public permission granted; awaiting review"):(ru?"Приватная заявка":"Private submission")}</span><button type="button" disabled={consentBusy!==null} onClick={()=>void togglePublicPermission(item)}>{consentBusy===item.id?(ru?"Обновляем...":"Updating..."):item.public_opt_in?(ru?"Отозвать разрешение":"Withdraw permission"):(ru?"Разрешить публикацию":"Allow public display")}</button></div>
      </article>)}</div> : <p>{ru ? "Отправленных идей пока нет." : "No submitted ideas yet."}</p>)}
    </div>
    <div className="vg-intake-trust"><ShieldCheck size={16}/><span>{ru ? "Оплата не требуется. Взнос Genesis не повышает приоритет предложения." : "No payment required. A Genesis contribution does not buy review priority."}</span><LockKeyhole size={14}/></div>
  </section>;
}
