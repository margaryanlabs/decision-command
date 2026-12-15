import { useEffect, useState, lazy } from "react";
import { exactCandleEvidence } from "@/domain/veto-exact-candle-evidence";
import { ArrowDown, Check, LocateFixed } from "lucide-react";
import { archive, initial, episode, change, type Range } from "./archive";
import { Scene, Choices, Modal, Action, Deferred, Logo } from "./shared";
import { useG, clock, price, pct, historical, source } from "./context";
import { Intelligence, World } from "./Intelligence";

import { ChartDialogue, type CaseLayer } from "./ChartDialogue";
const Plot = lazy(() => import("./Plot"));
export function Receipt({ index }: { index: number }) {
  const { t } = useG();
  const bar = archive[index]!;
  const c = exactCandleEvidence(archive, bar.closeTime, bar.closeTime + 1, 14400000);
  if (!c)
    return (
      <p role="alert">
        {t("This close cannot be verified.", "Данные закрытия проверить не удалось.")}
      </p>
    );
  return (
    <dl className="g-facts">
      <div>
        <dt>{t("Source", "Источник")}</dt>
        <dd>Hyperliquid · BTC-PERP · 4H</dd>
      </div>
      <div>
        <dt>{t("Closed", "Закрытие")}</dt>
        <dd>{clock(c.closeTime)}</dd>
      </div>
      <div>
        <dt>OHLC · USD</dt>
        <dd>{[c.open, c.high, c.low, c.close].map(price).join(" / ")}</dd>
      </div>
      <div>
        <dt>{t("Volume", "Объём")}</dt>
        <dd>{price(c.volume)} BTC</dd>
      </div>
    </dl>
  );
}

