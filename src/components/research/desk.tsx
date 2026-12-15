import { useState, useRef, useEffect, type ReactNode } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import {
  ArrowUp,
  ArrowUpRight,
  PanelLeft,
  Plus,
  BookOpen,
  ChartCandlestick,
  X,
  Calculator,
  Scale,
  Landmark,
  Layers,
  Activity,
} from "lucide-react";
import { Pulse } from "@/components/shared/veto-intelligence-pulse";
import {
  utc,
  studyAnswer,
  readStudy,
  type ResearchMode,
  type ResearchSnapshot,
  type Finding,
} from "@/domain/veto-research-context";
import { objectSummary } from "@/domain/veto-chart-evidence";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { useResearchSession } from "./session";
import { StudySave, StudyLibrary } from "./records";
import { CandleFacts } from "./evidence";
import "./desk.css";

function Values({ finding }: { finding: Finding }) {
  return (
    <>
      <p>{finding.text}</p>
      {finding.values && (
        <dl>
          {finding.values.map(([k, v], i) => (
            <div key={i}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
function Proof({
  study: s,
  ru,
  refs,
  close,
  back,
}: {
  study: ResearchSnapshot;
  ru: boolean;
  refs: string[];
  close: () => void;
  back: () => void;
}) {
  const c = readStudy(s);
  const t = (en: string, rus: string) => (ru ? rus : en);
  if (!c)
    return (
      <aside role="alert">
        {t("Invalid snapshot", "Срез недействителен")}
        <button onClick={close}>×</button>
      </aside>
    );
  const objects = c.objects.filter((o) => s.ids.includes(o.id));
  const witnesses = new Set(
    [...refs, ...objects.flatMap((o) => o.evidenceRefs)].map((k) => Number(k.split(":").at(-1))),
  );
  if (s.range) {
    witnesses.add(s.range.first);
    witnesses.add(s.range.last!);
  }
  if (s.point) witnesses.add(s.point);
  witnesses.add(s.cutoff - 1);
  return (
    <aside className="vi-proof" data-study-evidence>
      <header>
        <strong>{t("Evidence", "Доказательства")}</strong>
        <button onClick={close} aria-label={t("Close evidence", "Закрыть данные")}>
          <X size={17} />
        </button>
      </header>
      <h2>
        {s.market.base} / {s.market.quote} · {s.interval}
      </h2>
      <small>
        {s.market.kind === "perp" ? t("Perpetual", "Бессрочный контракт") : t("Spot", "Спот")} ·{" "}
        {s.source}
      </small>
      <p>
        {t("Closed through", "Закрытие")}
        <br />
        {utc(s.cutoff - 1)}
      </p>
      <small>
        {t("Received", "Получено")} · {utc(s.retrieved)}
      </small>
      {objects.map((o) => (
        <section key={o.id}>
          <h3>{objectSummary(o, ru)}</h3>
          <small>
            {o.band
              ? t(
                  "Confirmed pivot cluster · minimum to maximum",
                  "Группа подтверждённых экстремумов · от минимума до максимума",
                )
              : o.algorithm}
          </small>
          {o.anchors.map((a) => (
            <p key={a.time}>
              {utc(a.time)} · <b>{a.price}</b>
              <br />
              <small>
                {t("Confirmed", "Подтверждено")} · {utc(a.confirmedAt)}
              </small>
            </p>
          ))}
        </section>
      ))}
      <h3>{t("Source bars", "Исходные свечи")}</h3>
      {s.rows
        .filter((b) => witnesses.has(b.closeTime))
        .map((b) => (
          <CandleFacts key={b.closeTime} bar={b} ru={ru} />
        ))}
      <p>
        {t(
          "Only observations through the cutoff. Range returns exclude fees and funding. Historical levels may fail.",
          "Срез ограничен временем закрытия. Изменение цены не учитывает комиссии и финансирование. Исторические уровни могут быть нарушены.",
        )}
      </p>
      <a
        href="https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint"
        rel="noreferrer"
        target="_blank"
      >
        {t("Source documentation", "Документация источника")} ↗
      </a>
      <button type="button" data-return-study onClick={back}>
        <ChartCandlestick size={16} /> {t("Return to chart", "Вернуться к графику")}
      </button>
      <StudySave ru={ru} />
      <StudySave ru={ru} decision />
    </aside>
  );
}

export function ResearchDesk({ ru, connected }: { ru: boolean; connected: ReactNode }) {
  const [state, set] = useResearchSession();
  const { snapshot: s, notes, draft } = state;
  const router = useRouter();
  const library = useRouterState({
    select: (r) => new URLSearchParams(r.location.searchStr).get("library") === "1",
  });
  const [side, toggle] = useState(library);
  const [proof, inspect] = useState<string[] | null>(null);
  const [mode, choose] = useState<ResearchMode>("ask");
  const [copied, copy] = useState<number | null>(null);
  const t = (en: string, rus: string) => (ru ? rus : en);
  const editor = useRef<HTMLTextAreaElement>(null),
    log = useRef<HTMLDivElement>(null),
    desk = useRef<HTMLElement>(null);
  const [width, resize] = useState(355);
  const [drag, begin] = useState(false);
  useEffect(() => {
    if (library) {
      toggle(true);
      inspect(null);
    }
  }, [library]);
  useEffect(() => {
    inspect(null);
    copy(null);
    choose("ask");
  }, [state.owner]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [notes.length]);
  useEffect(() => {
    const node = desk.current;
    const viewport = window.visualViewport;
    if (!node || !viewport) return;
    const sync = () => {
      node.style.setProperty("--desk-height", Math.floor(viewport.height) + "px");
      node.toggleAttribute("data-keyboard", window.innerHeight - viewport.height > 110);
    };
    sync();
    viewport.addEventListener("resize", sync);
    return () => viewport.removeEventListener("resize", sync);
  }, []);
  useEffect(() => {
    const node = editor.current;
    if (node) {
      node.style.height = "auto";
      node.style.height = Math.min(134, node.scrollHeight) + "px";
    }
  }, [draft]);
  const prompts = s
    ? [
        t("Analyze the move", "Проанализируй движение"),
        t("Show support", "Покажи поддержку"),
        t("Show resistance", "Покажи сопротивление"),
        t("Show RSI", "Покажи RSI"),
        t("Explain this candle", "Объясни эту свечу"),
        t("Challenge this move", "Риски движения"),
      ]
    : [
        t("Understand the market", "Понять рынок"),
        t("Analyze a company", "Изучить компанию"),
        t("Compare financial assets", "Сравнить активы"),
        t("Challenge a hypothesis", "Проверить гипотезу"),
        t("Analyze a chart", "Разобрать график"),
        t("Research an economic event", "Исследовать событие"),
      ];
  const examples = [
    t("How do rates affect bonds?", "Как ставки влияют на облигации?"),
    t("Analyze a company report", "Разбери отчёт компании"),
    t("Compare spot and perpetual", "Сравни спот и бессрочный контракт"),
    t("Challenge my hypothesis", "Проверь мою гипотезу"),
    t("Analyze the chart", "Проанализируй график"),
    t("Research an economic event", "Исследуй экономическое событие"),
  ];
  const icons = [Activity, Landmark, Scale, Layers, ChartCandlestick, BookOpen];
  const edit = (draft: string) => set((old) => ({ ...old, draft }));
  function ask() {
    const question = draft.trim();
    if (!question || state.owner === undefined) return;
    const finding = studyAnswer(question, mode, s, ru);
    set({
      ...state,
      notes: [...notes.slice(-29), { question, finding, created: Date.now() }],
      draft: "",
    });
    copy(null);
    if (mode === "research" && s) inspect(finding.refs ?? []);
  }
  function back() {
    if (!s) return;
    const link = chartLinkForMarketContext(s.market.coin, s.interval);
    if (!link) return;
    set({ ...state, resume: true });
    router.history.push(link + (ru ? "&lang=ru" : ""));
  }
  function reset() {
    set({ ...state, snapshot: null, notes: [], draft: "", resume: false });
    toggle(false);
    inspect(null);
    choose("ask");
  }
  function showHistory() {
    if (library) router.history.replace(ru ? "/veto-ai?lang=ru" : "/veto-ai");
    toggle(!side);
  }
  const chip = s
    ? s.market.base + "/" + s.market.quote + " · " + s.interval + " · " + t("Frozen", "Срез")
    : "";
  return (
    <main
      ref={desk}
      className="vi-studio"
      data-reading={!!s && !!proof}
      data-history={side}
      style={{ "--proof-w": width + "px" } as React.CSSProperties}
    >
      <header>
        <button
          onClick={showHistory}
          aria-expanded={side}
          aria-label={t("History and library", "История и библиотека")}
        >
          <PanelLeft size={17} />
        </button>
        <strong>VETO AI</strong>
        <button
          onClick={reset}
          title={t("New chat", "Новый чат")}
          aria-label={t("New chat", "Новый чат")}
        >
          <Plus size={17} />
        </button>
        <div>{connected}</div>
        {s && (
          <button
            data-proof-toggle
            aria-pressed={!!proof}
            onClick={() => inspect(proof ? null : [])}
          >
            <BookOpen size={16} />
            <span>{t("Evidence", "Данные")}</span>
          </button>
        )}
      </header>
      <div className="vi-desk-body">
        {side && (
          <aside className="vi-history">
            <header>
              <strong>{t("This conversation", "Этот диалог")}</strong>
              <button
                type="button"
                onClick={showHistory}
                aria-label={t("Close history", "Закрыть историю")}
              >
                <X size={16} />
              </button>
            </header>
            {notes.slice(-8).map((n, i) => (
              <button
                key={i}
                onClick={() => {
                  edit(n.question);
                  showHistory();
                  editor.current?.focus();
                }}
              >
                {n.question}
              </button>
            ))}
            <StudyLibrary
              ru={ru}
              onOpen={() => {
                showHistory();
                inspect([]);
              }}
            />
            <a
              href={ru ? "/account?view=journal&lang=ru" : "/account?view=journal"}
              onClick={(e) => {
                e.preventDefault();
                router.history.push(ru ? "/account?view=journal&lang=ru" : "/account?view=journal");
              }}
            >
              {t("Account journal", "Журнал аккаунта")} ↗
            </a>
          </aside>
        )}
        <section className="vi-dialogue">
          <div ref={log} className="vi-scroll" role="log" aria-label={t("Conversation", "Диалог")}>
            {notes.length === 0 ? (
              <div className="vi-welcome">
                <Pulse state="idle" />
                <h1>{t("What would you like to understand?", "В чём вы хотите разобраться?")}</h1>
                <p>
                  {t("Observe. Understand. Investigate.", "Наблюдайте. Понимайте. Исследуйте.")}
                </p>
                <div className="vi-prompts">
                  {prompts.map((label, i) => {
                    const Icon = icons[i]!;
                    return (
                      <button
                        key={label}
                        disabled={state.owner === undefined}
                        onClick={() => {
                          if (!s && i === 4) {
                            router.history.push("/veto-charts" + (ru ? "?lang=ru" : ""));
                            return;
                          }
                          if (i === 3) choose("challenge");
                          if (i === 1 || i === 5) choose("research");
                          edit(s ? label : examples[i]!);
                          editor.current?.focus();
                        }}
                      >
                        <Icon size={17} />
                        {label}
                        <ArrowUpRight size={14} />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              notes.map(({ question, finding, created }, i) => (
                <article key={created + "-" + i}>
                  <div className="vi-question">{question}</div>
                  <small>
                    VETO ·{" "}
                    {
                      {
                        calculation: t("Calculation", "Расчёт"),
                        limitation: t("Limit", "Ограничение"),
                        observation: t("Observation", "Наблюдение"),
                        explanation: t("Explanation", "Объяснение"),
                      }[finding.kind]
                    }
                  </small>
                  <Values finding={finding} />
                  <div className="vi-note-actions">
                    {s && (finding.refs || finding.kind === "observation" || finding.values) && (
                      <button onClick={() => inspect(finding.refs ?? [])}>
                        {t("Evidence", "Доказательства")}
                      </button>
                    )}
                    {typeof navigator !== "undefined" && navigator.clipboard && (
                      <button
                        onClick={() =>
                          void navigator.clipboard
                            .writeText(
                              [
                                finding.text,
                                ...(finding.values ?? []).map((pair) => pair.join(" · ")),
                              ].join("\n"),
                            )
                            .then(
                              () => copy(i),
                              () => copy(-1),
                            )
                        }
                      >
                        {copied === i ? t("Copied", "Скопировано") : t("Copy", "Копировать")}
                      </button>
                    )}
                    <button
                      onClick={() => {
                        edit(question);
                        editor.current?.focus();
                      }}
                    >
                      {t("Edit question", "Изменить вопрос")}
                    </button>
                  </div>
                </article>
              ))
            )}
            {copied === -1 && (
              <p role="alert">{t("Clipboard blocked", "Нет доступа к буферу обмена")}</p>
            )}
          </div>
          <form
            className="vi-compose"
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
          >
            {s && (
              <div className="vi-context-actions">
                <button type="button" title={utc(s.cutoff - 1)} onClick={() => inspect([])}>
                  {chip}
                  {s.range ? " · A–B" : ""}
                  {s.point ? t(" · Bar", " · Свеча") : ""}
                </button>
                <button
                  type="button"
                  data-resume-chart
                  onClick={back}
                  aria-label={t("Return to chart", "Вернуться к графику")}
                >
                  <ChartCandlestick size={16} />
                </button>
                <button
                  type="button"
                  onClick={reset}
                  aria-label={t("Detach and start new chat", "Открепить и начать новый диалог")}
                >
                  <X size={16} />
                </button>
              </div>
            )}
            <textarea
              ref={editor}
              disabled={state.owner === undefined}
              rows={1}
              maxLength={1600}
              value={draft}
              aria-label={t("Financial question", "Финансовый вопрос")}
              onChange={(e) => edit(e.target.value)}
              placeholder={
                s
                  ? t("Ask about this snapshot…", "Спросите об этом срезе…")
                  : t("Ask about rates or 7% of 2500…", "Ставки, облигации, 7% от 2500…")
              }
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  !matchMedia("(pointer:coarse)").matches
                ) {
                  e.preventDefault();
                  ask();
                }
              }}
            />
            <div className="vi-mode-row">
              {(["ask", "research", "challenge"] as const).map((m, i) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => choose(m)}>
                  {(ru ? ["Вопрос", "Анализ", "Проверка"] : ["Ask", "Research", "Challenge"])[i]}
                </button>
              ))}
              <button
                disabled={!draft.trim() || state.owner === undefined}
                aria-label={t("Send", "Отправить")}
                type="submit"
              >
                <ArrowUp size={17} />
              </button>
            </div>
          </form>
          <small className="vi-notice">
            <Calculator size={13} />
            {t(
              "Local calculations · no model or live data",
              "Локальные расчёты · без модели и текущих котировок",
            )}
          </small>
        </section>
        {s && proof && (
          <>
            <div
              className="vi-divider"
              role="separator"
              aria-label={t("Evidence width", "Ширина панели")}
              aria-orientation="vertical"
              aria-valuenow={width}
              aria-valuemin={285}
              aria-valuemax={520}
              tabIndex={0}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                begin(true);
              }}
              onLostPointerCapture={() => begin(false)}
              onPointerMove={(e) => {
                if (drag) resize(Math.min(520, Math.max(285, window.innerWidth - e.clientX)));
              }}
              onKeyDown={(e) => {
                if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                  e.preventDefault();
                  resize(Math.min(520, Math.max(285, width + (e.key === "ArrowLeft" ? 20 : -20))));
                }
              }}
            />
            <Proof study={s} ru={ru} refs={proof} back={back} close={() => inspect(null)} />
          </>
        )}
      </div>
    </main>
  );
}
