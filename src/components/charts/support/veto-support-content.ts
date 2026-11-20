export type SupportLanguage = "en" | "ru";
type Copy = Record<SupportLanguage, string>;
type Topic = "charts" | "bots" | "account" | "billing";
type Article = {
  id: string;
  topic: Topic;
  title: Copy;
  answer: Copy;
  keywords: string;
  faq?: boolean;
  action?: { href: string; label: Copy };
};

export const supportTopics: Record<Topic, Copy> = {
  charts: { en: "Charts and market data", ru: "Графики и данные" },
  bots: { en: "Paper and HELIX", ru: "Paper и HELIX" },
  account: { en: "Account and security", ru: "Аккаунт и безопасность" },
  billing: { en: "Plans and payments", ru: "Тарифы и оплата" },
};

const c = (en: string, ru: string): Copy => ({ en, ru });

export const supportArticles: Article[] = [
  {
    id: "first-chart", topic: "charts", faq: true, keywords: "start tutorial onboarding instrument timeframe начать как график актив таймфрейм",
    title: c("How do I read my first chart?", "Как прочитать первый график?"),
    answer: c("Open Charts and choose an instrument, venue and timeframe. Check the latest closed candle and source in the chart header. Select a level or open Evidence to see which observations support it.", "Откройте Charts и выберите инструмент, площадку и таймфрейм. Проверьте источник и время последней закрытой свечи в шапке. Нажмите на уровень или откройте «Доказательства», чтобы увидеть, на каких наблюдениях он основан."),
    action: { href: "/veto-charts", label: c("Open Charts", "Открыть график") },
  },
  {
    id: "price-source", topic: "charts", faq: true, keywords: "price candle late frozen exchange spot perp mid цена свечи задержка котировка нет данных",
    title: c("Why do the live quote and candle close differ?", "Почему котировка отличается от цены закрытия свечи?"),
    answer: c("A mid quote is between the current bid and ask. The candle close is historical and belongs to its displayed timeframe. Compare quotes only for the same venue, contract and timestamp. If the source is unavailable, refresh or switch to a verified market.", "Mid — середина между текущими ценами покупки и продажи. Закрытие свечи относится к завершённому периоду. Сравнивайте значения на одной площадке, по одному контракту и на сопоставимое время. Если источник недоступен, обновите данные или выберите другой проверенный рынок."),
  },
  {
    id: "wait-evidence", topic: "charts", faq: true, keywords: "wait decision evidence lens scenario no trade почему нет сделки ожидание решение доказательства условие",
    title: c("Why does VETO show WAIT?", "Почему VETO показывает WAIT?"),
    answer: c("Open the decision or Evidence. Check the latest observation, the condition required for confirmation and the source timestamp. If there is insufficient verified data, the platform can withhold the analysis. A displayed level is a research observation.", "Откройте решение или «Доказательства». Проверьте последнее наблюдение, условие подтверждения и время источника. Если проверенных данных недостаточно, расчёт может быть недоступен. Показанный уровень — исследовательское наблюдение."),
  },
  {
    id: "replay-watch", topic: "charts", keywords: "history replay time machine watch notification alert история воспроизведение алерт уведомления сигнал",
    title: c("What happens in Replay and Watch?", "Как работают Replay и Watch?"),
    answer: c("Replay shows historical candles within the selected time boundary. Return to the current chart before comparing it with a current quote. Check the Watch scope before leaving the page. In-page monitoring requires the terminal to stay open.", "Replay показывает исторические свечи до выбранной границы. Для сравнения с текущей котировкой вернитесь к текущему графику. Перед закрытием страницы проверьте режим Watch. Наблюдение внутри страницы требует открытого терминала."),
  },
  {
    id: "paper-live", topic: "bots", faq: true, keywords: "paper simulation virtual live real trading account venue order бот симуляция виртуальный реальная торговля ордер",
    title: c("What is the difference between Paper and Live?", "Чем Paper отличается от Live?"),
    answer: c("Paper records simulated decisions and fills using virtual capital. Live availability is shown in the workspace. Live Preview is a readiness view with execution disabled. Market data and a read-only account connection do not authorize trading.", "Paper записывает моделируемые решения и исполнения на виртуальном капитале. Доступность Live указана в рабочем пространстве. В режиме предварительного просмотра Live исполнение отключено. Рыночные данные и подключение для чтения не дают права отправлять заявки."),
    action: { href: "/charts-bots", label: c("Open VETO Bots", "Открыть VETO Bots") },
  },
  {
    id: "helix-access", topic: "bots", keywords: "helix setup permissions mandate live ledger access подписка доступ лимиты мандат подключение",
    title: c("Where can I check HELIX access and readiness?", "Где проверить доступ и готовность HELIX?"),
    answer: c("Open HELIX Private and check your mode, membership and connection status. Use Risk Mandate to review available limits. An exchange listed on the page may support observation only. Check the venue status before attempting to connect.", "Откройте HELIX Private и проверьте режим, подписку и статус подключения. Доступные лимиты указаны в Risk Mandate. Площадка в каталоге может поддерживать только наблюдение. Перед подключением проверьте её статус."),
    action: { href: "/helix-private", label: c("Open HELIX Private", "Открыть HELIX Private") },
  },
  {
    id: "email-code", topic: "account", faq: true, keywords: "otp email login sign in register verification session auth mail код вход почта регистрация не приходит",
    title: c("What if my email code does not arrive?", "Что делать, если код подтверждения не пришёл?"),
    answer: c("Check the address, spam folder and latest message from VETO. Wait until resend becomes available and use the newest code. If you still cannot sign in, email support with the time and the message shown on screen. Keep codes and passwords private.", "Проверьте адрес, папку «Спам» и последнее письмо от VETO. Дождитесь повторной отправки и введите самый свежий код. Если войти не удалось, сообщите поддержке время ошибки и текст с экрана. Коды и пароли передавать нельзя."),
    action: { href: "/login", label: c("Open sign-in", "Открыть вход") },
  },
  {
    id: "security", topic: "account", keywords: "api key secret password security account credentials wallet revoke ключ секрет безопасность пароль кошелёк отзыв",
    title: c("Which details can I share with support?", "Какие данные можно передать поддержке?"),
    answer: c("Include the affected page, approximate time and any visible error code. Use the account or exchange controls to manage credentials. Keep exchange API keys, wallet recovery phrases, passwords and one-time codes private.", "Укажите страницу, примерное время и код ошибки с экрана. Управляйте доступом через кабинет или настройки биржи. API-ключи, seed-фразы, пароли и одноразовые коды должны оставаться у вас."),
  },
  {
    id: "local-cloud", topic: "account", keywords: "sync browser memory cloud device export сохранить синхронизация данные облако память устройства",
    title: c("Which settings travel across devices?", "Какие настройки сохраняются между устройствами?"),
    answer: c("Check Sync in Account and look for a confirmed cloud save. Browser-only data remains on the device where you saved it. Export any local data you want to keep before clearing the browser.", "Откройте «Синхронизацию» в кабинете и проверьте подтверждение облачного сохранения. Локальные данные остаются на исходном устройстве. Перед очисткой браузера экспортируйте то, что нужно сохранить."),
    action: { href: "/account?view=cloud", label: c("Open Sync", "Открыть синхронизацию") },
  },
  {
    id: "pending-payment", topic: "billing", faq: true, keywords: "payment invoice nowpayments pending check membership paid failed счёт оплата ожидает оплатил транзакция подписка",
    title: c("I paid and my plan has not updated. What now?", "Я оплатил счёт, а тариф ещё не обновился. Что делать?"),
    answer: c("Open Membership in Account to check the existing invoice. Use its payment-status action if available. If it remains unresolved, contact support with the reference shown on the invoice. Avoid sending a second payment until the first status is clear.", "Откройте «Подписку» в кабинете и проверьте действующий счёт. Если доступна кнопка проверки оплаты, используйте её. Если статус так и не ясен, передайте поддержке номер счёта, указанный в кабинете. Дождитесь результата проверки перед повторной оплатой."),
    action: { href: "/account?view=membership", label: c("Open membership", "Открыть подписку") },
  },
  {
    id: "plan-availability", topic: "billing", keywords: "buy checkout unavailable plus pro plan pricing renew card купить платеж недоступен тариф продление",
    title: c("How can I see which plans are available?", "Где посмотреть доступные тарифы?"),
    answer: c("Check Pricing for current plan availability. Membership in Account shows the access period and available renewal actions. If checkout is closed, Pricing can still show the plan and its intended features.", "Текущая доступность указана на странице тарифов. Раздел «Подписка» показывает период доступа и доступные действия для продления. Когда окно покупки закрыто, на странице тарифов всё равно можно посмотреть описание плана."),
    action: { href: "/pricing", label: c("Open Pricing", "Открыть тарифы") },
  },
  {
    id: "history", topic: "account", keywords: "ticket support staff human contact help request history обращение человек оператор поддержка история заявки",
    title: c("How do I talk to a person?", "Как связаться с человеком?"),
    answer: c("Open My requests and create a support request. A reply appears in the same conversation. If you cannot sign in or the request desk is unavailable, use the email link on the support page.", "Откройте «Мои обращения» и создайте заявку. Ответ появится в той же переписке. Если вход или кабинет обращений недоступен, воспользуйтесь ссылкой на email со страницы поддержки."),
  },
];

export function searchSupportArticles(query: string, language: SupportLanguage) {
  const words = query.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter(word => word.length > 1) ?? [];
  if (words.length === 0) return supportArticles;
  return supportArticles.map(article => {
    const title = article.title[language].toLowerCase();
    const body = article.answer[language].toLowerCase();
    const score = words.reduce((sum, word) => sum + (title.includes(word) ? 4 : article.keywords.includes(word) ? 3 : body.includes(word) ? 1 : 0), 0);
    return { article, score };
  }).filter(match => match.score > 0).sort((a, b) => b.score - a.score).map(match => match.article);
}
