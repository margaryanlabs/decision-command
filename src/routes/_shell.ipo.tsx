import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { REGISTRATION_FORMS, type RegistrationFiling, type RegistrationForm } from "@/domain/veto-ipo-filings";
import { filingIdentity, type FilingIdentity, type OfferingForm } from "@/domain/veto-ipo-lifecycle";
import type { OfferingResponse } from "@/lib/veto-ipo-lifecycle.server";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-ipo-filings.css";

type Coverage = { date: string; sourceUrl: string; state: "AVAILABLE" | "NO_INDEX" | "UNAVAILABLE"; count: number };
type Feed = { ok: boolean; filings: RegistrationFiling[]; coverage: Coverage[]; truncated: boolean }
  | { ok: false; code: string };

export const Route = createFileRoute("/_shell/ipo")({
  validateSearch: (search: Record<string, unknown>): Partial<FilingIdentity> =>
    filingIdentity(search["cik"], search["accession"]) ?? {},
  head: () => ({ meta: [{ title: "VETO Research — IPO Filing Radar" }] }),
  component: FilingRadar,
});

const milestoneLabels: Record<OfferingForm, [string, string]> = {
  "S-1": ["Registration filed", "Подана регистрация"],
  "F-1": ["Registration filed", "Подана регистрация"],
  "S-1/A": ["Amendment filed", "Подана поправка"],
  "F-1/A": ["Amendment filed", "Подана поправка"],
  EFFECT: ["Effectiveness notice filed", "Опубликовано уведомление о вступлении в силу"],
  "424B4": ["Final prospectus filed", "Опубликован окончательный проспект"],
  RW: ["Withdrawal request filed", "Подано заявление об отзыве"],
};

function OfferingReview({ identity }: { identity: FilingIdentity }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const { cik, accession } = identity;
  const [response, setResponse] = useState<OfferingResponse | null>(null);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setResponse(null);
    const params = new URLSearchParams({ cik, accession });
    void fetch("/api/charts-ipo-lifecycle?" + params, { signal: controller.signal })
      .then(reply => reply.json() as Promise<OfferingResponse>)
      .then(detail => { if (!controller.signal.aborted) setResponse(detail); })
      .catch(() => {
        if (!controller.signal.aborted) setResponse({ ok: false, code: "SEC_OFFERING_SOURCE_UNAVAILABLE" });
      });
    return () => controller.abort();
  }, [cik, accession, attempt]);

  const mightBeArchived = response?.ok === false && response.code === "SEC_REGISTRATION_NOT_IN_RECENT";
  const lacksFileNumber = response?.ok === false && response.code === "SEC_REGISTRATION_NUMBER_UNAVAILABLE";
  return <section id="ipo-offering-timeline" className="veto-ipo-filings__timeline" aria-labelledby="ipo-offering-heading">
    <div className="veto-ipo-filings__timeline-head">
      <h2 id="ipo-offering-heading">{tr("Offering timeline", "История размещения")}</h2>
      <Link to="/ipo" search={{}}>{tr("Close timeline", "Закрыть историю")}</Link>
    </div>
    <div aria-live="polite">
      {response === null ? <p>{tr("Loading SEC submission history…", "Загружаем историю документов SEC…")}</p>
      : !response.ok ? <>
        <p>{mightBeArchived
          ? tr("SEC’s recent submissions did not contain this registration.", "В недавних документах SEC эта регистрация отсутствует.")
          : lacksFileNumber ? tr("SEC did not supply a usable registration file number.", "SEC не указала номер регистрационного дела.")
          : tr("SEC submission history is temporarily unavailable.", "История документов SEC временно недоступна.")}</p>
        {!mightBeArchived && !lacksFileNumber
          ? <button type="button" onClick={() => retry(value => value + 1)}>{tr("Retry", "Повторить")}</button> : null}
      </> : <>
        <h3>{response.timeline.issuer}</h3>
        <p>{tr("SEC registration", "Регистрационное дело SEC")} {response.timeline.registrationNumber} · CIK {cik}</p>
        <ol className="veto-ipo-filings__list">
          {response.timeline.events.map(event => <li key={event.accession}>
            <div>
              <a href={event.url} target="_blank" rel="noreferrer">{milestoneLabels[event.form][ru ? 1 : 0]}</a>
              <small>{event.accession}</small>
            </div>
            <span className="veto-ipo-filings__form">{event.form}</span>
            <time dateTime={event.date}>{event.date}</time>
          </li>)}
        </ol>
        <p><small>{tr("Dates refer to SEC filings. Exchange listing and first trading are tracked independently of these filings.",
          "Даты относятся к документам SEC. Листинг и начало биржевых торгов подтверждаются отдельно.")}</small></p>
        {response.timeline.archiveFiles > 0
          ? <p><small>{tr("Earlier archived filings may exist outside this timeline.", "Более ранние документы могут храниться за пределами этой истории.")}</small></p>
          : null}
        <a href={response.sourceUrl} target="_blank" rel="noreferrer">{tr("SEC submissions source", "Источник SEC")}</a>
      </>}
    </div>
  </section>;
}

