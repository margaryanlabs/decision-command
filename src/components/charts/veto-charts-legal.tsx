import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { CHARTS_BILLING_POLICY_REVISION, CHARTS_PAYMENT_SUPPORT, type PublishedChartsSeller } from "@/domain/veto-charts-commerce";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoLegalLinks, type VetoLegalKind } from "./veto-charts-legal-links";
import { collectChartBrowserData, removeChartBrowserData } from "@/domain/veto-charts-local-data";
import {
  clearOptionalAnalyticsHistory,
  readOptionalAnalyticsConsent,
  setOptionalAnalyticsConsent,
  type OptionalAnalyticsConsent,
} from "@/lib/product-analytics";
import "./veto-charts-legal.css";

type Copy = { en: string; ru: string };
type Section = { heading: Copy; text: Copy[] };
type LegalDocument = { title: Copy; subtitle: Copy; sections: Section[] };

const c = (en: string, ru: string): Copy => ({ en, ru });
const legal: Record<VetoLegalKind, LegalDocument> = {
  terms: {
    title: c("Terms of use", "Условия использования"),
    subtitle: c(
      "These terms concern the VETO Charts research terminal and related public VETO web features, not the separately operated ChatGPT plugin.",
      "Эти условия относятся к исследовательскому терминалу VETO Charts и связанным публичным функциям сайта VETO, но не к отдельному ChatGPT-плагину."
    ),
    sections: [
      { heading: c("1. Service and eligibility", "1. Сервис и доступ"),
        text: [c(
          "VETO Charts, presented under the Margaryan Labs name, is software for reviewing market information, technical structures and research hypotheses. Some features require an account, a working market-data provider or a separately enabled server. Availability may differ by region and may be interrupted.",
          "VETO Charts под названием Margaryan Labs — программное обеспечение для изучения рыночных данных, технических структур и исследовательских гипотез. Для некоторых функций необходим аккаунт, работающий источник котировок или отдельно включённый сервер. Доступность зависит от региона и может прерываться."
        ), c(
          "Use the service only where you are legally permitted to do so. You are responsible for the accuracy of the information you supply and for keeping your account credentials private.",
          "Используйте сервис только там, где это разрешено законом. Вы отвечаете за достоверность предоставленных данных и сохранность учётных данных."
        )] },
      { heading: c("2. Research, not investment advice", "2. Исследования, а не инвестиционный совет"),
        text: [c(
          "Charts, signals, conditional scenarios, drawn levels, historical replay and AI-assisted descriptions are research outputs, not personalized investment, legal or tax advice. They do not constitute an offer to buy or sell an asset, an instruction to trade, or an assurance of future performance.",
          "Графики, сигналы, условные сценарии, уровни, историческое воспроизведение и AI-объяснения являются исследовательскими материалами, а не персональными инвестиционными, юридическими или налоговыми рекомендациями. Они не являются предложением купить или продать актив, приказом совершить сделку или гарантией результата."
        ), c(
          "The Charts research terminal does not itself execute trades or custody customer funds. Any separate portfolio, paper-trading or future execution service must disclose its own permissions before activation.",
          "Исследовательский терминал Charts сам не исполняет сделки и не хранит средства клиентов. Любые отдельные функции портфеля, paper trading или будущего исполнения должны раскрывать свои разрешения перед включением."
        )] },
      { heading: c("3. Market data and evidence", "3. Рыночные данные и доказательства"),
        text: [c(
          "Market metadata and candles may come from third-party exchanges, including Hyperliquid. Coverage is limited to the sources actually connected; an instrument in a listing is not a guarantee that adequate history is available. Data can be delayed, stale, inaccurate, partial or unavailable.",
          "Информация об инструментах и свечах может поступать от сторонних бирж, в том числе Hyperliquid. Покрытие ограничено реально подключёнными источниками; наличие инструмента в списке не гарантирует достаточной истории. Данные могут быть задержанными, устаревшими, неточными, неполными или недоступными."
        ), c(
          "Backtests, replays, simulated outcomes and research scores are not actual trade results. Verify exchange data independently before relying on it.",
          "Бэктесты, воспроизведение истории, моделируемые исходы и исследовательские оценки не являются реальными результатами торговли. Перед использованием проверяйте биржевые данные самостоятельно."
        )] },
      { heading: c("4. Your content and acceptable use", "4. Ваши данные и правила использования"),
        text: [c(
          "You retain responsibility for drawings, notes and information you create. Do not upload another person's confidential data, exchange API secrets, passwords, wallet recovery phrases, illegal material or malicious code. Do not interfere with the service, bypass access controls or misuse provider data.",
          "Вы отвечаете за созданные рисунки, заметки и другие сведения. Не загружайте чужие конфиденциальные данные, биржевые API-ключи, пароли, seed-фразы, запрещённые материалы или вредоносный код. Не нарушайте работу сервиса, ограничения доступа и правила поставщиков данных."
        )] },
      { heading: c("5. Local and cloud functionality", "5. Локальные и облачные функции"),
        text: [c(
          "Certain preferences, drawings and observations are stored in your browser. Browser clearing, private mode, quota errors or device loss may remove them. Cloud Market Memory and background notifications are distinct features and are not assumed to be available merely because a control is visible.",
          "Часть настроек, рисунков и наблюдений хранится в браузере. Очистка браузера, приватный режим, нехватка памяти или потеря устройства могут удалить их. Облачная Market Memory и фоновые уведомления — отдельные функции; наличие элемента интерфейса не означает, что они доступны."
        )] },
      { heading: c("6. Service changes and responsibility", "6. Изменения сервиса и ответственность"),
        text: [c(
          "Features and data sources may change. The service may be interrupted or withdrawn. No uptime, price accuracy, execution outcome or financial return is guaranteed. To the extent allowed by applicable law, you are responsible for decisions based on your own independent assessment. Nothing in these terms removes rights that cannot lawfully be excluded.",
          "Функции и поставщики данных могут меняться; доступ может прерываться или прекращаться. Безотказность, точность котировок, исполнение и доходность не гарантируются. В пределах применимого закона вы отвечаете за решения, принятые на основе собственной оценки. Эти условия не ограничивают права, которые нельзя исключить по закону."
        )] },
      { heading: c("7. Questions and updates", "7. Вопросы и изменения"),
        text: [c(
          "Contact margaryanlabs@gmail.com for product or legal questions. Sales open after the seller disclosure and billing terms are approved for the intended markets. The billing and refund policies describe the payment process and how to request help.",
          "По продуктовым и юридическим вопросам пиши на margaryanlabs@gmail.com. Продажи открываются после утверждения сведений о продавце и условий продажи для выбранных рынков. Порядок оплаты и обращений описан в правилах оплаты и возврата."
        )] },
    ],
  },
  billing: {
    title: c("Billing and cancellation", "Оплата и отмена подписки"),
    subtitle: c("How a Charts or HELIX order is paid, activated and renewed.", "Как оплатить, активировать и продлить доступ к Charts или HELIX."),
    sections: [
      { heading: c("How do I pay?", "Как оплатить?"), text: [c(
        "Sign in, choose your plan and billing period, then create an invoice. Creating an invoice does not charge you. The invoice shows the amount, asset and network. Sending the stated amount on that network is the payment step. Use the invoice only while it is open.",
        "Войди в аккаунт, выбери тариф и период, затем создай счёт. Создание счёта не списывает средства. На счёте указаны сумма, валюта и сеть. Оплата происходит при переводе указанной суммы по этой сети. Используй счёт, пока он открыт."
      ), c(
        "Access starts when VETO Charts verifies the completed payment. You can view your orders, the payment status and the end date in your account. If a transfer has already been sent and access is missing, check the existing order or contact payment support with your order ID.",
        "Доступ начинается после проверки завершённого платежа VETO Charts. История заказов, статус оплаты и дата окончания указаны в кабинете. Если перевод уже отправлен, а доступ ещё не появился, проверь существующий заказ или сообщи его номер платёжной поддержке."
      )] },
      { heading: c("Will I be charged automatically?", "Будут ли автоматические списания?"), text: [c(
        "Each purchase is a one-time payment for the chosen period. Renewal is manual and becomes available near the end of your term. A same-plan renewal extends the paid period. Plan changes can be purchased when the current term ends.",
        "Каждая покупка — разовый платёж за выбранный период. Продление выполняется вручную и открывается незадолго до окончания срока. Продление того же тарифа добавляет новый период к оплаченному. Другой тариф можно купить после окончания текущего периода."
      ), c(
        "You can mark your membership to end in the account. Paid access continues through the displayed end date. A refund request is handled separately under the refund policy.",
        "В кабинете можно отметить, что подписка закончится по истечении срока. Оплаченный доступ действует до указанной даты. Заявка на возврат рассматривается отдельно по правилам возврата."
      )] },
    ],
  },
  refund: {
    title: c("Refunds and payment issues", "Возвраты и проблемы с оплатой"),
    subtitle: c("How to report a duplicate payment, missing access or an incorrect transfer.", "Как сообщить о повторном платеже, отсутствии доступа или ошибочном переводе."),
    sections: [
      { heading: c("Submit a request", "Подать заявку"), text: [c(
        `Write to ${CHARTS_PAYMENT_SUPPORT} from your account email. Include your order ID, the transaction hash if available, the asset and network, and the issue. Keep wallet recovery phrases, private keys and login codes private.`,
        `Напиши с почты аккаунта на ${CHARTS_PAYMENT_SUPPORT}. Укажи номер заказа, хеш транзакции при наличии, валюту, сеть и причину обращения. Храни seed-фразу, приватные ключи и коды входа в тайне.`
      )] },
      { heading: c("How requests are reviewed", "Как рассматриваются обращения"), text: [c(
        "We match the request to the order and the payment provider’s record. Partial payments, expired invoices and transfers in the wrong asset or network require review. Contact support before sending another payment for the same order.",
        "Мы сверяем обращение с заказом и записью платёжного сервиса. Недоплата, просроченный счёт и перевод в другой валюте или сети требуют проверки. Перед повторным переводом по тому же заказу обратись в поддержку."
      ), c(
        "The outcome depends on the circumstances, the confirmed transaction and applicable consumer rights. These procedures preserve mandatory rights to cancellation, withdrawal and refunds. A verified refund updates the associated order and its access status.",
        "Результат зависит от обстоятельств, подтверждённой транзакции и применимых прав покупателя. Этот порядок сохраняет обязательные права на отказ от договора и возврат. После подтверждения возврата обновляются заказ и связанный с ним доступ."
      )] },
    ],
  },
  privacy: {
    title: c("Privacy policy", "Политика конфиденциальности"),
    subtitle: c(
      "A description of how VETO Charts currently processes browser preferences, market requests and optional connected services.",
      "Описание того, как VETO Charts обрабатывает настройки браузера, запросы к рынку и необязательные подключённые сервисы."
    ),
    sections: [
      { heading: c("1. Data you provide", "1. Данные, которые вы предоставляете"),
        text: [c(
          "You can use public chart functionality without providing a portfolio or exchange credentials. Browser-local data can include selected instruments, display language and theme, favorites, recently opened markets, manual drawings, saved observations, research watch conditions and workspace choices.",
          "Вы можете пользоваться публичными графиками без предоставления портфеля или биржевых ключей. Локальные данные браузера могут включать выбранные инструменты, язык и тему, избранное, недавние рынки, рисунки, сохранённые наблюдения, условия Watch и настройки рабочего пространства."
        ), c(
          "VETO Charts email accounts use an isolated Supabase project for email authentication, optional display name, locale and watchlist. Telegram Mini App access, when enabled, verifies Telegram-signed initData server-side and stores Telegram account ID, optional name/username, short-lived hashed session identifiers and favorites in a separate protected database. Email and Telegram accounts are not automatically linked. Free/Pro entitlement status is server-controlled. The current four-bar research observation journal in Charts is browser-session-only, unless a future persistent cloud feature is explicitly activated.",
          "Email-аккаунты VETO Charts используют отдельный проект Supabase: подтверждение почты, необязательное отображаемое имя, язык и избранные рынки. При включении Telegram Mini App сервер проверяет подписанные Telegram данные initData и хранит Telegram ID, необязательное имя/username, хеши краткосрочных сессий и избранное в защищённой базе. Email-аккаунты не связываются с Telegram автоматически. Права Free/Pro назначаются сервером. Текущий журнал рыночных наблюдений через четыре свечи хранится только в сессии браузера, пока отдельно не включена облачная функция."
        )] },
      { heading: c("2. Sources, requests and infrastructure", "2. Источники, запросы и инфраструктура"),
        text: [c(
          "Fetching market data can contact third-party services, including Hyperliquid. Those providers and site hosting/security infrastructure may receive network details such as your IP address, request time and user agent according to their own policies. We do not control their independent retention.",
          "При получении рыночных данных браузер может обращаться к сторонним сервисам, включая Hyperliquid. Эти сервисы, а также хостинг и средства безопасности сайта могут получать сетевые сведения (IP-адрес, время запроса, user-agent) по своим правилам. Мы не контролируем сроки их независимого хранения."
        ), c(
          "Billing uses NOWPayments. Charts links the order to your account and stores the selected plan, period, amounts, asset, provider reference, payment status and relevant timestamps. These records support access, reconciliation, support and refunds. The provider receives the order reference, quoted amount, selected asset and payment callback URL.",
          "Оплата проходит через NOWPayments. Charts связывает заказ с аккаунтом и хранит тариф, период, суммы, валюту, идентификатор платёжного сервиса, статус и даты обработки. Эти сведения нужны для выдачи доступа, сверки, поддержки и возвратов. Платёжному сервису передаются идентификатор заказа, сумма, выбранная валюта и адрес для уведомлений."
        )] },
      { heading: c("3. Optional product analytics", "3. Необязательная продуктовая аналитика"),
        text: [c(
          "Optional VETO product event collection is disabled until you explicitly enable it below. If enabled and an analytics destination is configured, event names, public route paths, event properties, a random session identifier, timestamp and the browser-provided referrer may be kept locally and sent to the configured endpoint. You may withdraw consent at any time. Withdrawal stops future optional events and clears this browser's stored optional event history; it does not automatically erase copies already received by a server.",
          "Необязательный сбор продуктовых событий VETO отключён до вашего явного согласия ниже. Если вы включите его и задан адрес аналитики, названия событий, публичные пути страниц, параметры событий, случайный идентификатор сессии, время и referrer могут сохраняться локально и отправляться на настроенный сервер. Согласие можно отозвать в любой момент. Отзыв прекращает будущие необязательные события и очищает их локальную историю, но не удаляет автоматически ранее отправленные серверные копии."
        ), c(
          "Essential hosting, authentication and security request logs are separate from this optional analytics preference; where applicable they are handled by infrastructure providers.",
          "Необходимые журналы хостинга, авторизации и безопасности не относятся к этой необязательной настройке аналитики; при наличии они обрабатываются инфраструктурными провайдерами."
        )] },
      { heading: c("4. Retention and protection", "4. Хранение и защита"),
        text: [c(
          "Browser-local chart settings and observations remain until you delete them in the product, clear site storage or lose access to that browser profile. We cannot recover browser-only data after it is deleted. Cloud record retention depends on the specific enabled service and must be confirmed before it is launched; no fixed server retention period is asserted here.",
          "Локальные настройки и наблюдения остаются до удаления в продукте, очистки хранилища сайта или утраты доступа к профилю браузера. Мы не можем восстановить удалённые данные, хранившиеся только в браузере. Сроки хранения облачных записей зависят от включённого сервиса и должны быть утверждены до его запуска; здесь не заявлен вымышленный серверный срок."
        ), c(
          "Do not store credentials or wallet recovery phrases in chart notes. No website can guarantee absolute protection from failure or unauthorized access.",
          "Не храните пароли, API-ключи и seed-фразы в заметках графика. Ни один сайт не может гарантировать абсолютную защиту от сбоев и несанкционированного доступа."
        )] },
      { heading: c("5. Your choices and requests", "5. Ваш выбор и обращения"),
        text: [c(
          "You may disable optional analytics below, remove browser-stored charts/watch data using available product controls or clear your browser's site data. For access, correction, export or deletion questions involving any account or server data, contact margaryanlabs@gmail.com. We may need to verify that the request relates to your account. Rights and response deadlines depend on applicable law.",
          "Вы можете отключить аналитику ниже, удалить данные графиков и Watch через функции продукта или очистить данные сайта в браузере. По вопросам доступа, исправления, экспорта или удаления серверных и учётных данных обращайтесь на margaryanlabs@gmail.com. Для обращения может потребоваться подтверждение принадлежности аккаунта. Права и сроки ответа зависят от применимого закона."
        )] },
      { heading: c("6. Children and changes", "6. Дети и изменения"),
        text: [c(
          "VETO Charts concerns speculative financial markets and is not designed for children. This policy will be updated when processing or payment arrangements change.",
          "VETO Charts посвящён спекулятивным финансовым рынкам и не предназначен для детей. При изменении обработки данных или способа оплаты политика будет обновлена."
        )] },
    ],
  },
  risk: {
    title: c("Financial risk disclosure", "Предупреждение о финансовых рисках"),
    subtitle: c(
      "Understand the difference between research evidence and a decision to place capital at risk.",
      "Различайте исследовательские данные и решение рисковать собственным капиталом."
    ),
    sections: [
      { heading: c("1. Substantial risk of loss", "1. Существенный риск потерь"),
        text: [c(
          "Cryptoassets and derivatives can be extremely volatile, illiquid and exposed to exchange, custody, cybersecurity and regulatory risks. Trading, particularly with leverage, can cause the loss of your entire committed capital and, in some arrangements, losses beyond it.",
          "Криптоактивы и деривативы могут быть крайне волатильными и неликвидными, подвергаться биржевым, кастодиальным, кибернетическим и регуляторным рискам. Торговля, особенно с кредитным плечом, может привести к потере всего вложенного капитала, а в некоторых случаях — к убыткам сверх него."
        )] },
      { heading: c("2. No prediction or guarantee", "2. Без прогнозных гарантий"),
        text: [c(
          "Support, resistance, trendlines, Fibonacci levels, structural events, VETO NOW summaries and conditional scenarios are interpretations of observed market data. They are not proven predictions, calibrated probabilities, guaranteed alerts or trade instructions. A level may be invalidated immediately.",
          "Поддержка, сопротивление, трендовые линии, уровни Фибоначчи, структурные события, сводки VETO NOW и условные сценарии — интерпретации наблюдаемых данных. Это не доказанные прогнозы, калиброванные вероятности, гарантированные уведомления или торговые команды. Уровень может потерять актуальность мгновенно."
        )] },
      { heading: c("3. Historical replay and paper results", "3. История и paper-результаты"),
        text: [c(
          "Historical reconstruction has hindsight and sampling limitations. A replay screenshot does not prove that a prediction was issued at that earlier time. Paper results omit real liquidity, fees, latency, slippage, funding, liquidations, outages and operational mistakes unless expressly accounted for.",
          "Историческое воспроизведение ограничено ретроспективностью и выборкой. Скриншот Replay не доказывает, что прогноз был сделан в прошлом. Paper-результаты не отражают реальную ликвидность, комиссии, задержки, проскальзывание, финансирование, ликвидации, сбои и ошибки исполнения, если это не указано отдельно."
        )] },
      { heading: c("4. Data and availability", "4. Данные и доступность"),
        text: [c(
          "Sources may be late, incomplete, wrong or temporarily inaccessible. In-page Watch checks are not 24/7 server monitoring or a guaranteed push notification service. An exchange listing does not guarantee reliable historical candles or real-time market coverage.",
          "Источники могут задерживаться, ошибаться или быть временно недоступны. Watch внутри открытой страницы не равен круглосуточному серверному мониторингу и не гарантирует push-уведомления. Наличие монеты в биржевом каталоге не гарантирует качественную историю свечей и покрытие в реальном времени."
        )] },
      { heading: c("5. Independent judgment", "5. Самостоятельная оценка"),
        text: [c(
          "Never risk funds needed for essential living expenses. Assess your financial situation, jurisdiction and relevant professional advice before taking any financial action. VETO Charts is intended to support inspection and questioning, not replace your judgment.",
          "Не рискуйте средствами, необходимыми для основных жизненных расходов. Оцените своё финансовое положение, законодательство и необходимость профессиональной консультации до любых финансовых действий. VETO Charts помогает исследовать и проверять, но не заменяет ваше суждение."
        )] },
    ],
  },
  support: {
    title: c("Help and contact", "Помощь и контакты"),
    subtitle: c(
      "Report an issue, request privacy help or understand what to prepare before using cloud features.",
      "Сообщите об ошибке, задайте вопрос о приватности или подготовьтесь к подключению облачных функций."
    ),
    sections: [
      { heading: c("1. Technical support", "1. Техническая поддержка"),
        text: [c(
          "For chart errors, stale candles, incorrect instrument labels, broken controls or inaccessible data, send the affected market, timeframe, approximate UTC time, browser/device and a description of the issue to margaryanlabs@gmail.com. Do not include account passwords, exchange API keys, wallet seeds or other secrets.",
          "При ошибках графика, устаревших свечах, неверных названиях инструментов, сбоях интерфейса или источников сообщите рынок, таймфрейм, примерное время UTC, браузер/устройство и описание проблемы на margaryanlabs@gmail.com. Не отправляйте пароли, API-ключи, seed-фразы или другие секреты."
        )] },
      { heading: c("2. Market-source limitations", "2. Ограничения рыночных источников"),
        text: [c(
          "If data is missing, verify the exchange directly. Some Hyperliquid Spot and Perpetual instruments may have insufficient historical candles for advanced drawings. No level should be inferred from missing data.",
          "При отсутствии данных проверьте инструмент непосредственно на бирже. Для некоторых Spot- и Perpetual-инструментов Hyperliquid может не хватать свечей для сложного анализа. При нехватке данных уровни не должны выдумываться."
        )] },
      { heading: c("3. Accounts, privacy and rights", "3. Аккаунты, приватность и права"),
        text: [c(
          "The Charts public research experience and the separately authenticated VETO product have different capabilities. For an account data request, describe the desired action without sending confidential information and identify your account only through a safe support process.",
          "Публичная исследовательская версия Charts и отдельные авторизованные функции VETO имеют разный набор возможностей. Для обращения по данным аккаунта опишите нужное действие без конфиденциальных сведений и подтверждайте личность только через безопасную процедуру поддержки."
        )] },
      { heading: c("4. No emergency trading assistance", "4. Не экстренная торговая помощь"),
        text: [c(
          "Support cannot execute, reverse or guarantee exchange trades, recover lost funds or provide emergency investment advice. For exchange account or transaction issues contact your exchange through its official support channels.",
          "Поддержка не исполняет и не отменяет биржевые сделки, не гарантирует возврат средств и не оказывает срочных инвестиционных консультаций. По вопросам биржевого счёта или транзакций обращайтесь в официальную поддержку своей биржи."
        )] },
    ],
  },
};

