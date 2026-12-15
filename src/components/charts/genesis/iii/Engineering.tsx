import {CandleFacts} from "@/components/research/evidence";
import {VetoInstall} from "../../veto-install";
import { lazy, useState, useEffect } from "react";
import { ChevronRight, ArrowUpRight } from "lucide-react";
import { VetoHelixOriginalMark } from "../../veto-helix-original-mark";
import { archivedHelixComparison } from "@/domain/veto-helix-backtest-archive";
import { Scene, Choices, Action, Modal, Deferred, Logo } from "./shared";
import { price, clock, useG, source, pct, historical } from "./context";
import { archive, initial, change } from "./archive";
import { replay, variants, studyRows, feeBps, size } from "./study";
const Plot = lazy(() => import("./Plot"));

function Helix() {
  const { t } = useG();
  return (
    <section data-scene="09" className="g-scene g-helix" id="veto-helix">
      <div className="g-wrap">
        <div className="g-kicker">
          <span>09</span>
          {t("Private quantitative intelligence", "Закрытая платформа количественного анализа")}
        </div>
        <h2>HELIX</h2>
        <div className="g-machine" aria-hidden>
          <svg viewBox="0 0 800 800" className="g-rotor">
            <defs>
              <linearGradient id="g-metal" x1="0" x2="1" y1="0" y2="1">
                {[
                  "#17181c",
                  "#f0f1f4",
                  "#515258",
                  "#141519",
                  "#57595f",
                  "#111214",
                  "#92949b",
                  "#292a30",
                  "#eceef2",
                  "#17181a",
                ].map((s, i) => (
                  <stop offset={i / 9} stopColor={s} key={i} />
                ))}
              </linearGradient>
            </defs>
            <g fill="none" stroke="url(#g-metal)">
              {[375, 365, 356, 333, 314, 309, 289, 272, 267, 257, 230, 218].map((r, i) => (
                <circle
                  key={r}
                  r={r}
                  strokeWidth={[1, 3, 7, 30, 1, 4, 18, 1, 3, 12, 25, 2][i]}
                  cx="400"
                  cy="400"
                  strokeDasharray={
                    i === 3 ? "4 4" : i === 6 ? "140 11" : i === 10 ? "1 2" : undefined
                  }
                />
              ))}
              {Array.from({ length: 70 }, (_, i) => (
                <path
                  key={i}
                  d="M400 42V59"
                  strokeWidth={i % 7 === 0 ? 4 : 1}
                  transform={"rotate(" + (i * 360) / 70 + " 400 400)"}
                />
              ))}
              <circle
                cx="400"
                cy="400"
                r="301"
                stroke="#842138"
                strokeWidth="4"
                strokeDasharray="100 300 34 82"
              />
            </g>
          </svg>
          <VetoHelixOriginalMark />
        </div>
        <h3>{t("Engineer your edge.", "Создайте собственную стратегию.")}</h3>
        <p>
          {t(
            "Quantitative research. Strategy engineering. Rigorous validation.",
            "Количественные исследования. Разработка стратегий. Строгая проверка.",
          )}
        </p>
        <div className="g-actions">
          <Action primary href="/helix-private?view=explore">
            {t("Explore HELIX", "Изучить HELIX")}
          </Action>
          <Action href="#private-access">{t("Private Access", "Условия доступа")}</Action>
        </div>
      </div>
    </section>
  );
}