function FilingRadar() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const selection = Route.useSearch();
  const identity = filingIdentity(selection.cik, selection.accession);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<RegistrationForm | "all">("all");
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/charts-ipo-filings", { signal: controller.signal })
      .then(response => response.json() as Promise<Feed>)
      .then(data => {
        if (!controller.signal.aborted) setFeed(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFeed({ ok: false, code: "SEC_SOURCE_UNAVAILABLE" });
      });
    return () => controller.abort();
  }, []);
  const hasCoverage = feed && "coverage" in feed;
  const available = hasCoverage ? feed.coverage.filter(day => day.state === "AVAILABLE").length : 0;
  const search = query.trim().toLowerCase();
  const filings = hasCoverage ? feed.filings.filter(item => (form === "all" || item.form === form)
    && (!search || item.company.toLowerCase().includes(search) || item.cik === search)) : [];

  return <main className="veto-ipo-filings">
    <header>
      <Link to="/market-research">{tr("Research", "Исследования")}</Link>
      <h1>{tr("IPO Filing Radar", "Радар регистраций IPO")}</h1>
      <p>{tr("Recent SEC S-1 and F-1 registrations and amendments. These forms cover IPOs and other offerings.", "Последние регистрации и поправки SEC по формам S-1 и F-1. Эти формы охватывают IPO и другие размещения.")}</p>
    </header>
    {identity ? <OfferingReview key={identity.cik + identity.accession} identity={identity} /> : null}
    {!feed ? <p role="status">{tr("Loading SEC daily filings…", "Загружаем ежедневные реестры SEC…")}</p> : null}
    {feed && !feed.ok ? <p role="status">{tr("SEC filings are currently unavailable.", "Данные SEC сейчас недоступны.")}</p> : null}
    {hasCoverage ? <details className="veto-ipo-filings__coverage">
      <summary>{tr("Daily index coverage", "Покрытие ежедневных реестров")} · {available}/{feed.coverage.length}</summary>
      <ul>{feed.coverage.map(day => <li key={day.date}>
        <a href={day.sourceUrl} target="_blank" rel="noreferrer">{day.date}</a>
        {" · "}{day.state === "AVAILABLE" ? day.count + " " + tr("filings", "документов")
          : day.state === "NO_INDEX" ? tr("Index not posted", "Реестр не опубликован") : tr("Index unavailable", "Реестр недоступен")}
      </li>)}</ul>
    </details> : null}
    {feed?.ok ? <>
      <div className="veto-ipo-filings__filters">
        <label>{tr("Company name or CIK", "Компания или CIK")}
          <input type="search" value={query} maxLength={120} onChange={event => setQuery(event.target.value)}/>
        </label>
        <label>{tr("SEC form", "Форма SEC")}
          <select value={form} onChange={event => setForm(event.target.value as typeof form)}>
            <option value="all">{tr("All forms", "Все формы")}</option>
            {REGISTRATION_FORMS.map(type => <option key={type}>{type}</option>)}
          </select>
        </label>
      </div>
      <p role="status">{filings.length} {tr("filings", "документов")}</p>
      {filings.length ? <ul className="veto-ipo-filings__list">
        {filings.map(item => <li key={item.cik + item.accession}>
          <div>
            <a href={item.filingUrl} target="_blank" rel="noreferrer">{item.company}</a>
            <small>CIK {item.cik} · {item.form.endsWith("/A") ? tr("Amendment", "Поправка") : tr("Registration", "Регистрация")}</small>
            <Link to="/ipo" search={{ cik: item.cik, accession: item.accession }} hash="ipo-offering-timeline">
              {tr("Review timeline", "История размещения")}
            </Link>
          </div>
          <span className="veto-ipo-filings__form">{item.form}</span>
          <time dateTime={item.filed}>{item.filed}</time>
        </li>)}
      </ul> : <p>{tr("No matching filings in the retrieved indexes.", "В загруженных реестрах нет документов по выбранным фильтрам.")}</p>}
      {hasCoverage && feed.truncated ? <small>{tr("The feed displays up to 200 recent filings.", "В ленте показано до 200 последних документов.")}</small> : null}
    </> : null}
  </main>;
}