export function VetoOptionalAnalyticsControls({ru}:{ru:boolean}) {
  const [consent, setConsent] = useState<OptionalAnalyticsConsent>("unset");
  useEffect(() => { setConsent(readOptionalAnalyticsConsent()); }, []);
  function change(next: "yes" | "no") {
    setOptionalAnalyticsConsent(next);
    if (next === "no") clearOptionalAnalyticsHistory();
    setConsent(readOptionalAnalyticsConsent());
  }
  return <section className="v45-consent" aria-label={ru ? "Настройки аналитики" : "Optional analytics settings"}>
    <h2>{ru ? "Настройки необязательной аналитики" : "Optional analytics settings"}</h2>
    <p>{ru
      ? "Отказ — вариант по умолчанию. Согласие касается только необязательных продуктовых событий, не технических журналов хостинга."
      : "Disabled by default. Consent covers optional product events, not essential hosting logs."}</p>
    <p className="v45-consent-status" role="status">{
      consent === "yes" ? (ru ? "Сейчас: включена" : "Current: enabled")
      : consent === "no" ? (ru ? "Сейчас: отключена" : "Current: disabled")
      : (ru ? "Сейчас: согласие не дано" : "Current: no consent given")
    }</p>
    <div className="v45-consent-actions">
      <button type="button" aria-pressed={consent === "no"} onClick={() => change("no")}>
        {ru ? "Отключить и очистить локальную историю" : "Disable & clear local history"}
      </button>
      <button type="button" aria-pressed={consent === "yes"} onClick={() => change("yes")}>
        {ru ? "Разрешить необязательную аналитику" : "Allow optional analytics"}
      </button>
    </div>
  </section>;
}

