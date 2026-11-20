import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { ArrowLeft, ArrowRight, LockKeyhole, MessageCircle, Plus } from "lucide-react";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { supportTopics, type SupportLanguage } from "./veto-support-content";

const titleField = "id,category,subject,status,created_at,updated_at";
const messageFields = "id,request_id,author,body,created_at";
const pageSize = 30;
const categories = { ...supportTopics, feedback: { en: "Feedback", ru: "Обратная связь" } };
type Category = keyof typeof categories;
type Request = {
  id: string;
  category: Category;
  subject: string;
  status: "open" | "answered" | "closed";
  created_at: string;
  updated_at: string;
};
type Message = {
  id: string;
  request_id: string;
  author: "customer" | "support";
  body: string;
  created_at: string;
};

const copy = {
  en: {
    checking: "Checking your account…", signIn: "Sign in to send a request", signInBody: "Sign in to see your conversations and replies from VETO support.",
    signInAction: "Sign in", unavailable: "The request desk is unavailable", accessError: "The support queue is available to authorized VETO operators.",
    unavailableBody: "You can still email the VETO team. Try the request desk again later.", email: "Email support",
    requests: "My requests", queue: "Support queue", new: "New request", category: "Topic", subject: "Subject", message: "What happened?",
    private: "Keep passwords, verification codes and exchange keys private.", sent: "Your request was sent.", send: "Send request", sending: "Sending…", retry: "Try again",
    empty: "No requests yet", emptyBody: "Send a request to start a conversation with the VETO team.",
    emptyQueue: "No requests in the queue", loading: "Loading requests…", threadLoading: "Loading conversation…",
    loadError: "We couldn't load your requests.", threadError: "We couldn't load this conversation.", back: "All requests",
    reply: "Write a reply", sendReply: "Send reply", close: "Close request", confirmClose: "Confirm close", cancel: "Cancel",
    closeInfo: "The conversation will stay in your history. Open a new request to follow up after closing.",
    rate: "You've sent several messages recently. Wait a few minutes and try again.", closedError: "This request has been closed. Refresh the conversation.",
    writeError: "We couldn't confirm the action. You can try again.", more: "Load more", support: "VETO Support", customer: "Customer",
    statuses: { open: "Awaiting support", answered: "Answered", closed: "Closed" },
    answeredCount: "Requests with replies in this list",
  },
  ru: {
    checking: "Проверяем аккаунт…", signIn: "Войдите, чтобы отправить обращение", signInBody: "После входа здесь появятся ваши обращения и ответы команды VETO.",
    signInAction: "Войти", unavailable: "Кабинет обращений недоступен", accessError: "Очередь доступна авторизованным операторам VETO.",
    unavailableBody: "Вы можете написать команде VETO на email. Попробуйте открыть кабинет позже.", email: "Написать на email",
    requests: "Мои обращения", queue: "Очередь поддержки", new: "Новое обращение", category: "Тема", subject: "Заголовок", message: "Что произошло?",
    private: "Пароли, коды подтверждения и биржевые ключи должны оставаться у вас.", sent: "Обращение отправлено.", send: "Отправить обращение", sending: "Отправляем…", retry: "Повторить",
    empty: "Обращений пока нет", emptyBody: "Создайте обращение, чтобы начать переписку с командой VETO.",
    emptyQueue: "В очереди пока нет обращений", loading: "Загружаем обращения…", threadLoading: "Загружаем переписку…",
    loadError: "Не удалось загрузить обращения.", threadError: "Не удалось загрузить переписку.", back: "Все обращения",
    reply: "Написать ответ", sendReply: "Отправить ответ", close: "Закрыть обращение", confirmClose: "Подтвердить закрытие", cancel: "Отмена",
    closeInfo: "Переписка останется в истории. После закрытия можно создать новое обращение.",
    rate: "Вы недавно отправили несколько сообщений. Подождите несколько минут и повторите.", closedError: "Обращение закрыто. Обновите переписку.",
    writeError: "Не удалось подтвердить действие. Можно повторить попытку.", more: "Загрузить ещё", support: "Поддержка VETO", customer: "Клиент",
    statuses: { open: "Ждёт поддержки", answered: "Есть ответ", closed: "Закрыто" },
    answeredCount: "Обращения с ответами в этом списке",
  },
};