function CaseDesk({ range, setRange }: { range: Range; setRange: (r: Range) => void }) {
  const { t } = useG();
  const [answer, ask] = useState<Range | null>(null);
  const [proof, show] = useState(false);
  const [sheet, open] = useState(false);
  const [marks, layer] = useState<CaseLayer>({objects:[],average:false});
  const [revision, reset] = useState(0);
  const [from, to] = answer ?? range;
  const first = archive[from]!,
    last = archive[to]!;
  const rows = archive.slice(from, to + 1);
  const high = Math.max(...rows.map((b) => b.high)),
    low = Math.min(...rows.map((b) => b.low));
  const explain = (r: Range) => {
    ask(r);
    show(false);
    if (window.matchMedia("(max-width: 940px)").matches) open(true);
  };
  const returnToChart = () => {
    open(false);
    setRange([to, to]);
    reset(revision + 1);
    document.getElementById("context-chart")?.scrollIntoView({ block: "center" });
  };
  const response = (
    <div className="g-answer" key={from + "-" + to} aria-live="polite">
      <div className="g-row">
        <Logo />
        <b>CoPilot</b>
      </div>
      <div className="g-eyebrow">{t("Historical demo", "Исторический пример")} · BTC / 4H</div>
      {answer ? (
        <>
          <small>
            {clock(first.openTime - 1)} — {clock(last.closeTime)}
          </small>
          <h3>{pct(change(first.open, last.close))}</h3>
          <p>
            {t("From the opening price of", "От открытия на уровне")} {price(first.open)}{" "}
            {t("to the close at", "до закрытия на")} {price(last.close)} USD.{" "}
            {t("Range", "Диапазон")} {price(low)} — {price(high)}.
          </p>
          <p>
            {last.close >= (high + low) / 2
              ? t(
                  "The close held in the upper half of the range. That alone cannot confirm a breakout.",
                  "Цена закрытия в верхней половине диапазона. Этого недостаточно для подтверждения пробоя.",
                )
              : t(
                  "The close was in the lower half of the range. It does not establish a trend.",
                  "Цена закрытия в нижней половине диапазона. По этому факту нельзя судить о тренде.",
                )}
          </p>
          <button className="g-link" aria-expanded={proof} onClick={() => show(!proof)}>
            {t("View Evidence", "Показать данные")} <ArrowDown size={15} />
          </button>
          {proof && (
            <>
              <Receipt index={to} />
              <button className="g-link" onClick={returnToChart}>
                <LocateFixed size={16} />
                {t("Return to candle", "Вернуться к свече")}
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <h3>{t("What changed here?", "Что изменилось?")}</h3>
          <p>
            {t(
              "Choose a candle or mark two ends of a range. Ask VETO to compare the open, close and extremes.",
              "Выберите свечу или границы интервала. VETO сопоставит открытие и закрытие с экстремумами.",
            )}
          </p>
        </>
      )}
      <div className="g-actions">
        <Action onClick={() => explain([range[1], range[1]])}>
          {t("Explain Candle", "Разобрать свечу")}
        </Action>
        <Action plain href={historical(last.closeTime)}>
          {t("Open Terminal", "В терминал")}
        </Action>
      </div>
    </div>
  );
  return (
    <Scene
      num="03"
      id="copilot"
      kicker={t("Select. Ask. Understand.", "Выбирайте. Спрашивайте. Разбирайтесь.")}
      title={t("Your chart has a story. Ask it.", "У графика есть история. Спросите о ней.")}
    >
      <div className="g-split g-case">
        <div id="context-chart">
          <Deferred label="BTC · 4H">
            <Plot
              key={revision}
              mode="copilot"
              marks={marks}
              range={range}
              setRange={(r) => {
                setRange(r);
                ask(null);
              }}
              onAsk={() => explain(range)}
            />
          </Deferred>
        </div>
        <div className="g-discussion"><ChartDialogue value={marks} onChange={next=>{ layer(next); reset(n=>n+1); }} />{!sheet && response}</div>
      </div>
      {sheet && (
        <Modal title="VETO CoPilot" close={() => open(false)} style="g-sheet">
          {response}
        </Modal>
      )}
    </Scene>
  );
}

function Evidence() {
  const { t } = useG();
  const [claim, focus] = useState(0);
  const [locate, zoom] = useState(false);
  const [calc, show] = useState(false);
  const idx = initial - claim;
  const c = archive[idx]!;
  const claims = [
    t(
      "Bitcoin closed at $81,303, above its opening price.",
      "Биткоин закрылся на $81 303, выше цены открытия.",
    ),
    t(
      "The preceding candle gained less than 1% from open to close.",
      "За предыдущие четыре часа цена выросла меньше чем на 1%.",
    ),
    t(
      "Eight hours earlier the intrabar range was under $1,000.",
      "Восемью часами ранее размах свечи был меньше $1 000.",
    ),
  ];
  return (
    <Scene
      id="evidence"
      num="05"
      kicker={t("Every claim has a source", "От факта к источнику")}
      title={t("Don't just trust. Verify.", "Доверяйте. И проверяйте.")}
    >
      <div className="g-split g-evidence">
        <div>
          <div className="g-eyebrow">VETO AI · {t("Recorded analysis", "Архивный разбор")}</div>
          {claims.map((v, i) => (
            <button
              aria-pressed={claim === i}
              key={v}
              onClick={() => {
                focus(i);
                show(true);
              }}
            >
              {v} <sup>[0{i + 1}]</sup>
            </button>
          ))}
          <p>
            {t(
              "Interpretation · Buyers recovered ground. Whether that strength will persist is a hypothesis.",
              "Вывод · Покупатели отыграли часть снижения. Продолжение роста остаётся гипотезой.",
            )}
          </p>
        </div>
        <article className="g-panel" aria-live="polite" key={claim}>
          <div className="g-row">
            <strong>
              {t("Evidence Inspector", "Проверка данных")} / 0{claim + 1}
            </strong>
            <Check size={21} />
          </div>
          <Receipt index={idx} />
          <p>
            {t(
              "Archived venue record. One perpetual contract cannot describe the whole spot market.",
              "Архив биржи. Один бессрочный контракт не отражает весь спотовый рынок.",
            )}
          </p>
          <button className="g-link" aria-expanded={calc} onClick={() => show(!calc)}>
            {t("Inspect Calculation", "Проверить расчёт")} <span aria-hidden>↓</span>
          </button>
          {calc && (
            <p className="g-math">
              {
                [
                  price(c.close) + " − " + price(c.open) + " = " + price(c.close - c.open) + " USD",
                  "(" +
                    price(c.close) +
                    " / " +
                    price(c.open) +
                    " − 1) × 100 = " +
                    pct(change(c.open, c.close)),
                  price(c.high) + " − " + price(c.low) + " = " + price(c.high - c.low) + " USD",
                ][claim]
              }
            </p>
          )}
          <div className="g-actions">
            <Action href={source}>{t("View Source", "Источник")}</Action>
            <Action plain onClick={() => zoom(true)}>
              {t("Locate on Chart", "На графике")}
            </Action>
          </div>
        </article>
      </div>
      <Action plain href="/academy/evidence">
        {t("Explore Methodology", "Изучить методику")}
      </Action>
      {locate && (
        <Modal title={clock(c.closeTime)} close={() => zoom(false)}>
          <Deferred label="BTC">
            <Plot mode="device" cut={idx} />
          </Deferred>
          <Action href={historical(c.closeTime)}>{t("Open Terminal", "В терминал")}</Action>
        </Modal>
      )}
    </Scene>
  );
}

function Decisions({ step, advance }: { step: number; advance: (s: number) => void }) {
  const { t, ru, join, signed } = useG();
  const [scenario, highlight] = useState(1);
  const [proof, inspect] = useState(false);
  const [save, open] = useState(false);
  useEffect(() => {
    const resume = new URLSearchParams(window.location.search).get("resume");
    if (resume && /^decision-[0-2]$/.test(resume)) {
      highlight(Number(resume.at(-1)));
      open(true);
      document.getElementById("decisions")?.scrollIntoView();
    }
  }, []);
  if (!episode) return null;
  const support = episode.support.price;
  const candle = episode.closes[step as 0 | 1 | 2];
  const below = candle.close < support;
  const previous = step > 0 && archive[initial + step - 1]!.close < support;
  const state = below && previous ? 0 : !below && previous ? 2 : 1;
  const titles = [
    t("A · Confirmation", "A · Подтверждение"),
    t("B · Unresolved", "B · Ожидание"),
    t("C · Invalidation", "C · Отмена"),
  ];
  const status = titles[state]!;
  const obj = {
    market: "BTC-PERP",
    venue: "Hyperliquid",
    interval: "4h",
    closeTime: clock(candle.closeTime),
    close: candle.close,
    support,
    rule: "two consecutive closes below support",
    scenario: titles[scenario],
    observed: status,
  };
  const path = "/?case=" + step + "&resume=decision-" + scenario + "&lang=" + (ru ? "ru" : "en");
  return (
    <Scene
      id="decisions"
      num="06"
      kicker={t("From hypothesis to decision", "От гипотезы к решению")}
      title={t("A better way to make decisions.", "Взвешенный подход к решениям.")}
      intro={t(
        "Test a break of support. Reveal one closed candle at a time.",
        "Проверьте пробой поддержки, открывая по одной закрытой свече.",
      )}
    >
      <Choices
        name={t("Explore Scenario", "Выбрать сценарий")}
        items={titles}
        value={scenario}
        select={highlight}
      />
      <div className="g-split g-case">
        <Deferred label="BTC">
          <Plot key={step} mode="decision" scenario={scenario} cut={initial + step} />
        </Deferred>
        <article className="g-answer">
          <div className="g-eyebrow">
            {t("Condition", "Условие")} · {price(support)} USD
          </div>
          <p key={scenario}>
            {
              [
                t(
                  "Two consecutive closes below support would confirm the break.",
                  "Два закрытия подряд ниже поддержки подтвердят пробой.",
                ),
                t(
                  "The market is testing support. One close below is insufficient.",
                  "Идёт проверка уровня. Одного закрытия ниже поддержки недостаточно.",
                ),
                t(
                  "A return above support after one close below resets the test.",
                  "Возврат выше поддержки после одного закрытия ниже отменяет пробой.",
                ),
              ][scenario]
            }
          </p>
          <div aria-live="polite">
            <small>{clock(candle.closeTime)}</small>
            <h3>{price(candle.close)} USD</h3>
            <p>
              {t("Observed", "Наблюдение")} · {status} · {below ? (previous ? 2 : 1) : 0}/2
            </p>
          </div>
          <Action
            primary
            onClick={() => {
              advance(step === 2 ? 0 : step + 1);
              inspect(false);
            }}
          >
            {step === 2 ? t("Replay", "Повторить") : t("Reveal Next Candle", "Открыть свечу")}
          </Action>
          <button className="g-link" aria-expanded={proof} onClick={() => inspect(!proof)}>
            {t("Check Evidence", "Проверить данные")} <span aria-hidden>↓</span>
          </button>
          {proof && <Receipt index={initial + step} />}
          <Action plain onClick={() => open(true)}>
            {t("Save Decision", "Сохранить решение")}
          </Action>
        </article>
      </div>
      {save && (
        <Modal title={t("Save Decision", "Сохранить решение")} close={() => open(false)}>
          <Receipt index={initial + step} />
          <p>
            {status} · {titles[scenario]}
          </p>
          <p>
            {t(
              "Keep a copy of this historical decision as a file. No changes are made to your private journal. Email access returns you to this step.",
              "Сохраните исторический разбор в файл. Личный журнал не изменится. После входа по коду из письма вы вернётесь к этому шагу.",
            )}
          </p>
          <div className="g-actions">
            {!signed && (
              <Action primary href={join(path)}>
                {t("Continue with email", "Продолжить по почте")}
              </Action>
            )}
            <Action
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(JSON.stringify(obj, null, 2))
              }
              download="veto-btc-decision.json"
            >
              {t("Download decision", "Скачать решение")}
            </Action>
            {signed && (
              <Action href="/account?view=journal">
                {t("Open Library", "Открыть библиотеку")}
              </Action>
            )}
          </div>
        </Modal>
      )}
    </Scene>
  );
}

export function Discovery({ initialClose }: { initialClose: number }) {
  const { t } = useG();
  const [step, advance] = useState(initialClose);
  const [range, setRange] = useState<Range>([initial - 6, initial]);
  const [features, open] = useState(false);
  if (!episode)
    return <p role="alert">{t("The market archive is unavailable.", "Архив рынка недоступен.")}</p>;
  return (
    <>
      <Scene
        id="capabilities"
        num="02"
        style="g-terminal"
        kicker={t("The Terminal, reimagined", "Новый взгляд на терминал")}
        title={t("More than a chart.", "Больше, чем график.")}
        intro={t(
          "Explore the structure behind market movements.",
          "Изучите структуру движения рынка.",
        )}
      >
        <Deferred label="BTC · Hyperliquid">
          <Plot range={range} setRange={setRange} />
        </Deferred>
        <div className="g-row">
          <Action plain onClick={() => open(true)}>
            {t("Explore Features", "Возможности")}
          </Action>
          <Action href="#copilot">{t("Ask about selection", "Разобрать участок")}</Action>
        </div>
        {features && (
          <Modal title="VETO Terminal" close={() => open(false)}>
            <h3>{t("Price, structure, evidence", "Цена, структура, данные")}</h3>
            <p>
              {t(
                "Drag to pan. Use + and − to zoom. Select a candle to pin its OHLC, or mark a range and continue with CoPilot. Arrow keys move the cursor. Enter selects a boundary.",
                "Двигайте график по горизонтали. Масштаб меняется кнопками + и −. Закрепите свечу или выделите участок для CoPilot. Стрелки перемещают курсор, Enter отмечает границу.",
              )}
            </p>
            <p>
              {t(
                "HH / LH label higher and lower highs. HL / LL compare lows. BOS marks a close through a confirmed pivot. AutoCharts fixes levels at the archive cutoff. A pivot needs three later closes. These annotations are retrospective.",
                "HH и LH сравнивают максимумы, HL и LL — минимумы. BOS отмечает пробой подтверждённого экстремума. AutoCharts фиксирует уровни на конец выборки. Для подтверждения нужны три последующие свечи. Разметка ретроспективная.",
              )}
            </p>
            <Action href="/academy/evidence">{t("Methodology", "Методика")}</Action>
          </Modal>
        )}
      </Scene>
      <CaseDesk range={range} setRange={setRange} />
      <Intelligence />
      <Evidence />
      <Decisions step={step} advance={advance} />
      <World step={step} />
    </>
  );
}
