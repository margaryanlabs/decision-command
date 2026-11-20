import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Locale =
  | "en"
  | "ru"
  | "es"
  | "de"
  | "fr"
  | "pt"
  | "tr"
  | "ar"
  | "zh"
  | "ja"
  | "ko"
  | "uk"
  | "hi"
  | "id";

export const LOCALE_OPTIONS: ReadonlyArray<{ code: Locale; label: string; short: string }> = [
  { code: "en", label: "English", short: "EN" },
  { code: "ru", label: "Русский", short: "RU" },
  { code: "es", label: "Español", short: "ES" },
  { code: "de", label: "Deutsch", short: "DE" },
  { code: "fr", label: "Français", short: "FR" },
  { code: "pt", label: "Português", short: "PT" },
  { code: "tr", label: "Türkçe", short: "TR" },
  { code: "ar", label: "العربية", short: "AR" },
  { code: "zh", label: "中文", short: "ZH" },
  { code: "ja", label: "日本語", short: "JA" },
  { code: "ko", label: "한국어", short: "KO" },
  { code: "uk", label: "Українська", short: "UK" },
  { code: "hi", label: "हिन्दी", short: "HI" },
  { code: "id", label: "Bahasa Indonesia", short: "ID" },
] as const;

const LOCALE_CODES = new Set<Locale>(LOCALE_OPTIONS.map((item) => item.code));
export const isLocale = (value: string | null | undefined): value is Locale => Boolean(value && LOCALE_CODES.has(value as Locale));
export const localeDirection = (locale: Locale): "ltr" | "rtl" => (locale === "ar" ? "rtl" : "ltr");

type Dict = Record<string, { en: string } & Partial<Record<Locale, string>>>;

