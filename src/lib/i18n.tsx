import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Locale = "en" | "ru";

type Dict = Record<string, { en: string; ru: string }>;

const DICT: Dict = {
  command: { en: "Command", ru: "Командный центр" },
  myVeto: { en: "My VETO", ru: "Мой VETO" },
  markets: { en: "Markets", ru: "Рынки" },
  execution: { en: "Execution", ru: "Исполнение" },
  botControl: { en: "Bot Control", ru: "Боты и исполнение" },
  opportunity: { en: "Opportunity", ru: "Возможности" },
  orderFlow: { en: "Order Flow", ru: "Поток ордеров" },
  portfolio: { en: "Portfolio", ru: "Портфель" },
  riskGate: { en: "Risk Gate", ru: "Риск-контроль" },
  journal: { en: "Journal", ru: "Журнал" },
  behavior: { en: "Behavior", ru: "Поведение" },
  decisionMemory: { en: "Decision Memory", ru: "Память решений" },
  strategyPlaybooks: { en: "Strategy Playbooks", ru: "Торговые сценарии" },
  performance: { en: "Performance", ru: "Результаты" },
  edgeLab: { en: "Edge Lab", ru: "Лаборатория edge" },
  vetoAi: { en: "VETO AI", ru: "VETO AI" },
  account: { en: "Account", ru: "Аккаунт" },
  runtime: { en: "Runtime", ru: "Состояние системы" },
  alerts: { en: "Alerts", ru: "Алерты" },
  rules: { en: "Rules", ru: "Правила" },
  modelGovernance: { en: "Model Governance", ru: "Управление моделями" },
  dataSources: { en: "Data Sources", ru: "Источники данных" },
  decisionNetwork: { en: "Decision Network", ru: "Сеть решений" },
  settings: { en: "Settings", ru: "Настройки" },
  workspace: { en: "Decision System", ru: "Система решений" },
  operations: { en: "Operations", ru: "Операции" },
  search: { en: "Ask VETO or search any market…", ru: "Спросить VETO или найти рынок…" },
  systemLive: { en: "SYSTEM LIVE", ru: "СИСТЕМА LIVE" },
  demo: { en: "Read-only intelligence", ru: "Только чтение" },
  headline: {
    en: "The layer between market noise and your next mistake.",
    ru: "Слой между рыночным шумом и вашей следующей ошибкой.",
  },
  landingSub: {
    en: "VETO combines market structure, portfolio exposure and your own trading behavior into one decision surface — before capital is committed.",
    ru: "VETO объединяет структуру рынка, риск портфеля и ваше торговое поведение в одну систему решений — до того, как капитал окажется под риском.",
  },
  openCommand: { en: "Open Decision Command", ru: "Открыть командный центр" },
  exploreSystem: { en: "Explore the system", ru: "Изучить систему" },
  liveIntelligence: {
    en: "Live intelligence · read-only execution context",
    ru: "Live intelligence · контекст исполнения без доступа к средствам",
  },
  marketState: { en: "Market State", ru: "Состояние рынка" },
  marketStateDesc: {
    en: "Price, funding, OI, liquidity and flow normalized into one tradable context.",
    ru: "Цена, funding, OI, ликвидность и поток объединены в единый контекст рынка.",
  },
  riskLayer: { en: "Risk Gate", ru: "Риск-контроль" },
  riskLayerDesc: {
    en: "Size, leverage, concentration and personal drawdown checked before the trade.",
    ru: "Размер, плечо, концентрация и личная просадка проверяются до сделки.",
  },
  behaviorLayer: { en: "Behavior", ru: "Поведение" },
  behaviorLayerDesc: {
    en: "Loss streaks, size escalation and post-loss behavior are part of the decision.",
    ru: "Серии убытков, рост размера и поведение после потерь становятся частью решения.",
  },
  outcomeLoop: { en: "Outcome Loop", ru: "Цикл обучения" },
  outcomeLoopDesc: {
    en: "Good decisions are separated from lucky outcomes, then fed back into your baseline.",
    ru: "Хорошее решение отделяется от случайно хорошего результата и возвращается в вашу персональную модель.",
  },
  decisionCommand: { en: "Decision Command", ru: "Командный центр решений" },
  commandKicker: { en: "VETO / DECISION COMMAND", ru: "VETO / КОМАНДНЫЙ ЦЕНТР" },
  commandHero: {
    en: "Interrogate the trade before the market does.",
    ru: "Проверьте сделку до того, как рынок проверит вас.",
  },
  safeMode: {
    en: "Market feed is warming up. VETO stays operational in safe mode instead of crashing.",
    ru: "Поток рынка запускается. VETO остаётся в безопасном режиме и не падает при холодном старте.",
  },
  regime: { en: "VETO regime", ru: "Режим VETO" },
  equity: { en: "Equity", ru: "Капитал" },
  unrealized: { en: "Unrealized", ru: "Нереализ. P&L" },
  lossStreak: { en: "Loss streak", ru: "Серия убытков" },
  dailyDd: { en: "Daily DD", ru: "Просадка за день" },
  personalModel: { en: "Personal model", ru: "Персональная модель" },
  marketAperture: { en: "Market aperture", ru: "Рыночная апертура" },
  marketApertureSub: {
    en: "Live context · choose an asset to move the decision surface",
    ru: "Live-контекст · выберите актив, чтобы перестроить решение",
  },
  liveContext: { en: "Live context", ru: "Live-контекст" },
  portfolioLive: { en: "Portfolio live", ru: "Портфель live" },
  buildDecision: { en: "Build decision", ru: "Собрать решение" },
  structureFirst: {
    en: "Structure first, conviction second",
    ru: "Сначала структура, потом убеждённость",
  },
  vetoCheck: { en: "VETO check", ru: "Проверка VETO" },
  vetoCheckSub: {
    en: "Market + structure + portfolio + behavior",
    ru: "Рынок + структура + портфель + поведение",
  },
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
  aiSub: {
    en: "Ask about risk, behavior, portfolio and market context.",
    ru: "Спросите о риске, поведении, портфеле или контексте рынка.",
  },
  language: { en: "Language", ru: "Язык" },
};

type I18nContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
};
const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");
  useEffect(() => {
    const stored = window.localStorage.getItem("veto-locale") as Locale | null;
    if (stored === "ru" || stored === "en") setLocaleState(stored);
    else if (navigator.language.toLowerCase().startsWith("ru")) setLocaleState("ru");
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const setLocale = (next: Locale) => {
    setLocaleState(next);
    window.localStorage.setItem("veto-locale", next);
  };
  const value = useMemo(
    () => ({ locale, setLocale, t: (key: string) => DICT[key]?.[locale] ?? key }),
    [locale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