function Foundry() {
  const { t } = useG();
  const [view, switchTo] = useState(0),
    [revision, choose] = useState(1),
    [stage, move] = useState(0);
  const [passport, inspect] = useState(false);
  const [log, read] = useState(false);
  const { lookback, label } = variants[revision]!;
  const idea = t(
    "If the last close exceeds the close " +
      lookback +
      " bars earlier, enter at the next open. Exit one bar later.",
    "Если цена закрытия выше, чем " +
      lookback +
      " свечей назад, войти на следующем открытии. Выйти через одну свечу.",
  );
  const dates = clock(studyRows[0]!.openTime - 1) + " — " + clock(studyRows.at(-1)!.closeTime);
  const rules = [
    ["BTC-PERP · Hyperliquid", "4H · " + studyRows.length + " " + t("bars", "свечей")],
    [t("Position size", "Размер позиции"), size * 100 + "% · " + t("long only", "только лонг")],
    [
      t("Risk limit", "Ограничение риска"),
      t("One position · no leverage", "Одна позиция · без плеча"),
    ],
    [t("Fees per side", "Комиссия за сторону"), feeBps + t(" bps", " б. п.")],
  ];
  const metrics = replay(lookback),
    comparison = replay(lookback, true);
  const titles = [
    t("Backtest", "Бэктест"),
    t("Validation", "Валидация"),
    t("Paper", "Симуляция"),
    t("Risk Gate", "Контроль риска"),
  ];
  const steps = [
    t("Compare net results", "Сравнение результатов"),
    t("Separate discovery from testing", "Отделите поиск от проверки"),
    t("Simulated fills only", "Только модельные сделки"),
    t("Live access withheld", "Реальная торговля закрыта"),
  ];
  const notes = [
    t(
      "Both rules start at $10,000. The benchmark enters every eligible bar. Drawdown uses closed positions. Fees are illustrative. Funding, slippage and liquidity are excluded.",
      "Стартовый капитал обеих моделей — $10 000. Эталон входит на каждой доступной свече. Просадка по закрытым позициям. Комиссии условные, без финансирования, проскальзывания и ликвидности.",
    ),
    t(
      "Withhold an independent period. In walk-forward tests, train on earlier blocks and evaluate only on the next block. Stress costs and vary the lookback. This short archive has no untouched holdout. Validation is pending.",
      "Оставьте независимый период. В скользящей проверке обучайте модель на прошлых данных, оценивайте на следующем отрезке. Меняйте издержки и окно. В этом коротком архиве нет нетронутой выборки. Валидация не пройдена.",
    ),
    t(
      "Inspect the first modelled fill below. Paper isolates virtual funds and simulated orders. No paper account or order is created by this replay.",
      "Ниже первая модельная сделка. В режиме Paper используются виртуальные средства. Пример не создаёт счёт и не отправляет заявки.",
    ),
    t(
      "An independent check covers risk limits, account access and approval of the exact strategy version. The Execution Ledger records decisions and outcomes. Live execution requires separate permission.",
      "Отдельная проверка охватывает лимиты риска, права счёта и версию стратегии. Журнал исполнения хранит решения и результаты. Реальные сделки требуют отдельного разрешения.",
    ),
  ];
  const active = metrics.log[0];
  return (
    <>
      <Scene
        id="foundry"
        num="10"
        kicker="Strategy Foundry"
        title={t("From an idea to an engineered strategy.", "От идеи до формальной стратегии.")}
      >
        <div className="g-panel g-foundry">
          <div className="g-row">
            <Choices
              name="Foundry"
              items={[
                t("AI Builder", "ИИ-конструктор"),
                t("Visual Builder", "Схема"),
                t("Code", "Код"),
              ]}
              value={view}
              select={switchTo}
            />
            <Choices
              name={t("Versions", "Версии")}
              items={variants.map((v) => v.label)}
              value={revision}
              select={choose}
            />
          </div>
          <div className="g-split">
            <div className="g-reading" key={view + label}>
              <div className="g-eyebrow">
                HELIX / BTC · {t("Historical example", "Архивный пример")} · {label}
              </div>
              {view === 0 ? (
                <>
                  <h3>{t("Does momentum persist?", "Сохраняется ли импульс?")}</h3>
                  <p>{idea}</p>
                </>
              ) : view === 1 ? (
                <div className="g-flow">
                  {[
                    "C[t] > C[t − " + lookback + "]",
                    t("Enter · open +1", "Вход · открытие +1"),
                    t("Exit · open +2", "Выход · открытие +2"),
                  ].map((text, i) => (
                    <b key={i}>{text}</b>
                  ))}
                </div>
              ) : (
                <pre>{`if close[t] > close[t - ${lookback}]:
    units = capital * ${size} / open[t+1]
    enter(open[t+1], units)
    exit(open[t+2], units)
fee_per_side = ${feeBps} / 10000`}</pre>
              )}
            </div>
            <dl className="g-facts">
              {rules.map(([a, b]) => (
                <div key={a}>
                  <dt>{a}</dt>
                  <dd>{b}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="g-actions">
            <Action href="#validation">{t("View Strategy", "Проверить стратегию")}</Action>
            <Action plain onClick={() => inspect(true)}>
              {t("Inspect Passport", "Паспорт исследования")}
            </Action>
            <Action plain href="/helix-private?view=explore#vh246-process">
              {t("Explore Foundry", "Процесс HELIX")}
            </Action>
          </div>
        </div>
        {passport && (
          <Modal
            title={t("Research Passport", "Паспорт исследования")}
            close={() => inspect(false)}
          >
            <strong>BTC-PERP · 4H / {label}</strong>
            <p>{dates}</p>
            <p>{idea}</p>
            <p>
              {t(
                "First decision on bar 7. Reinvest at 10% of current equity. 5 bps on entry and exit. Historical exercise only. No validation or execution approval.",
                "Первое решение на седьмой свече. Размер позиции — 10% текущего капитала. Вход и выход по 5 б. п. Учебный пример без валидации и допуска к исполнению.",
              )}
            </p>
            <Action href={source}>Hyperliquid</Action>
          </Modal>
        )}
      </Scene>
      <Scene
        id="validation"
        num="11"
        kicker={t("The science of execution", "От проверки к исполнению")}
        title={t("Research. Validate. Simulate.", "Изучайте. Проверяйте. Моделируйте.")}
      >
        <div className="g-stages">
          {titles.map((s, i) => (
            <button key={s} aria-pressed={i === stage} onClick={() => move(i)}>
              0{i + 1} <strong>{s}</strong>
              <ChevronRight size={18} />
            </button>
          ))}
        </div>
        <div className="g-split g-validation" key={stage}>
          <div className="g-reading">
            <div className="g-eyebrow">BTC-PERP / {label} · 4H</div>
            <h3>{steps[stage]}</h3>
            <p>{notes[stage]}</p>
          </div>
          {stage === 0 ? (
            <table>
              <thead>
                <tr>
                  <th>USD</th>
                  <th>{t("Model", "Модель")}</th>
                  <th>{t("Benchmark", "Эталон")}</th>
                </tr>
              </thead>
              <tbody>
                {[
                  t("Net P&L", "Итог"),
                  t("Fees", "Комиссии"),
                  t("Drawdown", "Просадка"),
                  t("Trades", "Сделки"),
                ].map((s, i) => (
                  <tr key={s}>
                    <th>{s}</th>
                    {[metrics, comparison].map((r, j) => (
                      <td key={j}>
                        {
                          [
                            r.net.toFixed(2),
                            r.fees.toFixed(2),
                            r.drawdown.toFixed(2) + "%",
                            r.log.length,
                          ][i]
                        }
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : stage === 1 ? (
            <div className="g-folds" aria-label="Walk-forward">
              {[0, 1, 2].map((i) => (
                <div style={{ marginLeft: i * 13 + "%" }} key={i}>
                  <b>{t("Train", "Обучение")}</b>
                  <span>{t("Test", "Тест")}</span>
                </div>
              ))}
            </div>
          ) : stage === 2 && active ? (
            <div className="g-panel">
              {clock(active.at)}
              <h3>
                {price(active.entry)} → {price(active.exit)}
              </h3>
              <small>
                {t("Net after fees", "После комиссий")} · {active.pnl.toFixed(2)} USD
              </small>
            </div>
          ) : (
            <div className="g-panel">
              <b>{t("Independent authorization required", "Требуется отдельный допуск")}</b>
              <p>Private Execution · {t("by request", "по запросу")}</p>
            </div>
          )}
        </div>
        <div className="g-actions">
          {[
            t("Explore Backtest", "Открыть бэктест"),
            t("Inspect Validation", "Проверка модели"),
            t("View Paper Environment", "Симуляция"),
            t("Learn About Risk", "Контроль риска"),
          ].map((s, i) => (
            <Action
              key={s}
              plain
              onClick={() => {
                move(i);
                if (!i) read(true);
              }}
            >
              {s}
            </Action>
          ))}
        </div>
        {log && (
          <Modal title={t("Backtest ledger", "Журнал бэктеста")} close={() => read(false)}>
            <small>{dates}</small>
            <table>
              <thead>
                <tr>
                  <th>{t("Signal", "Сигнал")}</th>
                  <th>{t("Entry", "Вход")}</th>
                  <th>{t("Exit", "Выход")}</th>
                  <th>P&L</th>
                </tr>
              </thead>
              <tbody>
                {metrics.log.map((d) => (
                  <tr key={d.at}>
                    <td>{clock(d.at)}</td>
                    <td>{d.entry}</td>
                    <td>{d.exit}</td>
                    <td>{d.pnl.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Modal>
        )}
      </Scene>
    </>
  );
}

function Architecture() {
  const { t } = useG();
  const [index, set] = useState(2);
  useEffect(() => {
    const go = () => {
      if (location.hash === "#sentinel") set(4);
      if (location.hash === "#core") set(2);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  const tech = [
    [
      "Data Engine",
      t(
        "Normalizes instrument, venue and interval before AutoCharts reads closed candles.",
        "Сопоставляет инструмент, биржу и интервал перед анализом закрытых свечей AutoCharts.",
      ),
    ],
    [
      "Evidence Engine",
      t(
        "Binds each observation to its timestamp and venue. CoPilot can then return to the exact candle.",
        "Связывает наблюдение со временем и площадкой. CoPilot может вернуться к исходной свече.",
      ),
    ],
    [
      "CORE",
      t(
        "Connects observations, evidence and decision rules. Follow the same BTC close from Terminal into CoPilot.",
        "Объединяет наблюдения, данные и правила решений. Одно закрытие BTC можно проследить от терминала до CoPilot.",
      ),
    ],
    [
      "Native Financial Intelligence",
      t(
        "Builds a financial explanation from available context and explicitly flags missing evidence. Access depends on the workspace.",
        "Формирует объяснение по доступным данным и отмечает пробелы. Доступ зависит от рабочего пространства.",
      ),
    ],
    [
      "SENTINEL",
      t(
        "Checks liquidity context and gaps before a risk observation reaches ATLAS. Incomplete coverage limits the conclusion.",
        "Проверяет данные о ликвидности и пробелы перед передачей наблюдения в ATLAS. Неполные данные ограничивают вывод.",
      ),
    ],
    [
      "Research Engine",
      t(
        "Separates model development from evaluation. HELIX records assumptions and the limits of each experiment.",
        "Разделяет разработку модели и оценку. HELIX фиксирует допущения и границы эксперимента.",
      ),
    ],
  ];
  return (
    <Scene
      id="core"
      num="12"
      style="g-core"
      kicker={t("Built differently", "Архитектура VETO")}
      title={t("Intelligence is engineered.", "Как устроена аналитика.")}
    >
      <div className="g-split" id="sentinel">
        <div className="g-stack" aria-hidden>
          <img
            src="/assets/genesis/instrument.webp"
            loading="lazy"
            width="990"
            height="1238"
            alt=""
          />
          {tech.map(([name], i) => (
            <i key={name} data-active={i === index} style={{ top: 20 + i * 10 + "%" }} />
          ))}
        </div>
        <div>
          <div className="g-list">
            {tech.map(([name], i) => (
              <button key={name} aria-pressed={index === i} onClick={() => set(i)}>
                0{i + 1}
                <strong>{name}</strong>
                <ArrowUpRight size={17} />
              </button>
            ))}
          </div>
          <div className="g-reading" key={index}>
            <small>
              {index <= 2
                ? t("Demonstrated here", "Показано на странице")
                : index === 5
                  ? t("Research prototype", "Исследовательский прототип")
                  : t("Limited coverage", "Ограниченное покрытие")}
            </small>
            <p>{tech[index]![1]}</p>
          </div>
        </div>
      </div>
      <div className="g-actions">
        <Action href="/system-status">{t("Explore Technology", "Статус источников")}</Action>
        <Action plain href="#core" onClick={() => set(2)}>
          {t("Discover CORE", "Изучить CORE")}
        </Action>
        <Action plain href="#sentinel" onClick={() => set(4)}>
          {t("Learn About SENTINEL", "О SENTINEL")}
        </Action>
      </div>
    </Scene>
  );
}

function Research() {
  const { t } = useG();
  const [symbol, select] = useState(1),
    [cost, adjust] = useState(0);
  const [future, choose] = useState(0);
  const asset = symbol ? "ETHUSDT" : "BTCUSDT";
  const report = archivedHelixComparison(asset, cost ? 50 : 20)![1]!;
  const directions = [
    [
      "Institutional Intelligence",
      t("Planned", "Планируется"),
      t(
        "Shared research review with separate approval roles.",
        "Совместная проверка исследований с разделением полномочий.",
      ),
    ],
    [
      "Financial Knowledge Graph",
      t("Research", "Исследование"),
      t(
        "Connect issuers, disclosures and market events through dated evidence.",
        "Связи между эмитентами, отчётностью и событиями с привязкой ко времени.",
      ),
    ],
    [
      "HELIX Evolution",
      t("Research", "Исследование"),
      t(
        "Test strategy revisions under shifting market regimes.",
        "Проверка версий стратегии при смене режима рынка.",
      ),
    ],
    [
      "Autonomous Research",
      t("Research", "Исследование"),
      t(
        "Explore repeatable research tasks with human review.",
        "Автоматизация повторяемых исследований под контролем человека.",
      ),
    ],
    [
      "Quantum Research",
      t("Research", "Исследование"),
      t(
        "Study optimization problems. No quantum hardware or verified quantum advantage is offered.",
        "Изучение задач оптимизации. Доступ к квантовым вычислениям и подтверждённое квантовое преимущество отсутствуют.",
      ),
    ],
  ];
  return (
    <>
      <Scene
        num="13"
        id="labs"
        style="g-labs"
        kicker={t("Inside the intelligence · VETO LABS", "Исследования · VETO LABS")}
        title={t("Research is never finished.", "Исследования продолжаются.")}
      >
        <div className="g-split">
          <article>
            <div className="g-eyebrow">HELIX-Q-002 / 2025 · Binance USD-M</div>
            <h3>
              {t(
                "A breakout that failed the final test.",
                "Пробой, который не прошёл финальную проверку.",
              )}
            </h3>
            <p>
              {t(
                "The ETH breakout averaged +93.04 basis points in validation and −88.65 in the final window at a 20 bp cost. A positive intermediate result did not persist.",
                "Средний результат пробоя ETH при издержках 20 б. п. сменился с +93,04 б. п. при валидации на −88,65 в финальном периоде. Промежуточный успех не повторился.",
              )}
            </p>
            <details>
              <summary>{t("Read Research", "Прочитать исследование")}</summary>
              <p>
                {t(
                  "The archive reports 2,190 four-hour candles and 1,095 funding observations per asset. The final period covers October to December. These are means per observation, not portfolio returns. Execution spreads, liquidation and capacity were excluded. Statistical significance remains untested.",
                  "На актив приходится 2 190 четырёхчасовых свечей и 1 095 наблюдений финансирования. Финал — октябрь–декабрь. Приведены средние на наблюдение. Доходность портфеля не оценивалась. Спреды, ликвидация и ёмкость исключены. Значимость не проверена.",
                )}
              </p>
            </details>
          </article>
          <figure>
            <Choices
              name={t("Asset", "Актив")}
              items={["BTCUSDT", "ETHUSDT"]}
              value={symbol}
              select={select}
            />
            <div className="g-study">
              {[report.research20, report.validation20, report.finalBps].map((n, i) => (
                <div key={i}>
                  <i
                    style={{
                      height: Math.abs(n) * 0.32 + "%",
                      top: n > 0 ? 50 - n * 0.32 + "%" : "50%",
                    }}
                  />
                  <b style={{ top: (n > 0 ? 39 - n * 0.32 : 52 - n * 0.32) + "%" }}>
                    {n.toFixed(2)}
                  </b>
                  <small>{["H1", "Q3", "Q4"][i]}</small>
                </div>
              ))}
            </div>
            <figcaption>
              {t(
                "Archive · mean per observation in basis points. Costs 20 bp, Q4 adjustable.",
                "Архив · среднее на наблюдение в б. п. Издержки 20 б. п., в IV квартале можно изменить.",
              )}
            </figcaption>
            <Choices
              name={t("Q4 costs", "Издержки IV квартала")}
              items={["Q4 · 20", "Q4 · 50"]}
              value={cost}
              select={adjust}
            />
          </figure>
        </div>
        <div className="g-actions">
          <Action href="/academy/discovery">{t("Explore LABS", "Изучить методы отбора")}</Action>
          <Action plain href="/academy/falsification">
            {t("View Methodology", "Проверка устойчивости")}
          </Action>
        </div>
      </Scene>
      <Scene
        num="14"
        id="next"
        style="g-next"
        kicker="VETO NEXT"
        title={t("Beyond what exists today.", "За горизонтом сегодняшнего дня.")}
      >
        <div className="g-split">
          <div className="g-list">
            {directions.map(([name, status], i) => (
              <button key={name} aria-pressed={future === i} onClick={() => choose(i)}>
                <strong>{name}</strong>
                <small>{status}</small>
              </button>
            ))}
          </div>
          <div className="g-orbit" key={future}>
            <svg viewBox="0 0 470 335" aria-hidden>
              {Array.from({ length: 39 }, (_, i) => (
                <rect
                  key={i}
                  x={38 + i * 4}
                  y={32 + i * 3}
                  width={385 - i * 8}
                  height={260 - i * 6}
                  rx={2 + future * 9}
                  fill="none"
                  stroke={i === future * 6 + 3 ? "#a33049" : "#a6a9b4"}
                  opacity={i === future * 6 + 3 ? 1 : 0.5}
                  strokeWidth={i === future * 6 + 3 ? 2 : 0.7}
                  transform={"rotate(" + i * (1.4 + future * 0.6) + " 230 165)"}
                />
              ))}
            </svg>
            <p>{directions[future]![2]}</p>
          </div>
        </div>
        <details>
          <summary>{t("Explore Roadmap", "Планы развития")}</summary>
          <p>
            {t(
              "Planned work has no release date. Research can end without a product release. New capabilities must pass evaluation of data quality, reproducibility and risk.",
              "Сроки запланированных работ не определены. Исследование может завершиться без выпуска продукта. Новые возможности требуют проверки данных, воспроизводимости и рисков.",
            )}
          </p>
        </details>
      </Scene>
    </>
  );
}

function Devices() {
  const { t, ru } = useG();
  const [device, choose] = useState(0),
    [mode, switchTo] = useState(0),
    [range, pick] = useState<[number, number]>([initial, initial]);
  const views = [
    [t("Terminal", "Терминал"), t("AI Research", "ИИ-анализ")],
    [t("Chart", "График"), "VETO AI", "CoPilot"],
    [t("Chart + CoPilot", "График + CoPilot"), t("Dual Chart", "Два графика")],
    [t("Research Workspace", "Исследования")],
    [t("Chart", "График"), "VETO AI", "CoPilot"],
    [t("Install VETO", "Установка VETO")],
  ];
  const c = archive[range[1]]!;
  const changeDevice = (i: number) => {
    choose(i);
    switchTo(0);
  };
  const answer = (
    <article className="g-answer">
      <Logo />
      <small>
        {mode === 2 || device === 2 ? "CoPilot" : "VETO AI"} · {t("Archive", "Архив")}
      </small>
      <h3>BTC · {price(c.close)}</h3>
      <p>{clock(c.closeTime)} · 4H</p>
      <p>
        {t("Open to close", "От открытия до закрытия")} · {pct(change(c.open, c.close))}.{" "}
        {t("Volume", "Объём")} · {price(c.volume)} BTC.
      </p>
      <CandleFacts bar={c} ru={ru}/>
      {device===5&&<VetoInstall ru={ru}/>}
      <Action plain href={historical(c.closeTime)}>
        {t("Open candle", "К свече")}
      </Action>
    </article>
  );
  return (
    <Scene
      num="15"
      id="everywhere"
      kicker={t("Intelligence everywhere", "На любом экране")}
      title={t("Your markets. Without boundaries.", "Ваши рынки. Без границ.")}
    >
      <div className="g-row">
        <Choices
          name={t("Device", "Устройство")}
          items={[
            t("Desktop", "Компьютер"),
            "Android",
            "Fold",
            t("Tablet", "Планшет"),
            "iPhone",
            "PWA",
          ]}
          value={device}
          select={changeDevice}
        />
        {device !== 3 && device !== 5 && (
          <Choices
            name={t("Workspace", "Режим")}
            items={views[device]!}
            value={mode}
            select={switchTo}
          />
        )}
      </div>
      <div className="g-device" data-device={device===4?1:device===5?3:device}>
        {(mode === 0 || (device >= 2 && device!==4)) && (
          <Deferred label="BTC">
            <Plot mode="device" range={range} setRange={pick} />
          </Deferred>
        )}
        {device === 2 && mode === 1 ? (
          <Deferred label="BTC · 1D">
            <Plot mode="daily" />
          </Deferred>
        ) : (
          ((device >= 2 && device!==4) || mode !== 0) && answer
        )}
      </div>
      <div className="g-actions">
        <Action onClick={() => changeDevice(1)}>{t("Explore Mobile", "На смартфоне")}</Action>
        <Action onClick={() => changeDevice(2)}>
          {t("Try Fold Experience", "Попробовать Fold")}
        </Action>
        <Action plain href={historical(c.closeTime)}>
          {t("Launch VETO", "Открыть VETO")}
        </Action>
      </div>
    </Scene>
  );
}
export function Engineering() {
  return (
    <>
      <Helix />
      <Foundry />
      <Architecture />
      <Research />
      <Devices />
    </>
  );
}
