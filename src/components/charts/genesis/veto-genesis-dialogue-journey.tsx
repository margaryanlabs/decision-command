import {useState} from "react";
import {ArrowUpRight} from "lucide-react";
import type {GenesisClose} from "@/domain/veto-genesis-playback";
type Props={ru:boolean;onNavigate:(target:string)=>void};
type ReplayCase=NonNullable<typeof import("@/domain/veto-landing-btc-archive").LANDING_BTC_WAIT_CASE>;

export function VetoGenesisAI({ ru, onNavigate, step, selectStep }: Props & { step: GenesisClose; selectStep: (step: GenesisClose) => void }) {
  const [episode, setEpisode] = useState<ReplayCase | null>(null);
  const [load, setLoad] = useState<"idle" | "loading" | "ready" | "unavailable">("idle");
  const bar = episode?.closes[step];
  const distance = episode && bar ? bar.close - episode.support.price : null;
  const replayStages = ru ? ["Гипотеза", "Проверка", "Вывод"] : ["Thesis", "Challenge", "Conclusion"];
  const number = (value: number) => new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 2 }).format(value);
  const time = bar ? new Date(bar.closeTime + 1).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "";
  const aiHref = "/veto-ai?symbol=BTC" + (ru ? "&lang=ru" : "");
  async function beginReplay() {
    setLoad("loading");
    onNavigate("genesis_ai_replay_start");
    try {
      const { LANDING_BTC_WAIT_CASE } = await import("@/domain/veto-landing-btc-archive");
      if (!LANDING_BTC_WAIT_CASE) { setLoad("unavailable"); return; }
      setEpisode(LANDING_BTC_WAIT_CASE);
      // Preserve the shared chart cutoff when opening the dialogue.
      setLoad("ready");
    } catch {
      setLoad("unavailable");
    }
  }
  const questions = ru
    ? ["Что нужно для подтверждения?", "Достаточно ли одного закрытия?", "Что изменилось после следующей свечи?"]
    : ["What would confirm the thesis?", "Is one close enough?", "What changed after the next candle?"];
  const answers = ru
    ? ["Два последовательных закрытия ниже уровня. До появления новых данных вывод остаётся открытым.", "Одно закрытие ниже уровня — только часть условия. Ждём следующую завершённую свечу.", "Цена закрылась выше уровня. Условие двух последовательных закрытий не выполнено: пробой не подтверждён."]
    : ["Two consecutive closes below the level. Until new evidence arrives, the conclusion stays open.", "One close below support only meets part of the condition. Wait for the next completed candle.", "Price closed back above support. The two-close condition was not met: the break is unconfirmed."];
  return <section data-genesis-chapter="03" id="veto-ai-showcase" className="genesis-band genesis-ai" aria-labelledby="genesis-ai-title">
    <div className="genesis-shell genesis-ai-grid">
      <div>
        <p className="genesis-kicker">VETO AI / {ru ? "ПРОВЕРЯЕМЫЙ ДИАЛОГ" : "EVIDENCE-LED DIALOGUE"}</p>
        <h2 id="genesis-ai-title">{ru ? "Начните с вопроса." : "Start with a question."}</h2>
        <p>{ru ? "Не просто ответ. Проследите, как новые данные меняют вывод, и проверьте его основания."
          : "More than an answer. Follow how new evidence changes a conclusion, and inspect the reasoning behind it."}</p>
        <a className="genesis-button" href={aiHref} onClick={() => onNavigate("genesis_ai")}>
          {ru ? "Открыть VETO AI" : "Open VETO AI"}<ArrowUpRight size={17} aria-hidden="true"/>
        </a>
      </div>
      <div className="genesis-ai-replay">
        <div className="genesis-analysis-brand">
          <img src="/veto-mark.svg" width={30} height={30} alt=""/>
          <strong>VETO AI</strong>
          <small>{ru ? "Архивный диалог · не live" : "Archived dialogue · not live"}</small>
        </div>
        <p className="genesis-replay-disclosure">{ru ? "Воспроизведение исторического BTC-кейса. Ответы заранее описаны, данные архивные; запросы к AI и списание кредитов не выполняются."
          : "A replay of the historical BTC case. Answers are scripted and data is archived; no AI requests or credits are used."}</p>
        <ol className="genesis-replay-rail" aria-label={ru ? "Этапы исторического диалога" : "Historical dialogue stages"}>
          {replayStages.map((label, index) => <li key={label}
            aria-current={load === "ready" && index === step ? "step" : undefined}
            data-completed={load === "ready" && index < step}>
            <span aria-hidden="true">0{index + 1}</span><strong>{label}</strong>
          </li>)}
        </ol>
        {load !== "ready" ? <div className="genesis-replay-start">
          <h3>{ru ? "Проверьте гипотезу в три шага." : "Challenge a thesis in three turns."}</h3>
          <p>{ru ? "Диалог откроется на закрытии, выбранном в Charts. Можно вернуться к началу." : "The dialogue opens at the close selected in Charts. You can return to the beginning."}</p>
          <button type="button" className="genesis-button" disabled={load === "loading"} onClick={() => void beginReplay()}>
            {load === "loading" ? (ru ? "Загрузка архива…" : "Loading archive…") : load === "unavailable" ? (ru ? "Повторить" : "Retry") : (ru ? "Начать диалог" : "Start dialogue")}
          </button>
          <p role="status">{load === "unavailable" ? (ru ? "Архив недоступен. Можно открыть рабочее пространство VETO AI." : "Archive unavailable. You can still open the VETO AI workspace.") : ""}</p>
        </div> : episode && bar && <>
          <div className="genesis-replay-turn" aria-live="polite" aria-atomic="true">
            <div className="genesis-replay-meta"><span>BTC-PERP / 4H</span><span>{step + 1} / 3</span></div>
            <h3>{questions[step]}</h3>
            <p>{answers[step]}</p>
            <dl className="genesis-replay-facts">
              <div><dt>{ru ? "Закрытие" : "Close"}</dt><dd>{number(bar.close)} USD</dd></div>
              <div><dt>{ru ? "Уровень" : "Support"}</dt><dd>{number(episode.support.price)} USD</dd></div>
              {distance !== null && <div className="genesis-replay-distance"><dt>{ru ? "Закрытие минус поддержка" : "Close minus support"}</dt><dd>{distance > 0 ? "+" : ""}{number(distance)} USD</dd></div>}
            </dl>
            <p className="genesis-replay-verdict"><strong>WAIT</strong> {ru ? "Условие подтверждения не выполнено" : "Confirmation condition not met"}</p>
            <details className="genesis-proof" key={step}>
              <summary>{ru ? "Проверить данные" : "Inspect evidence"}</summary>
              <dl>
                <div><dt>{ru ? "Время закрытия" : "Closed at"}</dt><dd>{time}</dd></div>
                <div><dt>OHLC</dt><dd>{[bar.open, bar.high, bar.low, bar.close].map(number).join(" / ")}</dd></div>
                <div><dt>{ru ? "Источник" : "Source"}</dt><dd><a href="https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint#candle-snapshot">Hyperliquid</a></dd></div>
              </dl>
            </details>
          </div>
          <div className="genesis-replay-actions">
            <button type="button" className="genesis-button" onClick={() => {
              if (step < 2) { selectStep(step === 0 ? 1 : 2); onNavigate("genesis_ai_replay_advance"); }
              else { selectStep(0); onNavigate("genesis_ai_replay_reset"); }
            }}>{step < 2 ? (ru ? "Следующее закрытие" : "Reveal next close") : (ru ? "Начать сначала" : "Replay from start")}</button>
            {step > 0 && step < 2 && <button type="button" className="genesis-link" onClick={() => { selectStep(0); onNavigate("genesis_ai_replay_reset"); }}>{ru ? "К началу" : "Back to start"}</button>}
            <a className="genesis-link" href="#capabilities" onClick={() => onNavigate("genesis_ai_replay_chart")}>{ru ? "Проверить на графике" : "Verify on chart"}<ArrowUpRight size={15} aria-hidden="true"/></a>
          </div>
        </>}

      </div>
    </div>
  </section>;
}


