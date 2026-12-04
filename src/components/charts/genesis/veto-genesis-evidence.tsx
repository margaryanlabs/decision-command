import { useMemo, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, FileCheck2 } from "lucide-react";
import { analyzeAutoChart } from "@/domain/auto-chart-analysis";
import { LANDING_BTC_ARCHIVE, LANDING_BTC_WAIT_CASE, landingBtcArchive } from "@/domain/veto-landing-btc-archive";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { LANDING_INTERVALS, type LandingChartMode } from "@/domain/veto-landing-market";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { useI18n } from "@/lib/i18n";
import { VetoV87MotionChart } from "../veto-charts-v87-motion-chart";

type Props = { ru: boolean; onNavigate: (target: string) => void };
type Question = "hypothesis" | "candle" | "rule";
const modes = [["clean", "Clean"], ["smart", "Smart"], ["pro", "Pro"]] as const;
const archiveRows = landingBtcArchive().rows;
const questions: readonly Question[] = ["hypothesis", "candle", "rule"];
const detailLength = 19;
const closeClock = (time: number) => new Date(time + 1).toISOString().slice(11, 16);
const russianNumbers = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });

const prompts = {
  en: { hypothesis: "Did support break?", candle: "What did this candle show?", rule: "What would confirm the break?" },
  ru: { hypothesis: "Поддержка пробита?", candle: "Что показала эта свеча?", rule: "Что подтвердило бы пробой?" },
};

