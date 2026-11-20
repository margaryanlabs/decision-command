import { lazy, Suspense, useState } from "react";
import { ArrowDownRight, ArrowRight, BookOpen, CircleHelp, LifeBuoy, Mail, MessageCircle, Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { searchSupportArticles, supportArticles, supportTopics } from "./veto-support-content";
import "./veto-support-center.css";

const Requests = lazy(() => import("./veto-support-requests").then(module => ({ default: module.VetoSupportRequests })));
export type SupportView = "faq" | "requests" | "queue";
const supportEmail = "mailto:margaryanlabs@gmail.com";

const copy = {
  en: {
    title: "VETO Assist", description: "Find answers about Charts, your account, Paper, HELIX and payments.",
    search: "Search the help center", placeholder: "Search by question, feature or error",
    help: "Help center", faq: "FAQ", requests: "My requests", queue: "Support queue", guide: "Getting started",
    common: "Popular questions", articles: "Documentation", result: "Search results",
    none: "No matching articles", trySearch: "Try a shorter question or ask VETO support.",
    contact: "Contact VETO Support", contactText: "Send a request and follow the conversation in your account. Use email if you cannot sign in.",
    ask: "Contact a person", email: "Email support", privacy: "Privacy", terms: "Terms", risk: "Risk disclosure",
    loading: "Loading support…", all: "All topics",
  },
  ru: {
    title: "VETO Assist", description: "Справка по Charts, аккаунту, Paper, HELIX и оплате.",
    search: "Поиск по справке", placeholder: "Вопрос, функция или ошибка",
    help: "Справка", faq: "Частые вопросы", requests: "Мои обращения", queue: "Очередь поддержки", guide: "Первые шаги",
    common: "Популярные вопросы", articles: "Документация", result: "Результаты поиска",
    none: "Статьи не найдены", trySearch: "Попробуйте короткий запрос или обратитесь в поддержку VETO.",
    contact: "Поддержка VETO", contactText: "Создайте обращение и следите за ответами в кабинете. Если войти не получается, напишите на email.",
    ask: "Связаться с человеком", email: "Написать на email", privacy: "Конфиденциальность", terms: "Условия", risk: "Риски",
    loading: "Загружаем поддержку…", all: "Все темы",
  },
};

export function VetoSupportCenter({ view, articleId }: { view?: SupportView | undefined; articleId?: string | undefined }) {
  const { locale } = useI18n();
  const language = locale === "ru" ? "ru" : "en";
  const t = copy[language];
  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState<keyof typeof supportTopics | null>(null);
  const [open, setOpen] = useState(articleId ?? "");
  const isDesk = view === "requests" || view === "queue";
  const searching = search.trim().length > 0;
  const activeArticle = supportArticles.find(article => article.id === articleId);
  const filtered = searchSupportArticles(search, language)
    .filter(article => (!topic || article.topic === topic) && (searching || view !== "faq" || article.faq));
  if (!searching && activeArticle) filtered.sort((a, b) => Number(b === activeArticle) - Number(a === activeArticle));

  return <main className="vc-help" lang={language} data-veto-support>
    <div className="vc-help-wrap">
      <header className="vc-help-intro">
        <h1><LifeBuoy size={31} aria-hidden="true"/>{t.title}</h1>
        <p>{t.description}</p>
        {!isDesk && <label className="vc-help-search">
          <Search size={19} aria-hidden="true"/>
          <span className="sr-only">{t.search}</span>
          <input type="search" placeholder={t.placeholder} value={search} maxLength={140} onChange={event => {
            setSearch(event.target.value);
            setTopic(null);
          }}/>
        </label>}
      </header>
      <nav className="vc-help-nav" aria-label={t.help}>
        <a href="/support" aria-current={!view ? "page" : undefined}><BookOpen size={16}/>{t.help}</a>
        <a href="/support?view=faq" aria-current={view === "faq" ? "page" : undefined}><CircleHelp size={16}/>{t.faq}</a>
        <a href="/support?view=requests" aria-current={view === "requests" ? "page" : undefined}><MessageCircle size={16}/>{t.requests}</a>
        {view === "queue" && <span aria-current="page">{t.queue}</span>}
        <a href="/onboarding">{t.guide}<ArrowRight size={15}/></a>
      </nav>
      <div className="vc-help-layout">
        {isDesk ? <Suspense fallback={<p role="status">{t.loading}</p>}>
          <Requests language={language} operator={view === "queue"}/>
        </Suspense> : <section className="vc-help-library">
          {!searching && !view && !activeArticle && <div className="vc-help-topics" aria-label={t.all}>
            {(Object.keys(supportTopics) as (keyof typeof supportTopics)[]).map(key => <button type="button" key={key}
              aria-pressed={key === topic} onClick={() => setTopic(current => current === key ? null : key)}>
              <strong>{supportTopics[key][language]}</strong><ArrowDownRight size={16} aria-hidden="true"/>
            </button>)}
          </div>}
          <h2>{searching ? t.result : view === "faq" ? t.common : topic ? supportTopics[topic][language] : t.articles}</h2>
          {searching && <span className="sr-only" aria-live="polite">{filtered.length ? filtered.length + " · " + t.result : t.none}</span>}
          {filtered.length ? <div className="vc-help-articles">{filtered.map(article => {
            const expanded = open === article.id;
            return <article key={article.id} id={article.id}>
              <h3><button type="button" aria-expanded={expanded} aria-controls={"help-" + article.id}
                onClick={() => setOpen(expanded ? "" : article.id)}>{article.title[language]}<ArrowDownRight size={17} aria-hidden="true"/></button></h3>
              <div id={"help-" + article.id} hidden={!expanded}>
                <p>{article.answer[language]}</p>
                {article.action && <a href={article.action.href}>{article.action.label[language]}<ArrowRight size={15}/></a>}
              </div>
            </article>;
          })}</div> : <div className="vc-help-empty"><h3>{t.none}</h3><p>{t.trySearch}</p>
            <a className="vc-help-action" href="/support?view=requests">{t.ask}<ArrowRight size={16}/></a></div>}
        </section>}
        <aside className="vc-help-contact">
          <MessageCircle size={21} aria-hidden="true"/>
          <h2>{t.contact}</h2><p>{t.contactText}</p>
          {view !== "requests" && <a className="vc-help-action vc-help-primary" href="/support?view=requests">{t.ask}<ArrowRight size={16}/></a>}
          <a className="vc-help-action" href={supportEmail}><Mail size={16}/>{t.email}</a>
        </aside>
      </div>
      <footer className="vc-help-footer"><a href="/privacy">{t.privacy}</a><a href="/terms">{t.terms}</a><a href="/risk-disclosure">{t.risk}</a></footer>
    </div>
  </main>;
}