/** Only this browser's chart storage is affected; server receipts remain untouched. */
export function VetoChartsBrowserDataControls({ru}:{ru:boolean}) {
  const [confirmErase, setConfirmErase] = useState(false);
  const [result, setResult] = useState("");
  function download() {
    try {
      const backup = collectChartBrowserData(window.localStorage, new Date().toISOString());
      const count = Object.keys(backup.storage).length;
      if (!count) {
        setResult(ru ? "В браузере нет сохранённых данных Charts." : "No saved Charts data in this browser.");
        return;
      }
      const blob = new Blob([JSON.stringify(backup, null, 2)], {type:"application/json"});
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "veto-charts-local-backup.json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setResult(ru ? "Экспортированы локальные данные. Храните файл безопасно."
        : "Browser data exported. Keep your file secure.");
    } catch {
      setResult(ru ? "Не удалось прочитать локальное хранилище. Данные не удалены."
        : "Cannot read browser storage. No data was deleted.");
    }
  }
  function erase() {
    if (!confirmErase) { setConfirmErase(true); setResult(""); return; }
    try {
      removeChartBrowserData(window.localStorage);
      setResult(ru ? "Локальные данные VETO Charts удалены из этого браузера."
        : "Local VETO Charts data removed from this browser.");
      setConfirmErase(false);
    } catch {
      setResult(ru ? "Очистка завершилась с ошибкой. Проверьте данные браузера."
        : "Storage clearing failed. Check your browser's site data.");
    }
  }
  return <section className="v45-consent" aria-label={ru ? "Локальные данные графиков" : "Local chart data"}>
    <h2>{ru ? "Мои локальные данные Charts" : "My browser-only Charts data"}</h2>
    <p>{ru
      ? "Скачайте исходные записи (рисунки, Watch, наблюдения, избранное и настройки) до удаления. Здесь не затрагиваются аккаунт, серверные записи и другие продукты VETO."
      : "Export raw drawings, Watch conditions, observations, favorites and workspace preferences before erasing them. This does not affect your account, cloud records or other VETO products."}</p>
    <div className="v45-consent-actions">
      <button type="button" onClick={download}>{ru ? "Экспортировать JSON" : "Export JSON"}</button>
      <button type="button" className={confirmErase ? "is-danger" : ""}
        onClick={erase}>{confirmErase
          ? (ru ? "Подтвердить удаление всех локальных данных Charts" : "Confirm removal of all browser Charts data")
          : (ru ? "Удалить локальные данные Charts" : "Erase browser-only Charts data")}</button>
      {confirmErase && <button type="button" onClick={() => {setConfirmErase(false);setResult("");}}>
        {ru ? "Отмена" : "Cancel"}</button>}
    </div>
    {result && <p className="v45-consent-status" role="status">{result}</p>}
  </section>;
}

