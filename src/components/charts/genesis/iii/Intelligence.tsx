import { useState, useRef } from "react";
import { ArrowUpRight, ArrowUp, Plus } from "lucide-react";
import { VetoMark } from "@/components/shared/logo";
import { Scene, Action, Choices } from "./shared";
import { ai, source, useG, clock, price, pct, historical } from "./context";
import { archive, initial, change, lowLevel } from "./archive";

const fed = "https://www.federalreserve.gov/newsevents/pressreleases/monetary20240918a.htm";
const sec = "https://www.sec.gov/Archives/edgar/data/320193/000032019324000123/aapl-20240928.htm";
const gold = "https://www.gold.org/goldhub/data/how-much-gold";
const bitcoin = "https://bitcoin.org/en/faq";
const calendar = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm";

export function Pulse({ state }: { state: string }) {
  return (
    <div className="g-pulse" aria-hidden data-state={state}>
      <svg viewBox="0 0 520 320">
        <g transform="translate(260 160)">
          {Array.from({ length: 64 }, (_, i) => (
            <ellipse
              key={i}
              rx={136 + 28 * Math.sin(i * 0.1)}
              ry={80 + 15 * Math.cos(i * 0.15)}
              fill="none"
              stroke={i === 8 ? "#94304a" : "#d9deea"}
              strokeWidth={i === 8 ? 2 : 0.6}
              opacity={i === 8 ? 1 : 0.13 + i * 0.005}
              transform={"rotate(" + i * 2.82 + ")"}
            />
          ))}
        </g>
      </svg>
      <VetoMark />
    </div>
  );
}

