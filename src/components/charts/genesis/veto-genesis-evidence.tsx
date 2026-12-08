import { useMemo, useState, useEffect, useRef, useReducer } from "react";
import {advanceGenesisPlayback,initialGenesisPlayback,type GenesisClose} from "@/domain/veto-genesis-playback";
import { ArrowUpRight, ChevronLeft, ChevronRight, FileCheck2 } from "lucide-react";
import { analyzeAutoChart } from "@/domain/auto-chart-analysis";
import { LANDING_BTC_ARCHIVE, LANDING_BTC_WAIT_CASE, landingBtcArchive } from "@/domain/veto-landing-btc-archive";
import { chartLinkForHistoricalCandle, chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { LANDING_INTERVALS, type LandingChartMode } from "@/domain/veto-landing-market";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { useI18n } from "@/lib/i18n";
import { VetoV87MotionChart } from "../veto-charts-v87-motion-chart";

type Props = {
  ru: boolean;
  onNavigate: (target: string) => void;
};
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
  const [playback,dispatch]=useReducer(advanceGenesisPlayback,undefined,()=>initialGenesisPlayback());
  const {step,playing,saved}=playback;
  const scene=useRef<HTMLElement>(null);
  const [visibleScene,setVisibleScene]=useState(false);
  const [reduceMotion,setReduceMotion]=useState(true);
  useEffect(()=>{
    const node=scene.current;if(!node)return;
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    const motion=()=>{setReduceMotion(media.matches);if(media.matches)dispatch("PAUSE");};
    const visibility=()=>{if(document.hidden)dispatch("PAUSE");};
    motion();media.addEventListener("change",motion);document.addEventListener("visibilitychange",visibility);
    const observer=typeof IntersectionObserver==="undefined"?null:new IntersectionObserver(entries=>{
      const inView=entries.some(entry=>entry.isIntersecting);setVisibleScene(inView);if(!inView)dispatch("PAUSE");
    },{threshold:.15});
    if(observer)observer.observe(node);else setVisibleScene(true);
    return()=>{observer?.disconnect();media.removeEventListener("change",motion);document.removeEventListener("visibilitychange",visibility);};
  },[]);
  useEffect(()=>{
    if(!playing||!visibleScene||reduceMotion||document.hidden)return;
    const timer=window.setTimeout(()=>dispatch("TICK"),2500);
    return()=>window.clearTimeout(timer);
  },[playing,visibleScene,reduceMotion,step]);
  const selectStep=(next:GenesisClose)=>dispatch({select:next});
  const { locale } = useI18n();
  const [mode, setMode] = useState<LandingChartMode>("smart");
  const [question, ask] = useState<Question>("hypothesis");
  const [zoomed, setZoomed] = useState(false);
  const [chartWindow, setChartWindow] = useState({ step, offset: 0 });
  const offset = chartWindow.step === step ? chartWindow.offset : 0;
  const windowKey = `${step}:${zoomed}:${offset}`;
  const [pinned, setPinned] = useState<{ closeTime: number; windowKey: string } | null>(null);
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
  if (!episode || !selected || !snapshot) return <section id="capabilities" data-genesis-chapter="02" className="genesis-band">
    <div className="genesis-shell">
      <h2>{ru ? "Разбор рынка" : "Market walkthrough"}</h2>
      <p>{ru ? "Исторический эпизод недоступен." : "The historical case is unavailable."}</p>
      <a href={terminal}>VETO Charts</a>
    </div>
  </section>;

  const selectedCandle = pinned?.windowKey === windowKey
    ? snapshot.rows.find(row => row.closeTime === pinned.closeTime)
    : undefined;
  const inspect = selectedCandle ?? selected;
  const historicalTerminal = localizedPublicHref(
    chartLinkForHistoricalCandle("BTC", LANDING_INTERVALS["4H"], inspect.closeTime) ?? terminal, locale);
  const support = episode.support.price;
  const format = ru ? (value: number) => russianNumbers.format(value) : formatVetoPrice;
  const position = inspect.close < support ? (ru ? "ниже поддержки" : "below support") : (ru ? "выше поддержки" : "above support");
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
    candle: inspect.close === support
      ? (ru ? "Свеча закрылась на уровне поддержки." : "The candle closed at the support level.")
      : ru
      ? `Закрытие ${format(inspect.close)} на ${format(Math.abs(inspect.close - support))} USD ${position}.`
      : `The close of ${format(inspect.close)} is ${format(Math.abs(inspect.close - support))} USD ${position}.`,
    rule: ru
      ? `Для подтверждения нужны два закрытия подряд ниже ${format(support)}. Возврат над уровнем обнуляет последовательность.`
      : `Two consecutive closes below ${format(support)} would confirm the hypothesis. A close back above the level resets the sequence.`,
  }[question];
  const formatDate = (value: number) => new Date(value + 1).toISOString().slice(0, 10);
  const maxOffset = Math.max(0, visible.length - detailLength);
  return <section ref={scene} id="capabilities" data-genesis-chapter="02" className="genesis-band genesis-evidence" aria-labelledby="genesis-evidence-title" onPointerDownCapture={e=>{if(!(e.target instanceof Element)||!e.target.closest("[data-genesis-playback]"))dispatch("PAUSE");}} onKeyDownCapture={e=>{if(!(e.target instanceof Element)||!e.target.closest("[data-genesis-playback]"))dispatch("PAUSE");}}>

    <div className="genesis-shell">
      <header className="genesis-evidence-heading">
        <div>
          <p className="genesis-kicker">VETO CHARTS <span aria-hidden="true">/</span> COPILOT</p>
          <h2 id="genesis-evidence-title">{ru ? "Проверка пробоя." : "The support test."}</h2>
        </div>
        <p>{ru ? "Выберите закрытие свечи. График, гипотеза и доказательства обновятся вместе."
          : "Select a candle close. Follow the same market context from chart to hypothesis to evidence."}</p>
      </header>
      <div className="genesis-demo-transport" data-genesis-playback role="group" aria-label={ru?"Управление историческим демо":"Historical demo controls"}>
        <strong>{ru?"INTELLIGENCE IN ACTION · ИСТОРИЧЕСКОЕ ДЕМО":"INTELLIGENCE IN ACTION · HISTORICAL DEMO"}</strong>
        <button type="button" disabled={!visibleScene||reduceMotion} onClick={()=>{setPinned(null);dispatch(playing?"PAUSE":"PLAY");}}>{playing?(ru?"Пауза":"Pause"):(ru?"Воспроизвести":"Play")}</button>
        <button type="button" onClick={()=>{dispatch("RESET");setPinned(null);setZoomed(false);setChartWindow({step:0,offset:0});ask("hypothesis");}}>{ru?"Сначала":"Reset"}</button>
        <span role="status">{step+1} / 3 · {playing?(ru?"Воспроизведение":"Playing"):(ru?"Ручное управление":"Manual")}</span>
        {reduceMotion&&<small>{ru?"Доступен ручной режим без анимации.":"Manual controls remain available without motion."}</small>}
      </div>
      <div className="genesis-evidence-grid">
        <div className="genesis-market">
          <div className="genesis-controls">
            <span>{ru ? "Архив" : "Archive"} · {formatDate(selected.closeTime)}</span>
            <div role="group" aria-label={ru ? "Вид графика" : "Chart display"}>
              {modes.map(([item, label]) => <button key={item} type="button" aria-pressed={item === mode} onClick={() => setMode(item)}>{label}</button>)}
            </div>
          </div>
          <VetoV87MotionChart ru={ru} snapshot={snapshot} mode={mode} terminalHref={terminal}
            key={windowKey} guided onPinnedCandle={closeTime => {
              setPinned(closeTime === null ? null : { closeTime, windowKey });
              if (closeTime !== null) {
                ask("candle");
                onNavigate("genesis_point_and_ask");
              }
            }}/>
          <div className="genesis-zoom" role="group" aria-label={ru ? "Масштаб и окно графика" : "Chart zoom and window"}>
            <button type="button" aria-pressed={zoomed} onClick={() => { setZoomed(value => !value); setChartWindow({ step, offset: 0 }); }}>
              {zoomed ? (ru ? "Весь период" : "Fit range") : (ru ? "Приблизить" : "Zoom detail")}
            </button>
            {zoomed && <>
              <button type="button" aria-label={ru ? "Более ранние свечи" : "Earlier candles"} disabled={offset >= maxOffset}
                onClick={() => setChartWindow({ step, offset: Math.min(maxOffset, offset + 7) })}><ChevronLeft size={17} aria-hidden="true"/></button>
              <button type="button" aria-label={ru ? "Более поздние свечи" : "Later candles"} disabled={offset === 0}
                onClick={() => setChartWindow({ step, offset: Math.max(0, offset - 7) })}><ChevronRight size={17} aria-hidden="true"/></button>
            </>}
            {offset > 0 && <span>{ru ? "Раннее окно · вывод на выбранном закрытии" : "Earlier window · verdict at selected close"}</span>}
            <a className="genesis-link" href={historicalTerminal} onClick={() => onNavigate("genesis_chart_handoff")}>{ru ? "В терминал" : "Open Charts"}<ArrowUpRight size={14} aria-hidden="true"/></a>
          </div>
          <ol className="genesis-closes" aria-label={ru ? "Закрытия свечей" : "Candle closes"}>
            {([0, 1, 2] as const).map(index => <li key={episode.closes[index].closeTime}>
              <button type="button" aria-pressed={step === index} onClick={() => { setPinned(null); selectStep(index); setChartWindow({ step: index, offset: 0 }); onNavigate("genesis_case_close"); }}>
                <time dateTime={new Date(episode.closes[index].closeTime + 1).toISOString()}>{closeClock(episode.closes[index].closeTime)} UTC</time>
                {index <= step ? <strong>{format(episode.closes[index].close)}</strong> : <span>{ru ? "Показать" : "Reveal"}</span>}
              </button>
            </li>)}
          </ol>
        </div>
        <div className="genesis-analysis" aria-labelledby="genesis-ai-case">
          <div className="genesis-analysis-brand">
            <img src="/veto-mark.svg" alt="" width={30} height={30}/>
            <strong id="genesis-ai-case">VETO CoPilot</strong>
            <small>{ru ? "Исторический разбор" : "Recorded walkthrough"}</small>
          </div>
          <div className="genesis-answer" aria-live="polite" aria-atomic="true">
            <h3>{copy[question]}</h3>
            <p className="genesis-verdict"><strong>WAIT</strong><span>{status}</span></p>
            <p>{explanation}</p>
            {selectedCandle && question === "candle" && <p>
              {ru ? "Выбранная свеча" : "Selected candle"} · {formatDate(inspect.closeTime)} · {closeClock(inspect.closeTime)} UTC
            </p>}
          </div>
          <details className="genesis-proof">
            <summary><FileCheck2 size={16} aria-hidden="true"/>{ru ? "Данные и метод" : "Evidence & method"}<ChevronRight size={15} aria-hidden="true"/></summary>
            <dl>
              <div><dt>{ru ? "Источник" : "Source"}</dt><dd><a href="https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint#candle-snapshot">Hyperliquid</a> · BTC perpetual · 4H</dd></div>
              <div><dt>{ru ? "Закрытие" : "Close"}</dt><dd>{closeClock(inspect.closeTime)} UTC · {format(inspect.close)} USD</dd></div>
              <div><dt>OHLC</dt><dd>{[inspect.open, inspect.high, inspect.low, inspect.close].map(format).join(" / ")}</dd></div>
              <div><dt>AutoCharts</dt><dd>{ru ? "Поддержка" : "Support"} · {format(support)} USD</dd></div>
            </dl>
            <p>{ru ? "Уровень рассчитан до пробоя. Ответы воспроизводят исторический сценарий."
              : "The level was computed before the break. Answers replay a documented historical scenario."}</p>
          </details>
          <div className="genesis-questions" role="group" aria-label={ru ? "Вопросы по эпизоду" : "Questions about the case"}>
            {questions.map(item => <button key={item} type="button" aria-pressed={question === item}
              onClick={() => { ask(item); onNavigate("genesis_case_question"); }}>{copy[item]}</button>)}
          </div>
          <div className="genesis-demo-today">
            <small>{ru?"TODAY · ДЕМО (без аккаунта)":"TODAY · DEMO (no account)"}</small>
            <button type="button" disabled={step!==2||playing||saved} onClick={()=>dispatch("SAVE")}>{saved?(ru?"WAIT сохранено в демо":"WAIT saved in demo"):(ru?"Сохранить итог WAIT в демо":"Save WAIT in demo")}</button>
            {saved&&<dl data-genesis-demo-receipt>
              <div><dt>{ru?"Рынок":"Market"}</dt><dd>BTC · Hyperliquid · 4H</dd></div>
              <div><dt>{ru?"Решение":"Decision"}</dt><dd>WAIT</dd></div>
              <div><dt>{ru?"Историческое закрытие":"Historical close"}</dt><dd><time dateTime={new Date(selected.closeTime+1).toISOString()}>{formatDate(selected.closeTime)} · {closeClock(selected.closeTime)} UTC</time></dd></div>
            </dl>}
            <p>{saved?(ru?"Исторический итог сохранён только в демо до смены шага, сброса или ухода со страницы.":"Historical decision saved only in this demo until changing the case, resetting or leaving the page."):(ru?"Сохранение доступно после последнего закрытия. Реальный аккаунт не изменяется.":"Save after the last close. No real account is changed.")}</p>
          </div>
          <a className="genesis-link" href={"/veto-ai?symbol=BTC" + (ru ? "&lang=ru" : "")}
            onClick={() => onNavigate("genesis_ai_context")}>
            {ru ? "Открыть VETO AI" : "Open VETO AI"}<ArrowUpRight size={15} aria-hidden="true"/>
          </a>
        </div>
      </div>
    </div>
  </section>;
}