const DICT: Dict = {
  decision: { en: "Decision", ru: "Решение" },
  research: { en: "Research", ru: "Исследования" },
  command: { en: "Command", ru: "Командный центр", es: "Comando", de: "Kommando", fr: "Commande", pt: "Comando", tr: "Komuta", ar: "القيادة", zh: "决策中心", ja: "コマンド", ko: "커맨드", uk: "Командний центр", hi: "कमांड", id: "Komando" },
  myVeto: { en: "My VETO", ru: "Мой VETO", es: "Mi VETO", de: "Mein VETO", fr: "Mon VETO", pt: "Meu VETO", tr: "VETO'm", ar: "VETO الخاص بي", zh: "我的 VETO", ja: "My VETO", ko: "내 VETO", uk: "Мій VETO", hi: "मेरा VETO", id: "VETO Saya" },
  intelligenceAtlas: { en: "Intelligence Atlas", ru: "Атлас событий и капитала" },
  godsEye: { en: "VETO Eye", ru: "VETO Eye" },
  fio: { en: "Financial Intelligence", ru: "Финансовая разведка" },
  markets: { en: "Markets", ru: "Рынки", es: "Mercados", de: "Märkte", fr: "Marchés", pt: "Mercados", tr: "Piyasalar", ar: "الأسواق", zh: "市场", ja: "市場", ko: "시장", uk: "Ринки", hi: "बाज़ार", id: "Pasar" },
  autoCharts: { en: "Charts", ru: "Графики" },
  execution: { en: "Execution", ru: "Исполнение" },
  botControl: { en: "Agent", ru: "Агент" },
  paperTrading: { en: "Paper Trading", ru: "Paper Trading" },
  opportunity: { en: "Opportunity", ru: "Возможности" },
  orderFlow: { en: "Order Flow", ru: "Поток ордеров" },
  portfolio: { en: "Portfolio", ru: "Портфель", es: "Cartera", de: "Portfolio", fr: "Portefeuille", pt: "Portfólio", tr: "Portföy", ar: "المحفظة", zh: "投资组合", ja: "ポートフォリオ", ko: "포트폴리오", uk: "Портфель", hi: "पोर्टफोलियो", id: "Portofolio" },
  riskGate: { en: "Risk Gate", ru: "Риск-контроль" },
  journal: { en: "Journal", ru: "Журнал" },
  behavior: { en: "Behavior", ru: "Поведение" },
  decisionMemory: { en: "Decision Memory", ru: "Память решений" },
  strategyPlaybooks: { en: "Strategy Playbooks", ru: "Торговые сценарии" },
  performance: { en: "Outcomes", ru: "Исходы" },
  edgeLab: { en: "Edge Lab", ru: "Лаборатория edge" },
  vetoAi: { en: "VETO AI", ru: "VETO AI" },
  account: { en: "Account", ru: "Аккаунт", es: "Cuenta", de: "Konto", fr: "Compte", pt: "Conta", tr: "Hesap", ar: "الحساب", zh: "账户", ja: "アカウント", ko: "계정", uk: "Акаунт", hi: "खाता", id: "Akun" },
  runtime: { en: "Runtime", ru: "Состояние системы" },
  alerts: { en: "Alerts", ru: "Алерты", es: "Alertas", de: "Alarme", fr: "Alertes", pt: "Alertas", tr: "Uyarılar", ar: "التنبيهات", zh: "提醒", ja: "アラート", ko: "알림", uk: "Сповіщення", hi: "अलर्ट", id: "Peringatan" },
  rules: { en: "Rules", ru: "Правила" },
  modelGovernance: { en: "Model Governance", ru: "Управление моделями" },
  dataSources: { en: "Data Sources", ru: "Источники данных" },
  decisionNetwork: { en: "Decision Network", ru: "Сеть решений" },
  settings: { en: "Settings", ru: "Настройки", es: "Ajustes", de: "Einstellungen", fr: "Paramètres", pt: "Configurações", tr: "Ayarlar", ar: "الإعدادات", zh: "设置", ja: "設定", ko: "설정", uk: "Налаштування", hi: "सेटिंग्स", id: "Pengaturan" },
  workspace: { en: "Decision System", ru: "Система решений" },
  operations: { en: "Operations", ru: "Операции" },
  search: { en: "Ask VETO or search any market…", ru: "Спросить VETO или найти рынок…" },
  systemLive: { en: "SYSTEM LIVE", ru: "СИСТЕМА LIVE" },
  demo: { en: "Read-only intelligence", ru: "Только чтение" },
  headline: { en: "The layer between market noise and your next mistake.", ru: "Слой между рыночным шумом и вашей следующей ошибкой." },
  landingSub: { en: "VETO combines live market intelligence, portfolio risk, controlled execution, decision memory and outcome learning in one governed system.", ru: "VETO объединяет live market intelligence, риск портфеля, контролируемое исполнение, память решений и обучение на outcomes в одной управляемой системе." },
  openCommand: { en: "Open Decision Command", ru: "Открыть командный центр" },
  exploreSystem: { en: "Explore the system", ru: "Изучить систему" },
  liveIntelligence: { en: "Live intelligence · read-only execution context", ru: "Live intelligence · контекст исполнения без доступа к средствам" },
  marketState: { en: "Market State", ru: "Состояние рынка" },
  marketStateDesc: { en: "Price, funding, OI, liquidity and flow normalized into one tradable context.", ru: "Цена, funding, OI, ликвидность и поток объединены в единый контекст рынка." },
  riskLayer: { en: "Risk Gate", ru: "Риск-контроль" },
  riskLayerDesc: { en: "Size, leverage, concentration and personal drawdown checked before the trade.", ru: "Размер, плечо, концентрация и личная просадка проверяются до сделки." },
  behaviorLayer: { en: "Behavior", ru: "Поведение" },
  behaviorLayerDesc: { en: "Loss streaks, size escalation and post-loss behavior are part of the decision.", ru: "Серии убытков, рост размера и поведение после потерь становятся частью решения." },
  outcomeLoop: { en: "Outcome Loop", ru: "Цикл обучения" },
  outcomeLoopDesc: { en: "Good decisions are separated from lucky outcomes, then fed back into your baseline.", ru: "Хорошее решение отделяется от случайно хорошего результата и возвращается в вашу персональную модель." },
  decisionCommand: { en: "Decision Command", ru: "Командный центр решений" },
  commandKicker: { en: "VETO / DECISION COMMAND", ru: "VETO / КОМАНДНЫЙ ЦЕНТР" },
  commandHero: { en: "Interrogate the trade before the market does.", ru: "Проверьте сделку до того, как рынок проверит вас." },
  safeMode: { en: "Market feed is warming up. VETO stays operational in safe mode instead of crashing.", ru: "Поток рынка запускается. VETO остаётся в безопасном режиме и не падает при холодном старте." },
  regime: { en: "VETO regime", ru: "Режим VETO" },
  equity: { en: "Equity", ru: "Капитал" },
  unrealized: { en: "Unrealized", ru: "Нереализ. P&L" },
  lossStreak: { en: "Loss streak", ru: "Серия убытков" },
  dailyDd: { en: "Daily DD", ru: "Просадка за день" },
  personalModel: { en: "Personal model", ru: "Персональная модель" },
  marketAperture: { en: "Market aperture", ru: "Рыночная апертура" },
  marketApertureSub: { en: "Live context · choose an asset to move the decision surface", ru: "Live-контекст · выберите актив, чтобы перестроить решение" },
  liveContext: { en: "Live context", ru: "Live-контекст" },
  portfolioLive: { en: "Portfolio live", ru: "Портфель live" },
  buildDecision: { en: "Build decision", ru: "Собрать решение" },
  structureFirst: { en: "Structure first, conviction second", ru: "Сначала структура, потом убеждённость" },
  vetoCheck: { en: "VETO check", ru: "Проверка VETO" },
  vetoCheckSub: { en: "Market + structure + portfolio + behavior", ru: "Рынок + структура + портфель + поведение" },
  decisionQuality: { en: "Decision quality", ru: "Качество решения" },
  riskReward: { en: "Risk / Reward", ru: "Риск / Доходность" },
  applySafer: { en: "APPLY SAFER PLAN", ru: "ПРИМЕНИТЬ БЕЗОПАСНЫЙ ПЛАН" },
  saveDecision: { en: "SAVE DECISION SNAPSHOT", ru: "СОХРАНИТЬ СНИМОК РЕШЕНИЯ" },
  saved: { en: "DECISION SNAPSHOT SAVED", ru: "СНИМОК РЕШЕНИЯ СОХРАНЁН" },
  liveEntry: { en: "Live entry", ru: "Цена входа" },
  size: { en: "Size", ru: "Размер" },
  stop: { en: "Stop", ru: "Стоп" },
  target: { en: "Target", ru: "Цель" },
  leverage: { en: "Leverage", ru: "Плечо" },
  thesis: { en: "Thesis", ru: "Тезис" },
  invalidation: { en: "Invalidation", ru: "Инвалидация" },
  asset: { en: "Asset", ru: "Актив" },
  price: { en: "Price", ru: "Цена" },
  funding: { en: "Funding", ru: "Funding" },
  liquidity: { en: "Liquidity", ru: "Ликвидность" },
  opportunityScore: { en: "Opportunity", ru: "Возможность" },
  attention: { en: "VETO Attention", ru: "VETO Attention" },
  attentionSub: { en: "What deserves your attention now", ru: "Что требует внимания прямо сейчас" },
  discipline: { en: "Discipline state", ru: "Состояние дисциплины" },
  riskBudget: { en: "Risk budget", ru: "Риск-бюджет" },
  marketPressure: { en: "Market pressure", ru: "Давление рынка" },
  nextBestAction: { en: "Next best action", ru: "Следующее действие" },
  aiTitle: { en: "VETO AI", ru: "VETO AI" },
  aiSub: { en: "Ask about risk, behavior, portfolio and market context.", ru: "Спросите о риске, поведении, портфеле или контексте рынка." },
  language: { en: "Language", ru: "Язык", es: "Idioma", de: "Sprache", fr: "Langue", pt: "Idioma", tr: "Dil", ar: "اللغة", zh: "语言", ja: "言語", ko: "언어", uk: "Мова", hi: "भाषा", id: "Bahasa" },
};