export function Intelligence() {
  const { t } = useG();
  const [q, type] = useState("");
  const [reply, show] = useState<number | null>(null);
  const [expanded, expand] = useState(false);
  const [focused, focus] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const examples = [
    t("Understand today's markets", "Что сегодня происходит на рынках?"),
    t("Compare Bitcoin and Gold", "Сравнить биткоин и золото"),
    t("Research a public company", "Изучить публичную компанию"),
    t("Challenge my market hypothesis", "Проверить мою гипотезу"),
  ];
  const open = (i: number) => {
    show(i);
    type(examples[i] ?? q);
    expand(false);
  };
  const match = () =>
    [
      /today|рынк|сегодня|market(s)?$|btc|обзор/i,
      /gold|золот|compar|сравн/i,
      /company|apple|aapl|компан/i,
      /hypoth|гипотез|support|поддержк|break|пробой/i,
    ].reduce((v, r, i) => (r.test(q) ? i : v), -1);
  const c = archive[initial]!,
    start = archive[initial - 6]!;
  const sources = [
    [[source, "Hyperliquid"]],
    [
      [bitcoin, "Bitcoin.org"],
      [gold, "World Gold Council"],
    ],
    [[sec, "SEC · 10-K · AAPL"]],
    [
      [source, "Hyperliquid"],
      ["#decisions", t("Test the rule", "Проверить условие")],
    ],
    [[fed, "FOMC · 18 Sep 2024"]],
  ];
  return (
    <Scene
      num="04"
      id="veto-ai"
      style="g-intelligence"
      kicker="VETO AI"
      title={t("Ask the financial world.", "Спросите о мире финансов.")}
      intro={t(
        "One intelligence. An entire financial universe.",
        "Единая система анализа. Весь финансовый мир.",
      )}
    >
      <Pulse
        state={
          expanded
            ? "evidence"
            : focused
              ? "thinking"
              : reply === null
                ? "idle"
                : reply === 2
                  ? "research"
                  : "response"
        }
      />
      <form
        className="g-composer"
        onSubmit={(e) => {
          e.preventDefault();
          open(match());
        }}
      >
        <input
          ref={input}
          value={q}
          maxLength={200}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          onChange={(e) => type(e.target.value)}
          placeholder={t("What would you like to understand?", "В чём вы хотите разобраться?")}
          aria-label={t("Find a historical example", "Найти исторический пример")}
        />
        <button aria-label={t("Ask VETO", "Спросить VETO")}>
          <ArrowUp />
        </button>
      </form>
      <small>
        {t(
          "Historical demo · Search four prepared examples. Your question stays on this device.",
          "Историческая демонстрация · Поиск по четырём примерам. Вопрос остаётся на устройстве.",
        )}
      </small>
      <div className="g-prompts">
        {examples.map((s, i) => (
          <button key={i} aria-pressed={reply === i} onClick={() => open(i)}>
            {s} <ArrowUpRight size={14} />
          </button>
        ))}
      </div>
      {reply !== null && (
        <article key={reply} className="g-panel g-reply" role="status">
          {reply < 0 ? (
            <p>
              {t(
                "No matching example. Choose a topic above or open VETO AI for a new question.",
                "Нет подходящего примера. Выберите тему выше или откройте VETO AI для нового вопроса.",
              )}
            </p>
          ) : (
            <>
              {reply === 0 && (
                <>
                  <h3>BTC · {clock(c.closeTime)}</h3>
                  <p>
                    {t(
                      "What changed in the last 24 hours? The perpetual moved from",
                      "Что изменилось за сутки? Цена бессрочного контракта сместилась с",
                    )}{" "}
                    {price(start.close)} {t("to", "до")} {price(c.close)} USD (
                    {pct(change(start.close, c.close))}).{" "}
                    {t(
                      "This is one venue. Check the spot market before drawing a broader conclusion.",
                      "Это данные одной биржи. Для общего вывода нужны и спотовые котировки.",
                    )}
                  </p>
                  <Action plain href="#evidence">
                    {t("Check the close", "Проверить закрытие")}
                  </Action>
                </>
              )}
              {reply === 1 && (
                <>
                  <h3>Bitcoin / {t("Gold", "Золото")}</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>{t("Property", "Свойство")}</th>
                        <th>BTC</th>
                        <th>XAU</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th>{t("Supply", "Предложение")}</th>
                        <td>{t("Protocol limit of 21 million", "Лимит протокола 21 млн")}</td>
                        <td>{t("Mine production and recycling", "Добыча и переработка")}</td>
                      </tr>
                      <tr>
                        <th>{t("Custody", "Хранение")}</th>
                        <td>{t("Keys or custodian", "Ключи или кастодиан")}</td>
                        <td>{t("Physical storage or fund", "Хранилище или фонд")}</td>
                      </tr>
                    </tbody>
                  </table>
                  <p>
                    {t(
                      "Scarcity alone cannot establish that the two assets move together.",
                      "Дефицит сам по себе не доказывает синхронное движение цен.",
                    )}
                  </p>
                </>
              )}
              {reply === 2 && (
                <>
                  <div className="g-eyebrow">Apple Inc. / 10-K · 2024</div>
                  <h3>{t("Where did sales recover?", "Когда восстановилась выручка?")}</h3>
                  <p>
                    {t(
                      "Net sales rose in fiscal 2024 after falling in 2023. They remained below fiscal 2022. This comparison excludes margins and valuation.",
                      "В 2024 финансовом году выручка выросла после снижения в 2023 году, но осталась ниже уровня 2022 года. Маржинальность и оценка компании здесь не учитываются.",
                    )}
                  </p>
                  <small>{t("Net sales · USD millions", "Выручка · млн USD")}</small>
                  {[394328, 383285, 391035].map((v, i) => (
                    <div className="g-bar" key={v}>
                      {2022 + i}
                      <i style={{ width: v / 4000 + "%" }} />
                      {price(v)}
                    </div>
                  ))}
                </>
              )}
              {reply === 3 && (
                <>
                  <h3>{t("Is support holding?", "Удержится ли поддержка?")}</h3>
                  <p>
                    {t("A close above", "Закрытие выше")} {price(lowLevel!)} USD{" "}
                    {t(
                      "is consistent with support. It does not rule out a later break. Try to disprove the thesis with two consecutive closes below the level.",
                      "согласуется с гипотезой, но не исключает дальнейшего пробоя. Проверьте, появятся ли два последовательных закрытия ниже уровня.",
                    )}
                  </p>
                </>
              )}
              <button className="g-link" aria-expanded={expanded} onClick={() => expand(!expanded)}>
                {t("View Evidence", "Показать источники")} <Plus size={16} />
              </button>
              {expanded && (
                <div className="g-actions">
                  {sources[reply]?.map(([href, text]) => (
                    <Action key={text} href={href!}>
                      {text}
                    </Action>
                  ))}
                </div>
              )}
            </>
          )}
        </article>
      )}
      <div className="g-actions">
        <Action onClick={() => open(2)}>{t("Try Deep Research", "Пример исследования")}</Action>
        <Action plain href={ai}>
          {t("Explore Intelligence", "Открыть VETO AI")}
        </Action>
      </div>
    </Scene>
  );
}