export function VetoGenesisJourney({ ru, onNavigate, step, selectStep }: Props & { step: GenesisClose; selectStep: (step: GenesisClose) => void }) {
  const [episode, setEpisode] = useState<ReplayCase | null>(null);
  const [load, setLoad] = useState<"idle" | "loading" | "ready" | "unavailable">("idle");
  const tr = (en: string, translated: string) => ru ? translated : en;
  const format = new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 2 });
  async function openRecord() {
    setLoad("loading");
    onNavigate("genesis_memory_open");
    try {
      const { LANDING_BTC_WAIT_CASE } = await import("@/domain/veto-landing-btc-archive");
      if (!LANDING_BTC_WAIT_CASE) { setLoad("unavailable"); return; }
      setEpisode(LANDING_BTC_WAIT_CASE);
      setLoad("ready");
    } catch { setLoad("unavailable"); }
  }
  const states = [
    tr("Condition pending", "Ожидание условия"),
    tr("One close below support", "Одно закрытие ниже уровня"),
    tr("Sequence reset", "Последовательность прервана"),
  ];
  return <section data-genesis-chapter="05" id="veto-living" className="genesis-band genesis-living" aria-labelledby="genesis-living-title">
    <span className="genesis-anchor" id="veto-decision"/>
    <div className="genesis-shell genesis-living-grid">
      <header>
        <p className="genesis-kicker">VETO / DECISION JOURNEY</p>
        <h2 id="genesis-living-title">{tr("A decision has a history.", "У решения есть история.")}</h2>
        <p>{tr("Revisit the same hypothesis as new candles close. Keep the evidence and the original rule in view.", "Возвращайтесь к одной гипотезе по мере закрытия новых свечей. Сохраняйте связь с доказательствами и исходным правилом.")}</p>
        <a className="genesis-link" href={ru ? "/account?view=journal&lang=ru" : "/account?view=journal"} onClick={() => onNavigate("genesis_memory_journal")}>{tr("Open decision journal", "Открыть журнал решений")}<ArrowUpRight size={15} aria-hidden="true"/></a>
      </header>
      <div className="genesis-memory-record">
        <div className="genesis-analysis-brand"><img src="/veto-mark.svg" alt="" width={30} height={30}/><strong>Decision Memory</strong><small>{tr("Archive example", "Архивный пример")}</small></div>
        <p className="genesis-research-note">{tr("This public replay is not a saved account record or a live alert.", "Публичный сценарий не является сохранённой записью аккаунта или live-оповещением.")}</p>
        {load !== "ready" ? <div>
          <button type="button" className="genesis-button" disabled={load === "loading"} onClick={() => void openRecord()}>{load === "loading" ? tr("Loading…", "Загрузка…") : load === "unavailable" ? tr("Retry", "Повторить") : tr("Inspect decision history", "Изучить историю решения")}</button>
          {load === "unavailable" && <p role="status">{tr("Archive unavailable.", "Архив недоступен.")}</p>}
        </div> : episode && <>
          <p className="genesis-memory-rule">{tr("Rule: two consecutive closes below", "Правило: два закрытия подряд ниже")} <strong>{format.format(episode.support.price)} USD</strong></p>
          <ol className="genesis-memory-timeline" aria-label={tr("Evidence timeline", "Хронология доказательств")}>
            {episode.closes.map((bar, index) => <li key={bar.closeTime}>
              <button type="button" aria-pressed={index === step} onClick={() => { selectStep(index as GenesisClose); onNavigate("genesis_memory_close"); }}>
                <time dateTime={new Date(bar.closeTime + 1).toISOString()}>{new Date(bar.closeTime + 1).toISOString().slice(11,16)} UTC</time>
                <strong>{index <= step ? format.format(bar.close) + " USD" : tr("Reveal close", "Открыть свечу")}</strong>
                <span>{index <= step ? states[index] : tr("Not yet revealed", "Данные ещё не открыты")}</span>
              </button>
            </li>)}
          </ol>
          <p className="genesis-replay-verdict" aria-live="polite"><strong>WAIT</strong> {states[step]}</p>
          <a className="genesis-link" href="#capabilities" onClick={() => onNavigate("genesis_memory_chart")}>{tr("Verify on the chart", "Проверить на графике")}<ArrowUpRight size={15} aria-hidden="true"/></a>
        </>}
      </div>
    </div>
  </section>;
}