type I18nContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
};
const I18nContext = createContext<I18nContextValue | null>(null);

function inferBrowserLocale(): Locale {
  const candidates = typeof navigator === "undefined" ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const candidate of candidates) {
    const normalized = candidate.toLowerCase();
    const base = normalized.split("-")[0];
    if (isLocale(base)) return base;
  }
  return "en";
}

export function I18nProvider({ children, urlLocale, documentLocale, onLocaleChange }: {
  children: ReactNode;
  urlLocale?: Locale | undefined;
  documentLocale?: Locale | "hy" | undefined;
  onLocaleChange?: ((locale: Locale) => void) | undefined;
}) {
  const [preferredLocale, setLocaleState] = useState<Locale>("en");
  const locale = urlLocale ?? preferredLocale;
  const htmlLocale = documentLocale ?? locale;
  useEffect(() => {
    const stored = window.localStorage.getItem("veto-locale");
    setLocaleState(isLocale(stored) ? stored : inferBrowserLocale());
  }, []);
  useEffect(() => {
    document.documentElement.lang = htmlLocale;
    document.documentElement.dir = localeDirection(locale);
  }, [htmlLocale, locale]);
  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try { window.localStorage.setItem("veto-locale", next); } catch { /* Optional persistence. */ }
    onLocaleChange?.(next);
  }, [onLocaleChange]);
  const value = useMemo(
    () => ({ locale, setLocale, t: (key: string) => DICT[key]?.[locale] ?? DICT[key]?.en ?? key }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