function Atlas() {
  const { t } = useG();
  const [focus, select] = useState(0);
  const nodes = [
    [
      "FOMC",
      t("A 50 bp cut", "Снижение на 50 б. п."),
      t(
        "On 18 September 2024 the FOMC lowered the target range to 4.75–5.00%. The committee cited progress on inflation and a changing balance of risks.",
        "18 сентября 2024 года ФРС снизила целевой диапазон до 4,75–5,00%. Комитет отметил замедление инфляции и изменение баланса рисков.",
      ),
    ],
    [
      "CPI",
      t("Inflation", "Инфляция"),
      t(
        "The statement describes progress toward 2% inflation. That target is distinct from a monthly CPI observation.",
        "В заявлении отмечен прогресс в движении к инфляции 2%. Это цель, а не месячное значение индекса потребительских цен.",
      ),
    ],
    [
      "UST",
      t("Treasuries", "Гособлигации США"),
      t(
        "The Fed also continued reducing its holdings of Treasuries. The statement documents that policy, without measuring the yield response.",
        "ФРС продолжила сокращать портфель казначейских бумаг. Документ описывает решение, но не измеряет изменение доходности.",
      ),
    ],
    [
      "USD",
      t("US dollar", "Доллар США"),
      t(
        "A narrower rate differential could affect demand for dollars. Test relative policy rates and exchange quotes together.",
        "Сокращение разницы ставок может влиять на спрос на доллар. Для проверки нужны ставки двух стран и валютные котировки.",
      ),
    ],
    [
      "S&P 500",
      t("Equities", "Акции"),
      t(
        "A lower discount rate could affect valuations. Comparable earnings and prior expectations are missing.",
        "Более низкая ставка дисконтирования может влиять на оценки. Нужны сопоставимые данные о прибыли и ожиданиях.",
      ),
    ],
    [
      "BTC",
      t("Bitcoin", "Биткоин"),
      t(
        "Do risk-sensitive markets react together? A single announcement cannot establish correlation or causation.",
        "Синхронна ли реакция рынков на риск? Одного события недостаточно для оценки корреляции или причинной связи.",
      ),
    ],
    [
      "AAPL",
      t("Apple", "Apple"),
      t(
        "Funding costs could change. Compare debt maturities in the 10-K before linking a policy move to company earnings.",
        "Стоимость заимствований может измениться. Сверьте сроки долга в 10-K, прежде чем связывать ставку и прибыль компании.",
      ),
    ],
  ];
  const related = [
    [1, 2, 3, 4, 5, 6],
    [0, 2],
    [0, 1, 3],
    [0, 2, 5],
    [0, 6],
    [0, 3],
    [0, 4],
  ];
  const positions = [
    [50, 50],
    [24, 17],
    [74, 18],
    [87, 50],
    [73, 82],
    [27, 82],
    [13, 50],
  ];
  return (
    <Scene
      id="atlas"
      num="07"
      style="g-atlas"
      kicker={t("ATLAS · The world in context", "ATLAS · Мир в контексте")}
      title={t("Nothing moves alone.", "Всё взаимосвязано.")}
      intro={t(
        "Discover the relationships between events, economies and financial markets.",
        "Изучайте связи между событиями, экономиками и финансовыми рынками.",
      )}
    >
      <div className="g-split">
        <div className="g-network">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {related.map((edges, i) =>
              edges
                .filter((j) => j > i)
                .map((j) => (
                  <path
                    key={i + "-" + j}
                    d={`M${positions[i]!.join(" ")} Q${(positions[i]![0]!+positions[j]![0]!)/2 + 7} ${(positions[i]![1]!+positions[j]![1]!)/2 - 6} ${positions[j]!.join(" ")}`}
                    fill="none"
                    data-signal={focus===i||focus===j}
                    strokeWidth={focus===i||focus===j ? 1.8 : 1}
                    stroke={focus === i || focus === j ? "#c7c8d0" : "#404147"}
                    strokeDasharray={j > 2 ? "5 5" : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                )),
            )}
          </svg>
          {nodes.map(([name, label], i) => (
            <button
              key={i}
              style={{ left: positions[i]![0] + "%", top: positions[i]![1] + "%" }}
              aria-label={label}
              aria-pressed={i === focus}
              data-related={related[focus]?.includes(i)}
              onClick={() => select(i)}
            >
              {name}
              {!i && <small>18.09.24</small>}
            </button>
          ))}
        </div>
        <article className="g-answer" key={focus}>
          <small>
            18.09.2024 · {focus < 3 ? t("Documented", "По документу") : t("Hypothesis", "Гипотеза")}
          </small>
          <h3>{nodes[focus]![1]}</h3>
          <p>{nodes[focus]![2]}</p>
          <small>
            {t(
              "Solid lines show policy links. Dashed lines are questions to test. No correlations estimated.",
              "Сплошные линии отражают решения ФРС, пунктир — гипотезы. Корреляция не рассчитывалась.",
            )}
          </small>
          <Action plain href={fed}>
            {t("Read Event", "Заявление ФРС")}
          </Action>
          {focus === 6 && <Action href={sec}>10-K</Action>}
          <Action onClick={() => select((focus + 1) % nodes.length)}>
            {t("Explore Connections", "Изучить связи")}
          </Action>
        </article>
      </div>
      <div className="g-actions">
        <Action href="/eye-lite">{t("Open ATLAS", "Открыть ATLAS")}</Action>
        <Action plain href={focus === 5 ? "/veto-charts?market=BTC" : "/markets"}>
          {t("Open Market", "Обзор рынка")}
        </Action>
        <Action
          plain
          href={focus === 5 ? ai : "#atlas-discussion"}
          onClick={() => {
            if (focus !== 5)
              (document.getElementById("atlas-discussion") as HTMLDetailsElement).open = true;
          }}
        >
          {t("Discuss with VETO", "Обсудить с VETO")}
        </Action>
      </div>
      <details id="atlas-discussion">
        <summary>{t("Research question", "Вопрос исследования")}</summary>
        <p>
          {nodes[focus]![1]} ·{" "}
          {t(
            "What data could separate a surprise on 18 September 2024 from a move already priced in? Compare observations before and after the release against an unaffected market.",
            "Как отделить неожиданную новость 18 сентября 2024 года от уже учтённых ожиданий? Сравните данные до и после публикации с контрольным рынком.",
          )}
        </p>
        <Action plain href="/veto-ai">
          {t("Open VETO AI", "Открыть VETO AI")}
        </Action>
      </details>
    </Scene>
  );
}

export function World({ step }: { step: number }) {
  const { t, join } = useG();
  const [topic, select] = useState(0);
  const c = archive[initial]!,
    previous = archive[initial - 6]!;
  const value = change(previous.close, c.close);
  const tabs = [
    t("Daily Brief", "Обзор дня"),
    t("What Changed", "Изменения"),
    t("Economic Calendar", "Календарь"),
    t("Opportunities", "Возможности"),
    t("Saved Decisions", "Решения"),
  ];
  const news = [
    t(
      "Bitcoin returns above $81,000 ahead of the Fed decision.",
      "Биткоин снова выше $81 000 перед решением ФРС.",
    ),
    t(
      "A recovery from the previous day’s close.",
      "Цена восстановилась относительно прошлого дня.",
    ),
    t("FOMC · 27–28 October 2026", "Заседание ФРС · 27–28 октября 2026"),
    t("Watch the next two closes near support.", "Проследите за двумя закрытиями у поддержки."),
    t("Decision journal · BTC support test", "Журнал решений · Поддержка BTC"),
  ];
  return (
    <>
      <Atlas />
      <Scene
        id="markets"
        num="08"
        kicker={t("VETO Today · Your financial world", "VETO Today · Ваш финансовый мир")}
        title={t("Start with what matters.", "Начните с главного.")}
      >
        <div className="g-today">
          <div className="g-row">
            <strong>VETO Today</strong>
            <small>
              {t("Demo · Archive", "Пример · Архив")} / {clock(c.closeTime)}
            </small>
          </div>
          <Choices name="VETO Today" items={tabs} select={select} value={topic} />
          <div className="g-split">
            <div key={topic}>
              <h3>{news[topic]}</h3>
              <p>
                {
                  [
                    t(
                      "Start with the market, then check the economic calendar. The catalyst is still an open question.",
                      "Сверьте движение рынка с календарём. Причину изменения ещё предстоит установить.",
                    ),
                    price(previous.close) + " → " + price(c.close) + " USD · " + pct(value),
                    t(
                      "Check the official calendar for meeting dates. No outcome is assumed.",
                      "Сверьте даты с официальным календарём. Итог заседания не предполагается заранее.",
                    ),
                    t(
                      "A research idea, not a trade signal. Compare volume and price before drawing conclusions.",
                      "Исследовательская идея без торгового сигнала. Сопоставьте объём и цену, прежде чем делать выводы.",
                    ),
                    t(
                      "Example only · Continue from your revealed candle at ",
                      "Пример · Продолжите проверку со свечи ",
                    ) + clock(archive[initial + step]!.closeTime),
                  ][topic]
                }
              </p>
              <Action
                plain
                href={
                  ["#copilot", historical(c.closeTime), calendar, "#decisions", "#decisions"][
                    topic
                  ]!
                }
              >
                {topic === 2
                  ? t("View calendar", "Календарь ФРС")
                  : t("Continue Research", "Продолжить анализ")}
              </Action>
            </div>
            <aside>
              <div className="g-eyebrow">
                {t("Market Pulse · Watchlist", "Пульс рынка · Наблюдения")}
              </div>
              <div className="g-row">
                <strong>BTC-PERP</strong>
                <span>{price(c.close)} USD</span>
                <b style={{ color: value >= 0 ? "#51c3a1" : "#e06d75" }}>{pct(value)}</b>
              </div>
              <svg
                viewBox="0 0 400 116"
                role="img"
                aria-label={t(
                  "Last twenty four-hour closes",
                  "Последние 20 четырёхчасовых закрытий",
                )}
              >
                <polyline
                  points={archive
                    .slice(initial - 19, initial + 1)
                    .map((c, i) => i * 21 + "," + (112 - (c.close - 79400) / 18))
                    .join(" ")}
                  fill="none"
                  stroke="#cdd0d6"
                  strokeWidth="2"
                />
              </svg>
              <small>Hyperliquid · 4H · {t("24h change", "Изменение за сутки")}</small>
            </aside>
          </div>
        </div>
        <div className="g-actions">
          <Action primary href={join()}>
            {t("Open Today", "Открыть Today")}
          </Action>
          <Action plain href="/markets">
            {t("Explore Markets", "Смотреть рынки")}
          </Action>
          <Action plain href="/veto-charts?market=BTC&interval=4h&view=changes">
            {t("Compare Assets", "Сравнить активы")}
          </Action>
          <Action plain href={ai}>
            {t("Ask VETO", "Спросить VETO")}
          </Action>
        </div>
      </Scene>
    </>
  );
}
