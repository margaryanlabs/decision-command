import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { REGISTRATION_FORMS, type RegistrationFiling, type RegistrationForm } from "@/domain/veto-ipo-filings";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-ipo-filings.css";

type Coverage = { date: string; sourceUrl: string; state: "AVAILABLE" | "NO_INDEX" | "UNAVAILABLE"; count: number };
type Feed = { ok: boolean; filings: RegistrationFiling[]; coverage: Coverage[]; truncated: boolean }
  | { ok: false; code: string };

export const Route = createFileRoute("/_shell/ipo")({
  head: () => ({ meta: [{ title: "VETO Research — IPO Filing Radar" }] }),
  component: FilingRadar,
});

function FilingRadar() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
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
          </div>
          <span className="veto-ipo-filings__form">{item.form}</span>
          <time dateTime={item.filed}>{item.filed}</time>
        </li>)}
      </ul> : <p>{tr("No matching filings in the retrieved indexes.", "В загруженных реестрах нет документов по выбранным фильтрам.")}</p>}
      {hasCoverage && feed.truncated ? <small>{tr("The feed displays up to 200 recent filings.", "В ленте показано до 200 последних документов.")}</small> : null}
    </> : null}
  </main>;
}