export function VetoGenesisEvidence({ ru, onNavigate }: Props) {
  const { locale } = useI18n();
  const [step, selectStep] = useState(1);
  const [mode, setMode] = useState<LandingChartMode>("smart");
  const [question, ask] = useState<Question>("hypothesis");
  const [zoomed, setZoomed] = useState(false);
  const [offset, setOffset] = useState(0);
  const episode = LANDING_BTC_WAIT_CASE;
  const archive = LANDING_BTC_ARCHIVE;
  const selected = episode?.closes[step];
  const visible = useMemo(() => archive?.rows.filter(row => selected && row.closeTime <= selected.closeTime) ?? [], [archive, selected]);
  const snapshot = useMemo(() => {
    const end = visible.length - offset;
    const rows = zoomed ? visible.slice(Math.max(0, end - detailLength), end) : visible;
    const last = rows.at(-1);
    if (!archive || !last) return null;
    const observedAt = last.closeTime + 1;
    const analysis = analyzeAutoChart(archiveRows, LANDING_INTERVALS["4H"], observedAt);
    return { ...archive, rows, observedAt, analysis };
  }, [archive, offset, visible, zoomed]);
  const terminal = localizedPublicHref(chartLinkForMarketContext("BTC", LANDING_INTERVALS["4H"]) ?? "/veto-charts", locale);
  if (!episode || !selected || !snapshot) return <section id="capabilities" className="genesis-band">
    <div className="genesis-shell">
      <h2>{ru ? "Разбор рынка" : "Market walkthrough"}</h2>
      <p>{ru ? "Исторический эпизод недоступен." : "The historical case is unavailable."}</p>
      <a href={terminal}>VETO Charts</a>
    </div>
  </section>;

  const support = episode.support.price;
  const format = ru ? (value: number) => russianNumbers.format(value) : formatVetoPrice;
  const position = selected.close < support ? (ru ? "ниже поддержки" : "below support") : (ru ? "выше поддержки" : "above support");
  const copy = prompts[ru ? "ru" : "en"];
  const status = [
    ru ? "0 из 2 закрытий" : "0 of 2 closes",
    ru ? "1 из 2 закрытий" : "1 of 2 closes",
    ru ? "Пробой не подтверждён" : "Break not confirmed",
  ][step];
  const explanation = {
    hypothesis: [
      ru ? "Свеча закрылась выше уровня. Условие входа ещё не выполнено." : "The candle closed above support. The entry rule remains unmet.",
      ru ? "Свеча закрылась ниже поддержки. Правило требует двух закрытий подряд ниже уровня." : "The candle closed below support. The rule requires two consecutive closes below the level.",
      ru ? "Следующая свеча вернулась над уровнем. Последовательность прервалась, решение — WAIT." : "The next candle closed back above support. The sequence was broken and the decision remains WAIT.",
    ][step],
    candle: ru
      ? `Закрытие ${format(selected.close)} на ${format(Math.abs(selected.close - support))} USD ${position}.`
      : `The close of ${format(selected.close)} is ${format(Math.abs(selected.close - support))} USD ${position}.`,
    rule: ru
      ? `Для подтверждения нужны два закрытия подряд ниже ${format(support)}. Возврат над уровнем обнуляет последовательность.`
      : `Two consecutive closes below ${format(support)} would confirm the hypothesis. A close back above the level resets the sequence.`,
  }[question];
  const formatDate = (value: number) => new Date(value + 1).toISOString().slice(0, 10);
  const maxOffset = Math.max(0, visible.length - detailLength);
  return <section id="capabilities" className="genesis-band genesis-evidence" aria-labelledby="genesis-evidence-title">
    <span className="genesis-anchor" id="veto-decision"/>
    <div className="genesis-shell">
      <header className="genesis-evidence-heading">
        <div>
          <p className="genesis-kicker">VETO CHARTS <span aria-hidden="true">/</span> COPILOT</p>
          <h2 id="genesis-evidence-title">{ru ? "Проверка пробоя." : "The support test."}</h2>
        </div>
        <p>{ru ? "Выберите закрытие свечи. График, гипотеза и доказательства обновятся вместе."
          : "Select a candle close. Follow the same market context from chart to hypothesis to evidence."}</p>
      </header>
      <div className="genesis-evidence-grid">
        <div className="genesis-market">
          <div className="genesis-controls">
            <span>{ru ? "Архив" : "Archive"} · {formatDate(selected.closeTime)}</span>
            <div role="group" aria-label={ru ? "Вид графика" : "Chart display"}>
              {modes.map(([item, label]) => <button key={item} type="button" aria-pressed={item === mode} onClick={() => setMode(item)}>{label}</button>)}
            </div>
          </div>
          <VetoV87MotionChart ru={ru} snapshot={snapshot} mode={mode} terminalHref={terminal}
            key={`${step}:${zoomed}:${offset}`} guided/>
          <div className="genesis-zoom" role="group" aria-label={ru ? "Масштаб и окно графика" : "Chart zoom and window"}>
            <button type="button" aria-pressed={zoomed} onClick={() => { setZoomed(value => !value); setOffset(0); }}>
              {zoomed ? (ru ? "Весь период" : "Fit range") : (ru ? "Приблизить" : "Zoom detail")}
            </button>
            {zoomed && <>
              <button type="button" aria-label={ru ? "Более ранние свечи" : "Earlier candles"} disabled={offset >= maxOffset}
                onClick={() => setOffset(value => Math.min(maxOffset, value + 7))}><ChevronLeft size={17} aria-hidden="true"/></button>
              <button type="button" aria-label={ru ? "Более поздние свечи" : "Later candles"} disabled={offset === 0}
                onClick={() => setOffset(value => Math.max(0, value - 7))}><ChevronRight size={17} aria-hidden="true"/></button>
            </>}
            {offset > 0 && <span>{ru ? "Раннее окно · вывод на выбранном закрытии" : "Earlier window · verdict at selected close"}</span>}
            <a className="genesis-link" href={terminal}>{ru ? "В терминал" : "Open Charts"}<ArrowUpRight size={14} aria-hidden="true"/></a>
          </div>
          <ol className="genesis-closes" aria-label={ru ? "Закрытия свечей" : "Candle closes"}>
            {episode.closes.map((bar, index) => <li key={bar.closeTime}>
              <button type="button" aria-pressed={step === index} onClick={() => { selectStep(index); setOffset(0); onNavigate("genesis_case_close"); }}>
                <time dateTime={new Date(bar.closeTime + 1).toISOString()}>{closeClock(bar.closeTime)} UTC</time>
                {index <= step ? <strong>{format(bar.close)}</strong> : <span>{ru ? "Показать" : "Reveal"}</span>}
              </button>
            </li>)}
          </ol>
        </div>
        <div className="genesis-analysis" aria-labelledby="genesis-ai-case">
          <div className="genesis-analysis-brand">
            <img src="/veto-mark.svg" alt="" width={30} height={30}/>
            <strong id="genesis-ai-case">VETO AI</strong>
            <small>{ru ? "Исторический разбор" : "Recorded walkthrough"}</small>
          </div>
          <div className="genesis-answer" aria-live="polite" aria-atomic="true">
            <h3>{copy[question]}</h3>
            <p className="genesis-verdict"><strong>WAIT</strong><span>{status}</span></p>
            <p>{explanation}</p>
          </div>
          <details className="genesis-proof">
            <summary><FileCheck2 size={16} aria-hidden="true"/>{ru ? "Данные и метод" : "Evidence & method"}<ChevronRight size={15} aria-hidden="true"/></summary>
            <dl>
              <div><dt>{ru ? "Источник" : "Source"}</dt><dd><a href="https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint#candle-snapshot">Hyperliquid</a> · BTC perpetual · 4H</dd></div>
              <div><dt>{ru ? "Закрытие" : "Close"}</dt><dd>{closeClock(selected.closeTime)} UTC · {format(selected.close)} USD</dd></div>
              <div><dt>OHLC</dt><dd>{[selected.open, selected.high, selected.low, selected.close].map(format).join(" / ")}</dd></div>
              <div><dt>AutoCharts</dt><dd>{ru ? "Поддержка" : "Support"} · {format(support)} USD</dd></div>
            </dl>
            <p>{ru ? "Уровень рассчитан до пробоя. Ответы воспроизводят исторический сценарий."
              : "The level was computed before the break. Answers replay a documented historical scenario."}</p>
          </details>
          <div className="genesis-questions" role="group" aria-label={ru ? "Вопросы по эпизоду" : "Questions about the case"}>
            {questions.map(item => <button key={item} type="button" aria-pressed={question === item}
              onClick={() => { ask(item); onNavigate("genesis_case_question"); }}>{copy[item]}</button>)}
          </div>
          <a className="genesis-link" href={"/veto-ai?symbol=BTC&interval=4h" + (ru ? "&lang=ru" : "")}
            onClick={() => onNavigate("genesis_ai_context")}>
            {ru ? "Открыть VETO AI" : "Open VETO AI"}<ArrowUpRight size={15} aria-hidden="true"/>
          </a>
        </div>
      </div>
    </div>
  </section>;
}