function dateLabel(value: string, language: SupportLanguage) {
  return new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export const supportEmail = "mailto:margaryanlabs@gmail.com";

export function VetoSupportRequests({ language, operator }: { language: SupportLanguage; operator: boolean }) {
  const t = copy[language];
  const [state, setState] = useState<Session | null | "checking" | "unavailable">("checking");

  useEffect(() => {
    const client = vetoChartsSupabase();
    if (!client) {
      setState("unavailable");
      return;
    }
    const { data } = client.auth.onAuthStateChange((_event, next) => setState(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const client = state && typeof state === "object" ? vetoChartsSupabase() : null;
  if (client && state && typeof state === "object") {
    return <RequestDesk key={state.user.id + String(operator)} client={client} actorId={state.user.id} operator={operator} language={language}/>;
  }
  if (state === "checking") return <p className="vc-help-empty" role="status">{t.checking}</p>;
  return <section className="vc-help-empty">
    <LockKeyhole size={21} aria-hidden="true"/>
    <h2>{state === "unavailable" ? t.unavailable : t.signIn}</h2>
    <p>{state === "unavailable" ? t.unavailableBody : t.signInBody}</p>
    <div className="vc-help-actions">
      {state !== "unavailable" && <a className="vc-help-action vc-help-primary" href="/login?returnTo=%2Fsupport%3Fview%3Drequests">{t.signInAction}<ArrowRight size={16}/></a>}
      <a className="vc-help-action" href={supportEmail}>{t.email}</a>
    </div>
  </section>;
}

function RequestDesk({ client, actorId, language, operator }: { client: SupabaseClient; actorId: string; language: SupportLanguage; operator: boolean }) {
  const t = copy[language];
  const [allowed, setAllowed] = useState(!operator);
  const [staff, setStaff] = useState(false);
  const [rows, setRows] = useState<Request[] | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [thread, setThread] = useState<Request | null>(null);
  const [selected, setSelected] = useState("");
  const [compose, setCompose] = useState(false);
  const [category, setCategory] = useState<Category>("account");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [listingError, setListingError] = useState(false);
  const [threadError, setThreadError] = useState(false);
  const [writeError, setWriteError] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [listLimit, setListLimit] = useState(pageSize);
  const [messageLimit, setMessageLimit] = useState(pageSize);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const pendingWrite = useRef(false);
  const requestId = useRef("");
  const messageId = useRef("");

  useEffect(() => {
    let active = true;
    void client.from("vc_support_operators").select("user_id").eq("user_id", actorId).maybeSingle()
      .then(({ data, error }) => { if (active) setStaff(!error && !!data); }, () => {});
    const refresh = () => { if (document.visibilityState === "visible") setNonce(n => n + 1); };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [actorId, client]);

  useEffect(() => {
    let active = true;
    async function load() {
      setListingError(false);
      if (operator) {
        const { data, error } = await client.from("vc_support_operators").select("user_id").eq("user_id", actorId).maybeSingle();
        if (!active) return;
        if (error || !data) {
          setListingError(true);
          return;
        }
        setAllowed(true);
      }
      const query = client.from("vc_support_requests").select(titleField);
      if (!operator) query.eq("owner_id", actorId);
      const { data, error } = await query.order("updated_at", { ascending: false }).order("id").limit(listLimit);
      if (!active) return;
      if (error) setListingError(true);
      else setRows(data as Request[]);
    }
    void load().catch(() => { if (active) setListingError(true); });
    return () => { active = false; };
  }, [actorId, client, listLimit, nonce, operator]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    setThreadError(false);
    void Promise.all([
      client.from("vc_support_requests").select(titleField).eq("id", selected).maybeSingle(),
      client.from("vc_support_messages").select(messageFields).eq("request_id", selected)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(messageLimit + 1),
    ]).then(([request, conversation]) => {
      if (!active) return;
      if (request.error || !request.data || conversation.error) setThreadError(true);
      else {
        setThread(request.data as Request);
        setHasOlderMessages(conversation.data.length > messageLimit);
        setMessages((conversation.data as Message[]).slice(0, messageLimit).reverse());
      }
    }).catch(() => { if (active) setThreadError(true); });
    return () => { active = false; };
  }, [client, messageLimit, nonce, selected]);

  function openThread(id: string) {
    setCompose(false);
    setReply("");
    messageId.current = "";
    setThread(null);
    setMessages(null);
    setMessageLimit(pageSize);
    setConfirmClose(false);
    setSelected(id);
    setWriteError("");
  }

  async function write(action: "open" | "reply" | "close") {
    if (pendingWrite.current) return;
    pendingWrite.current = true;
    setPending(true);
    setWriteError("");
    setNotice("");
    try {
      const id = action === "open" ? (requestId.current ||= crypto.randomUUID()) : selected;
      const result = action === "open"
        ? await client.rpc("vc_support_open", { request_id: id, category_key: category, subject_text: subject, message_text: message })
        : action === "reply"
          ? await client.rpc("vc_support_reply", { thread_id: id, message_id: (messageId.current ||= crypto.randomUUID()), message_text: reply })
          : await client.rpc("vc_support_close", { thread_id: id });
      if (result.error) {
        if (result.error.message === "SUPPORT_RATE_LIMIT") setWriteError(t.rate);
        else if (result.error.message === "REQUEST_CLOSED") {
          setWriteError(t.closedError);
          setNonce(n => n + 1);
        } else setWriteError(t.writeError);
        return;
      }
      if (action === "open") {
        requestId.current = "";
        setSubject("");
        setMessage("");
        openThread(id);
        setNotice(t.sent);
      } else if (action === "reply") {
        messageId.current = "";
        setReply("");
      } else {
        setConfirmClose(false);
      }
      setNonce(n => n + 1);
    } catch {
      setWriteError(t.writeError);
    } finally {
      pendingWrite.current = false;
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>, action: "open" | "reply") {
    event.preventDefault();
    if (action === "open" ? subject.trim().length >= 5 && message.trim().length >= 3 : reply.trim().length >= 3) void write(action);
  }

  if (listingError && !rows && !selected && !compose) return <section className="vc-help-empty" role="status">
    <h2>{allowed ? t.unavailable : t.accessError}</h2>
    <p>{allowed ? t.unavailableBody : ""}</p>
    <div className="vc-help-actions"><button className="vc-help-action" type="button" onClick={() => setNonce(n => n + 1)}>{t.retry}</button>
      <a className="vc-help-action" href={supportEmail}>{t.email}</a></div>
  </section>;

  return <section className="vc-help-desk" aria-label={operator ? t.queue : t.requests}>
    <header className="vc-help-desk-heading">
      <h2>{operator ? t.queue : t.requests}</h2>
      {(selected || compose) ? <button className="vc-help-action" type="button" disabled={pending} onClick={() => { openThread(""); setNotice(""); }}>
        <ArrowLeft size={16}/>{t.back}</button>
        : !operator && rows && <button className="vc-help-action vc-help-primary" type="button" onClick={() => { setWriteError(""); setCompose(true); }}><Plus size={16}/>{t.new}</button>}
    </header>
    {staff && !operator && <a className="vc-help-action" href={localizedPublicHref("/support?view=queue", language)}>{t.queue}</a>}
    {!operator && !selected && !compose && rows && rows.some(row => row.status === "answered") &&
      <p role="status">{t.answeredCount} · {rows.filter(row => row.status === "answered").length}</p>}
    {notice && <p role="status">{notice}</p>}
    {writeError && <p role="alert" className="vc-help-error">{writeError}</p>}
    {compose ? <form className="vc-help-form" onSubmit={event => submit(event, "open")}>
      <label>{t.category}<select value={category} onChange={event => setCategory(event.target.value as Category)}>
        {(Object.keys(categories) as Category[]).map(key => <option value={key} key={key}>{categories[key][language]}</option>)}
      </select></label>
      <label>{t.subject}<input value={subject} onChange={event => setSubject(event.target.value)} minLength={5} maxLength={120} required/></label>
      <label>{t.message}<textarea value={message} onChange={event => setMessage(event.target.value)} minLength={3} maxLength={4000} rows={5} required/></label>
      <p>{t.private}</p>
      <button className="vc-help-action vc-help-primary" disabled={pending || subject.trim().length < 5 || message.trim().length < 3}>
        {pending ? t.sending : t.send}<ArrowRight size={16}/></button>
    </form> : selected ? (
      threadError ? <div className="vc-help-empty" role="status"><p>{t.threadError}</p>
        <button className="vc-help-action" type="button" onClick={() => setNonce(n => n + 1)}>{t.retry}</button></div>
        : !thread || !messages ? <p role="status">{t.threadLoading}</p>
          : <div className="vc-help-conversation">
            <div><span className="vc-help-state">{t.statuses[thread.status]}</span><h3>{thread.subject}</h3>
              <p className="vc-help-ref">{thread.id}</p></div>
            {hasOlderMessages && <button className="vc-help-action" type="button" onClick={() => setMessageLimit(n => n + pageSize)}>{t.more}</button>}
            <ol>{messages.map(item => <li key={item.id} className={item.author === "support" ? "vc-help-human" : ""}>
              <header><strong>{item.author === "support" ? t.support : t.customer}</strong><time dateTime={item.created_at}>{dateLabel(item.created_at, language)}</time></header>
              <p>{item.body}</p>
            </li>)}</ol>
            {thread.status !== "closed" && <form className="vc-help-form" onSubmit={event => submit(event, "reply")}>
              <label>{t.reply}<textarea value={reply} onChange={event => setReply(event.target.value)} minLength={3} maxLength={4000} rows={3} required/></label>
              <p>{t.private}</p>
              <div className="vc-help-actions">
                <button className="vc-help-action vc-help-primary" disabled={pending || reply.trim().length < 3}>{pending ? t.sending : t.sendReply}</button>
                {!confirmClose && <button className="vc-help-action" type="button" disabled={pending} onClick={() => setConfirmClose(true)}>{t.close}</button>}
              </div>
              {confirmClose && <div className="vc-help-close"><p>{t.closeInfo}</p><div className="vc-help-actions">
                <button className="vc-help-action" type="button" disabled={pending} onClick={() => void write("close")}>{t.confirmClose}</button>
                <button className="vc-help-action" type="button" onClick={() => setConfirmClose(false)}>{t.cancel}</button>
              </div></div>}
            </form>}
          </div>
    ) : !rows ? <p role="status">{t.loading}</p>
      : rows.length ? <>
        {listingError && <p role="alert" className="vc-help-error">{t.loadError} <button type="button" onClick={() => setNonce(n => n + 1)}>{t.retry}</button></p>}
        <ul className="vc-help-request-list">{rows.map(row => <li key={row.id}><button type="button" onClick={() => openThread(row.id)}>
          <span><strong>{row.subject}</strong><span>{categories[row.category][language]} · {dateLabel(row.updated_at, language)}</span></span>
          <span className="vc-help-state">{t.statuses[row.status]}</span>
        </button></li>)}</ul>
        {rows.length === listLimit && <button className="vc-help-action" type="button" onClick={() => setListLimit(n => n + pageSize)}>{t.more}</button>}
      </> : <div className="vc-help-empty"><MessageCircle size={22} aria-hidden="true"/>
        <h3>{operator ? t.emptyQueue : t.empty}</h3>{!operator && <p>{t.emptyBody}</p>}</div>}
  </section>;
}