export function VetoChartsLegalPage({kind}:{kind:VetoLegalKind}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const l = ru ? "ru" : "en";
  const doc = legal[kind];
  const usesSeller = kind === "terms" || kind === "billing" || kind === "refund" || kind === "privacy";
  const [seller,setSeller] = useState<PublishedChartsSeller|null>(null);
  useEffect(() => {
    if(!usesSeller)return;
    const request = new AbortController();
    void fetch("/api/vc-billing/availability", {cache:"no-store", signal:request.signal})
      .then(async response => response.ok ? await response.json() as {seller?:PublishedChartsSeller} : null)
      .then(payload => { if(!request.signal.aborted)setSeller(payload?.seller??null); })
      .catch(() => {});
    return () => request.abort();
  }, [usesSeller]);
  return <div className="v45-legal">
    <a className="v45-legal-skip" href="#veto-legal-document">{ru ? "К содержанию" : "Skip to document"}</a>
    <header className="v45-legal-header">
      {import.meta.env.VITE_CHARTS_REVIEW === "true"
        ? <Link className="v45-legal-brand" to="/veto-charts" aria-label="VETO Charts">
            <span className="v45-legal-mark" aria-hidden="true">V</span>
            <span><b>VETO</b><small>CHARTS / TRUST CENTER</small></span>
          </Link>
        : <a className="v45-legal-brand" href={localizedPublicHref("/veto-charts", ru ? "ru" : "en")} aria-label="VETO Charts">
            <span className="v45-legal-mark" aria-hidden="true">V</span>
            <span><b>VETO</b><small>CHARTS / TRUST CENTER</small></span>
          </a>}
      {import.meta.env.VITE_CHARTS_REVIEW === "true"
        ? <Link className="v45-legal-back" to="/veto-charts">{ru ? "Вернуться к графикам" : "Back to charts"}</Link>
        : <a className="v45-legal-back" href={localizedPublicHref("/veto-charts", ru ? "ru" : "en")}>{ru ? "Вернуться к графикам" : "Back to charts"}</a>}
    </header>
    <main className="v45-legal-layout" id="veto-legal-document">
      <aside className="v45-legal-side">
        <span className="v45-legal-eyebrow">VETO CHARTS</span>
        <VetoLegalLinks ru={ru}/>
        <p>{ru ? "Документы для VETO Charts. Не заменяют отдельные условия ChatGPT-плагина." :
          "Documents for VETO Charts. Separate from the ChatGPT plugin policies."}</p>
      </aside>
      <article className="v45-legal-article">
        <div className="v45-legal-tag">VETO / TRUST & TRANSPARENCY</div>
        <h1>{doc.title[l]}</h1>
        <p className="v45-legal-subtitle">{doc.subtitle[l]}</p>
        <p className="v45-legal-date">
          {usesSeller?CHARTS_BILLING_POLICY_REVISION:(ru ? "Редакция от 6 ноября 2026" : "Revised 6 November 2026")}
          {!seller&&<span>{ru ? "Предпусковая редакция" : "Pre-launch edition"}</span>}
        </p>
        {usesSeller&&seller&&<section className="v45-legal-section">
          <h2>{ru?"Продавец":"Seller"}</h2>
          <p>{seller.name} · {seller.country} · {seller.type==="individual"?(ru?"физическое лицо":"individual"):(ru?"юрлицо":"company")}</p>
          {seller.registration&&<p>{seller.registration}</p>}
          {seller.address&&<p>{seller.address}</p>}
          <p><a href={`mailto:${CHARTS_PAYMENT_SUPPORT}`}>{CHARTS_PAYMENT_SUPPORT}</a></p>
        </section>}
        {doc.sections.map(s => <section className="v45-legal-section" key={s.heading.en}>
          <h2>{s.heading[l]}</h2>
          {s.text.map((p, i) => <p key={i}>{p[l]}</p>)}
        </section>)}
        {kind === "privacy" && <>
          <VetoOptionalAnalyticsControls ru={ru}/>
          <VetoChartsBrowserDataControls ru={ru}/>
        </>}
        <section className="v45-legal-contact">
          <span>{kind==="support"||usesSeller?(ru?"Помощь с оплатой":"Payment support"):(ru ? "Вопросы и запросы о данных" : "Questions & data requests")}</span>
          <a href={kind==="support"||usesSeller?`mailto:${CHARTS_PAYMENT_SUPPORT}`:"mailto:margaryanlabs@gmail.com"}>{kind==="support"||usesSeller?CHARTS_PAYMENT_SUPPORT:"margaryanlabs@gmail.com"}</a>
        </section>
        <footer className="v45-legal-footer">
          <VetoLegalLinks ru={ru} compact/>
          <small>© {new Date().getUTCFullYear()} MARGARYAN LABS · VETO CHARTS</small>
        </footer>
      </article>
    </main>
  </div>;
}
