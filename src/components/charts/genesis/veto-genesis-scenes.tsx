import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoHelixKineticStory } from "../veto-helix-kinetic-story";
import { VetoHelixOriginalMark } from "../veto-helix-original-mark";

type Props = { ru: boolean; onNavigate: (target: string) => void };

type ReplayCase = NonNullable<typeof import("@/domain/veto-landing-btc-archive").LANDING_BTC_WAIT_CASE>;

export function VetoGenesisAI({ ru, onNavigate }: Props) {
  const [episode, setEpisode] = useState<ReplayCase | null>(null);
  const [step, setStep] = useState(0);
  const [load, setLoad] = useState<"idle" | "loading" | "ready" | "unavailable">("idle");
  const bar = episode?.closes[step];
  const number = (value: number) => new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 2 }).format(value);
  const time = bar ? new Date(bar.closeTime + 1).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "";
  const aiHref = "/veto-ai?symbol=BTC&interval=4h" + (ru ? "&lang=ru" : "");
  async function beginReplay() {
    setLoad("loading");
    onNavigate("genesis_ai_replay_start");
    try {
      const { LANDING_BTC_WAIT_CASE } = await import("@/domain/veto-landing-btc-archive");
      if (!LANDING_BTC_WAIT_CASE) { setLoad("unavailable"); return; }
      setEpisode(LANDING_BTC_WAIT_CASE);
      setStep(0);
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
  return <section id="veto-ai-showcase" className="genesis-band genesis-ai" aria-labelledby="genesis-ai-title">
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
        {load !== "ready" ? <div className="genesis-replay-start">
          <h3>{ru ? "Проверьте гипотезу в три шага." : "Challenge a thesis in three turns."}</h3>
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
            </dl>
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
              if (step < 2) { setStep(step + 1); onNavigate("genesis_ai_replay_advance"); }
              else { setStep(0); onNavigate("genesis_ai_replay_reset"); }
            }}>{step < 2 ? (ru ? "Следующее закрытие" : "Reveal next close") : (ru ? "Начать сначала" : "Replay from start")}</button>
            <a className="genesis-link" href="#capabilities" onClick={() => onNavigate("genesis_ai_replay_chart")}>{ru ? "Проверить на графике" : "Verify on chart"}<ArrowUpRight size={15} aria-hidden="true"/></a>
          </div>
        </>}
        <details className="genesis-replay-workspace">
          <summary>{ru ? "Посмотреть настоящий интерфейс" : "View the actual workspace"}</summary>
          <figure className="genesis-ai-frame">
            <img src={`/assets/genesis/ai-workspace-${ru ? "ru" : "en"}.webp`} width={621} height={167} loading="lazy" decoding="async"
              alt={ru ? "Открытый интерфейс VETO AI с вопросами о рынке, гипотезах, памяти и макроконтексте."
                : "Public VETO AI workspace with prompts about markets, hypotheses, financial memory and macro context."}/>
            <figcaption>{ru ? "Снимок открытого интерфейса VETO AI" : "Capture of the public VETO AI workspace"}</figcaption>
          </figure>
        </details>
      </div>
    </div>
  </section>;
}

export function VetoGenesisHelix({ ru, onNavigate }: Props) {
  const { locale } = useI18n();
  return <section id="veto-helix" className="genesis-band genesis-helix" aria-labelledby="genesis-helix-title">
    <div className="genesis-shell">
      <div className="genesis-helix-intro">
        <div>
          <p className="genesis-kicker">{ru ? "АЛГОРИТМИЧЕСКИЙ ТРЕЙДИНГ" : "ALGORITHMIC TRADING"}</p>
          <h2 id="genesis-helix-title">HELIX <span>Private.</span></h2>
          <p>{ru ? "Рыночные данные становятся гипотезой. Дальнейший шаг определяют стратегия и лимиты риска."
            : "Market observations become a thesis. Strategy and risk limits determine what happens next."}</p>
          <a className="genesis-link" href={localizedPublicHref("/helix-private", locale)} onClick={() => onNavigate("genesis_helix")}>
            {ru ? "Открыть HELIX Private" : "Discover HELIX Private"}<ArrowUpRight size={17} aria-hidden="true"/>
          </a>
        </div>
        <div className="genesis-helix-mark" aria-hidden="true"><VetoHelixOriginalMark/></div>
      </div>
      <VetoHelixKineticStory ru={ru} embedded/>
    </div>
  </section>;
}

export function VetoGenesisResearch({ ru, onNavigate }: Props) {
  const { locale } = useI18n();
  const workspaces = [
    ["VETO EYE", "/eye-lite", "eye", ru ? "Глобальные события, рыночный контекст и первоисточники." : "Global events, market context and original sources."],
    ["VETO Invest", "/invest", "invest", ru ? "Исследуйте компании и их финансовую отчётность." : "Research companies and read their financial statements."],
    ["VETO Portfolio", "/portfolio", "portfolio", ru ? "Изучайте распределение активов и портфельные сценарии." : "Study allocation and portfolio scenarios."],
  ] as const;
  return <section id="veto-research" className="genesis-band genesis-research" aria-labelledby="genesis-research-title">
    <div className="genesis-shell">
      <h2 id="genesis-research-title">{ru ? "За пределами одного рынка." : "Beyond one market."}</h2>
      <ul>{workspaces.map(([name, href, id, detail]) => <li key={id}>
        <a href={localizedPublicHref(href, locale)} onClick={() => onNavigate(`genesis_product_${id}`)}>
          <strong>{name}</strong><span>{detail}</span><ArrowUpRight size={18} aria-hidden="true"/>
        </a>
      </li>)}</ul>
    </div>
  </section>;
}

export function VetoGenesisTechnology({ ru }: Pick<Props, "ru">) {
  const { locale } = useI18n();
  return <section id="veto-technology" className="genesis-band genesis-technology" aria-labelledby="genesis-technology-title">
    <div className="genesis-shell genesis-technology-grid">
      <div className="genesis-instrument">
        <img src="/assets/genesis/instrument.webp" alt="" width={990} height={1238} loading="lazy" decoding="async"/>
      </div>
      <div className="genesis-technology-copy">
        <p className="genesis-kicker">VETO CORE <span aria-hidden="true">/</span> VETO LABS</p>
        <h2 id="genesis-technology-title">{ru ? "Метод открыт проверке." : "Inspect the method."}</h2>
        <dl>
          <div><dt>VETO CORE</dt><dd>{ru ? "Финансовые расчёты, проверка исходных данных и воспроизводимые результаты."
            : "Financial calculations, source validation and reproducible results."}</dd></div>
          <div><dt>VETO LABS</dt><dd>{ru ? "Количественные исследования, проверяемые гипотезы и документированные эксперименты."
            : "Quantitative research, testable hypotheses and documented experiments."}</dd></div>
        </dl>
        <a className="genesis-link" href={localizedPublicHref("/academy/evidence", locale)}>
          {ru ? "Изучить методологию" : "Explore the methodology"}<ArrowUpRight size={15} aria-hidden="true"/>
        </a>
      </div>
    </div>
  </section>;
}
