import { useState } from "react";
import { VetoHelixOriginalMark } from "../../veto-helix-original-mark";
import { Scene, Action, Choices, Logo, Modal } from "./shared";
import { useG } from "./context";

function FAQ() {
  const { t } = useG();
  const questions = [
    [
      t("What is VETO?", "Что такое VETO?"),
      t(
        "VETO is a financial intelligence operating system. Terminal, VETO AI, ATLAS and HELIX Private connect charting, financial analysis, global observation and quantitative research.",
        "VETO — операционная система финансового анализа. Terminal, VETO AI, ATLAS и HELIX Private объединяют графики, аналитику, наблюдение за мировыми событиями и количественные исследования.",
      ),
    ],
    [
      t(
        "How is VETO different from traditional charting platforms?",
        "Чем VETO отличается от обычных графиков?",
      ),
      t(
        "Select a candle or a range, examine its evidence with CoPilot and test a decision rule against subsequent closes.",
        "Вы можете выделить участок, разобрать его с CoPilot и проверить условие на последующих закрытиях свечей.",
      ),
    ],
    [
      t("Which financial markets are supported?", "Какие рынки доступны?"),
      t(
        "Terminal focuses on digital assets. Global research also covers selected currencies, macroeconomic releases and public company filings. Coverage and delays depend on each source.",
        "Основной рынок терминала — цифровые активы. В обзорах также доступны отдельные валюты, макроэкономические публикации и отчётность компаний. Охват и задержки зависят от источника.",
      ),
    ],
    [
      t("Can I use VETO for free?", "Можно ли пользоваться VETO бесплатно?"),
      t(
        "Yes. The public charts and these historical examples are available without a subscription. Personal tools may require sign-in.",
        "Да. Открытые графики и исторические примеры доступны без подписки. Личные инструменты могут потребовать входа.",
      ),
    ],
    [
      t("What is HELIX Private?", "Что такое HELIX Private?"),
      t(
        "A private quantitative research environment for developing rules, studying costs and validating strategies. Access is by request.",
        "Закрытая среда количественного анализа для разработки правил, оценки издержек и проверки стратегий. Доступ по запросу.",
      ),
    ],
    [
      t("Does HELIX provide live trading access?", "Даёт ли HELIX доступ к реальной торговле?"),
      t(
        "No automatic access. Private Execution requires separate approval, account permissions and independent risk checks.",
        "Автоматического доступа нет. Для Private Execution требуются отдельное согласование, права счёта и независимая проверка риска.",
      ),
    ],
    [
      t("Can I use VETO on mobile devices?", "Доступен ли VETO на мобильных устройствах?"),
      t(
        "Use your mobile browser. Layout and feature availability vary by screen and workspace.",
        "Да, в мобильном браузере. Компоновка и набор функций зависят от экрана и выбранного продукта.",
      ),
    ],
    [
      t("Does VETO guarantee investment returns?", "Гарантирует ли VETO доходность?"),
      t(
        "No. You can lose capital. Historical results and simulations cannot guarantee future performance.",
        "Нет. Возможна потеря капитала. Исторические результаты и моделирование не гарантируют будущей доходности.",
      ),
    ],
    [
      t("Where does market data come from?", "Откуда берутся рыночные данные?"),
      t(
        "This walkthrough uses archived Hyperliquid perpetual candles. The HELIX Q-002 study uses Binance USD-M. The Fed and SEC publish the documents cited here.",
        "В разборе рынка использованы архивные свечи Hyperliquid, в исследовании HELIX Q-002 — Binance USD-M. Документы опубликованы ФРС и SEC.",
      ),
    ],
    [
      t(
        "How are financial research and AI answers verified?",
        "Как проверить исследования и ответы ИИ?",
      ),
      t(
        "Check the source, timestamp, calculation and assumptions. Separate observed facts from interpretations. AI can make mistakes and some claims may lack evidence.",
        "Сверьте источник, время, расчёт и допущения. Отделяйте наблюдения от интерпретаций. ИИ может ошибаться, а часть выводов может не иметь подтверждения.",
      ),
    ],
  ];
  return (
    <section className="g-wrap g-faq" id="faq">
      <h2>{t("Questions, answered.", "Вопросы и ответы.")}</h2>
      <div>
        {questions.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
function Footer() {
  const { t, url } = useG();
  const groups = [
    [
      t("Products", "Продукты"),
      [
        ["Terminal", "/veto-charts"],
        ["VETO AI", "/veto-ai"],
        ["ATLAS", "/eye-lite"],
        ["HELIX", "/helix-private?view=explore"],
      ],
    ],
    [
      t("Technology", "Технологии"),
      [
        ["CORE", "#core"],
        ["SENTINEL", "#sentinel"],
        ["LABS", "#labs"],
        ["NEXT", "#next"],
      ],
    ],
    [
      t("Resources", "Ресурсы"),
      [
        [t("Research", "Исследования"), "/academy/discovery"],
        [t("Methodology", "Методика"), "/academy/evidence"],
        [t("Learn", "Обучение"), "/academy/foundation"],
        [t("Help Center", "Помощь"), "/support"],
      ],
    ],
    [
      t("Company", "Компания"),
      [
        [t("About", "О VETO"), "#faq"],
        [t("Contact", "Связаться"), "/support?view=requests"],
        [t("Pricing", "Тарифы"), "#veto-pricing"],
        [t("Privacy", "Конфиденциальность"), "/privacy"],
        [t("Terms", "Условия"), "/terms"],
      ],
    ],
  ] as const;
  return (
    <footer className="g-wrap g-footer">
      <div>
        {groups.map(([name, links]) => (
          <div key={name}>
            <strong>{name}</strong>
            {links.map(([text, href]) => (
              <a key={href} href={url(href)}>
                {text}
              </a>
            ))}
          </div>
        ))}
      </div>
      <div className="g-row">
        <a href="#home" aria-label="VETO">
          <Logo />
        </a>
        <small>
          {t(
            "Research and simulations are for information only. Trading involves a risk of loss.",
            "Материалы и симуляции носят информационный характер. Торговля связана с риском потери капитала.",
          )}{" "}
          <a href={url("/risk-disclosure")}>{t("Risk disclosure", "Уведомление о рисках")} ↗</a>
        </small>
      </div>
    </footer>
  );
}

export function Membership() {
  const { t, join, signed, url, loginOnly } = useG();
  const [plan, choose] = useState(2),
    [details, read] = useState<number | null>(null);
  const plans = [
    [
      "FREE",
      0,
      t("Discover financial intelligence.", "Знакомство с аналитикой."),
      t("Public charts and market context", "Открытые графики и контекст"),
      t("Historical examples", "Исторические примеры"),
      signed
        ? t("Open Today", "Открыть Today")
        : loginOnly
          ? t("Sign in", "Войти")
          : t("Start Free", "Начать бесплатно"),
    ],
    [
      "PLUS",
      19,
      t("Daily personal analysis.", "Ежедневная аналитика."),
      t("Decision cards and journal", "Решения и журнал"),
      t("Risk budget and basic alerts", "Бюджет риска и уведомления"),
      t("Explore Plus", "Узнать о Plus"),
    ],
    [
      "PRO",
      49,
      t("Professional Terminal.", "Профессиональный терминал."),
      "CoPilot · Decision Intelligence",
      t("Strategy Lab and hypothesis testing", "Лаборатория стратегий и проверка гипотез"),
      t("Explore Pro", "Узнать о Pro"),
    ],
    [
      "RESEARCH",
      149,
      t("In-depth financial research.", "Углублённые исследования."),
      t("Extended research workflows", "Расширенный анализ"),
      t("Access by request", "Доступ по запросу"),
      t("Explore Research", "Узнать о Research"),
    ],
  ] as const;
  const month = t("/ month", "/ мес.");
  const active = details === null ? null : plans[details];
  const login = signed ? "/account" : "/login";
  return (
    <>
      <Scene
        num="16"
        id="veto-pricing"
        kicker={t("Membership", "Подписка")}
        title={t("Choose your perspective.", "Выберите свой уровень.")}
      >
        <Choices
          name={t("Membership", "Тариф")}
          items={plans.map((p) => p[0])}
          value={plan}
          select={choose}
        />
        <div className="g-plans">
          {plans.map(([name, price, caption, a, b, button], i) => (
            <article key={name} data-current={i === plan} data-pro={i === 2}>
              <strong>{name}</strong>
              <div className="g-price">
                ${price}
                <small>{month}</small>
              </div>
              <p>{caption}</p>
              <ul>
                <li>{a}</li>
                <li>{b}</li>
              </ul>
              {i === 0 ? (
                <Action href={join()}>{button}</Action>
              ) : (
                <Action primary={i === 2} onClick={() => read(i)}>
                  {button}
                </Action>
              )}
            </article>
          ))}
        </div>
        <div className="g-private" id="private-access">
          <VetoHelixOriginalMark />
          <div>
            <strong>HELIX PRIVATE</strong>
            <div className="g-price">
              $499<small>{month}</small>
            </div>
            <p>
              {t(
                "Includes Research, quantitative analysis and strategy engineering. Private Execution requires a separate agreement. Membership never authorizes live trades.",
                "Включает Research, количественный анализ и разработку стратегий. Private Execution требует отдельного соглашения. Подписка не даёт разрешения на реальные сделки.",
              )}
            </p>
          </div>
          <div>
            <Action href="/helix-private?view=explore">
              {t("Explore HELIX", "Изучить HELIX")}
            </Action>
            <Action plain href="/support?view=requests">
              {t("Request access", "Запросить доступ")}
            </Action>
          </div>
        </div>
        <small>
          {t(
            "Genesis III membership preview. Access depends on server approval. No payments are taken here.",
            "Предварительные условия Genesis III. Доступ подтверждается на сервере. Оплата здесь не принимается.",
          )}
        </small>
        <details>
          <summary>{t("Compare All Plans", "Сравнить все тарифы")}</summary>
          {plans.map(([name, p, cap, a, b]) => (
            <div className="g-compare" key={name}>
              <b>
                {name} · ${p}
              </b>
              <span>
                {cap} {a} · {b}
              </span>
            </div>
          ))}
          <div className="g-compare">
            <b>HELIX · $499</b>
            <span>
              {t(
                "Research plus quantitative strategy engineering. By request.",
                "Research и количественная разработка стратегий. По запросу.",
              )}
            </span>
          </div>
        </details>
        {active && (
          <Modal title={active[0] + " · $" + active[1] + " " + month} close={() => read(null)}>
            <h3>{active[2]}</h3>
            <p>
              {active[3]} · {active[4]}
            </p>
            <p>
              {t(
                "Contact support to confirm availability and limits for this plan. Registration alone does not activate a subscription.",
                "Уточните в поддержке доступность и лимиты выбранного тарифа. Регистрация не активирует подписку.",
              )}
            </p>
            <div className="g-actions">
              <Action primary href="/support?view=requests">
                {t("Request access", "Запросить доступ")}
              </Action>
              <Action plain href={join("/account?view=membership")}>
                {t("My membership", "Моя подписка")}
              </Action>
            </div>
          </Modal>
        )}
      </Scene>
      <FAQ />
      <section data-scene="17" id="enter" className="g-final">
        <div className="g-wrap">
          <div className="g-monument">
            <Logo />
          </div>
          <h2>{t("The next decision is yours.", "Следующее решение за вами.")}</h2>
          <p>
            {t(
              "A different way to understand the financial world.",
              "Новый взгляд на мир финансов.",
            )}
            <br />
            {t("Every decision needs evidence.", "Каждое решение требует доказательств.")}
          </p>
          <div className="g-actions">
            <Action primary href={join()}>
              {t("Enter VETO", "Войти в VETO")}
            </Action>
            <a href={url(login)}>
              {signed
                ? t("Open account", "Открыть кабинет")
                : t("Already a member? Sign in", "Уже есть аккаунт? Войти")}
            </a>
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}
