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
  | "id"
  | "it"
  | "vi";

export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_OPTIONS: ReadonlyArray<{ code: Locale; label: string; short: string; flag: string }> = [
  { code: "en", label: "English", short: "EN", flag: "🇬🇧" },
  { code: "ru", label: "Русский", short: "RU", flag: "🇷🇺" },
  { code: "es", label: "Español", short: "ES", flag: "🇪🇸" },
  { code: "de", label: "Deutsch", short: "DE", flag: "🇩🇪" },
  { code: "fr", label: "Français", short: "FR", flag: "🇫🇷" },
  { code: "pt", label: "Português", short: "PT", flag: "🇵🇹" },
  { code: "tr", label: "Türkçe", short: "TR", flag: "🇹🇷" },
  { code: "ar", label: "العربية", short: "AR", flag: "🇸🇦" },
  { code: "zh", label: "中文", short: "ZH", flag: "🇨🇳" },
  { code: "ja", label: "日本語", short: "JA", flag: "🇯🇵" },
  { code: "ko", label: "한국어", short: "KO", flag: "🇰🇷" },
  { code: "uk", label: "Українська", short: "UK", flag: "🇺🇦" },
  { code: "hi", label: "हिन्दी", short: "HI", flag: "🇮🇳" },
  { code: "id", label: "Bahasa Indonesia", short: "ID", flag: "🇮🇩" },
  { code: "it", label: "Italiano", short: "IT", flag: "🇮🇹" },
  { code: "vi", label: "Tiếng Việt", short: "VI", flag: "🇻🇳" },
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
  chartNavCharts: { en: "Charts", ru: "Графики", es: "Gráficos", de: "Charts", fr: "Graphiques", pt: "Gráficos", tr: "Grafikler", ar: "الرسوم البيانية", zh: "图表", ja: "チャート", ko: "차트", uk: "Графіки", hi: "चार्ट", id: "Grafik", it: "Grafici", vi: "Biểu đồ" },
  chartNavBots: { en: "Bots", ru: "Боты", es: "Bots", de: "Bots", fr: "Robots", pt: "Bots", tr: "Botlar", ar: "الروبوتات", zh: "交易机器人", ja: "ボット", ko: "봇", uk: "Боти", hi: "बॉट", id: "Bot", it: "Bot", vi: "Bot" },
  chartNavAcademy: { en: "Academy", ru: "Академия", es: "Academia", de: "Akademie", fr: "Académie", pt: "Academia", tr: "Akademi", ar: "الأكاديمية", zh: "学院", ja: "アカデミー", ko: "아카데미", uk: "Академія", hi: "अकादमी", id: "Akademi", it: "Accademia", vi: "Học viện" },
  chartNavCommunity: { en: "Community", ru: "Сообщество", es: "Comunidad", de: "Community", fr: "Communauté", pt: "Comunidade", tr: "Topluluk", ar: "المجتمع", zh: "社区", ja: "コミュニティ", ko: "커뮤니티", uk: "Спільнота", hi: "समुदाय", id: "Komunitas", it: "Community", vi: "Cộng đồng" },
  chartNavHelp: { en: "Help", ru: "Помощь", es: "Ayuda", de: "Hilfe", fr: "Aide", pt: "Ajuda", tr: "Yardım", ar: "المساعدة", zh: "帮助", ja: "ヘルプ", ko: "도움말", uk: "Допомога", hi: "मदद", id: "Bantuan", it: "Aiuto", vi: "Trợ giúp" },
  chartNavPricing: { en: "Pricing", ru: "Тарифы", es: "Precios", de: "Preise", fr: "Tarifs", pt: "Preços", tr: "Fiyatlar", ar: "الأسعار", zh: "价格", ja: "料金", ko: "요금", uk: "Тарифи", hi: "मूल्य", id: "Harga", it: "Prezzi", vi: "Bảng giá" },
  chartNavAccount: { en: "Account", ru: "Кабинет", es: "Cuenta", de: "Konto", fr: "Compte", pt: "Conta", tr: "Hesap", ar: "الحساب", zh: "账户", ja: "アカウント", ko: "계정", uk: "Кабінет", hi: "खाता", id: "Akun", it: "Account", vi: "Tài khoản" },
  chartNavMore: { en: "More", ru: "Ещё", es: "Más", de: "Mehr", fr: "Plus", pt: "Mais", tr: "Diğer", ar: "المزيد", zh: "更多", ja: "もっと見る", ko: "더 보기", uk: "Ще", hi: "और", id: "Lainnya", it: "Altro", vi: "Thêm" },
  chartNavSections: { en: "Platform navigation", ru: "Разделы платформы", es: "Secciones de la plataforma", de: "Plattform-Navigation", fr: "Navigation de la plateforme", pt: "Navegação da plataforma", tr: "Platform menüsü", ar: "التنقل في المنصة", zh: "平台导航", ja: "プラットフォームナビ", ko: "플랫폼 메뉴", uk: "Розділи платформи", hi: "प्लेटफ़ॉर्म नेविगेशन", id: "Navigasi platform", it: "Navigazione piattaforma", vi: "Điều hướng nền tảng" },
  chartNavClose: { en: "Close", ru: "Закрыть", es: "Cerrar", de: "Schließen", fr: "Fermer", pt: "Fechar", tr: "Kapat", ar: "إغلاق", zh: "关闭", ja: "閉じる", ko: "닫기", uk: "Закрити", hi: "बंद करें", id: "Tutup", it: "Chiudi", vi: "Đóng" },
  chartNavMyAccount: { en: "My account", ru: "Личный кабинет", es: "Mi cuenta", de: "Mein Konto", fr: "Mon compte", pt: "Minha conta", tr: "Hesabım", ar: "حسابي", zh: "我的账户", ja: "マイアカウント", ko: "내 계정", uk: "Мій кабінет", hi: "मेरा खाता", id: "Akun saya", it: "Il mio account", vi: "Tài khoản của tôi" },
  accountAuthFallback: { en: "Sign-in verified. Additional account data is temporarily unavailable.", ru: "Вход подтверждён. Дополнительные данные кабинета временно недоступны." },
  accountEmailRequired: { en: "Enter a valid email address.", ru: "Укажите корректный email." },
  accountOtpWait: { en: "Another email cannot be sent yet. Wait until the timer ends.", ru: "Повторная отправка пока недоступна. Дождитесь окончания таймера." },
  accountOtpIncomplete: { en: "Enter the complete 6- or 8-digit code from the email.", ru: "Введите полный код из письма — 6 или 8 цифр." },
  accountVerifyFailed: { en: "Unable to verify this user.", ru: "Не удалось подтвердить пользователя." },
  accountWelcome: { en: "Email confirmed. Welcome to your VETO account.", ru: "Email подтверждён. Добро пожаловать в личный кабинет VETO." },
  accountNameLimit: { en: "Display name must be 48 characters or fewer.", ru: "Максимум 48 символов." },
  accountProfileSaved: { en: "Profile saved.", ru: "Профиль сохранён." },
  accountWatchUnsupported: { en: "This market format is not yet supported in your account.", ru: "Этот формат рынка пока не поддерживается в персональном кабинете." },
  accountWatchSaved: { en: "This market is already in your watchlist.", ru: "Рынок уже добавлен в избранное." },
  accountWatchLimit: { en: "Up to 30 watchlist markets are supported per account.", ru: "Для одного аккаунта доступно до 30 избранных рынков." },
  accountWatchUnavailable: { en: "Unable to verify the exchange catalog. Try again after reconnecting.", ru: "Не удалось проверить каталог биржи. Повторите попытку при восстановлении соединения." },
  accountWatchNotFound: { en: "The instrument is not in the current Hyperliquid catalog. Choose an available market.", ru: "Инструмент не подтверждён текущим каталогом Hyperliquid. Выберите доступный рынок." },
  accountSignedOut: { en: "You signed out. Your session has ended.", ru: "Вы вышли из аккаунта. Сессия завершена." },
  chartFooterQuickStart: { en: "Quick start", ru: "Быстрый старт", es: "Inicio rápido", de: "Schnellstart", fr: "Démarrage rapide", pt: "Início rápido", tr: "Hızlı başlangıç", ar: "بدء سريع", zh: "快速入门", ja: "クイックスタート", ko: "빠른 시작", uk: "Швидкий старт", hi: "त्वरित शुरुआत", id: "Mulai cepat", it: "Guida rapida", vi: "Bắt đầu nhanh" },
  chartFooterFAQ: { en: "FAQ", ru: "Частые вопросы", es: "Preguntas frecuentes", de: "Häufige Fragen", fr: "Questions fréquentes", pt: "Perguntas frequentes", tr: "Sık sorulan sorular", ar: "الأسئلة الشائعة", zh: "常见问题", ja: "よくある質問", ko: "자주 묻는 질문", uk: "Поширені запитання", hi: "अक्सर पूछे जाने वाले प्रश्न", id: "Pertanyaan umum", it: "Domande frequenti", vi: "Câu hỏi thường gặp" },
  chartFooterStatus: { en: "System status", ru: "Состояние сервиса", es: "Estado del sistema", de: "Systemstatus", fr: "État du système", pt: "Estado do sistema", tr: "Sistem durumu", ar: "حالة النظام", zh: "系统状态", ja: "システム状況", ko: "시스템 상태", uk: "Стан системи", hi: "सिस्टम की स्थिति", id: "Status sistem", it: "Stato del sistema", vi: "Trạng thái hệ thống" },
  chartFooterPrivacy: { en: "Privacy", ru: "Конфиденциальность", es: "Privacidad", de: "Datenschutz", fr: "Confidentialité", pt: "Privacidade", tr: "Gizlilik", ar: "الخصوصية", zh: "隐私", ja: "プライバシー", ko: "개인정보 보호", uk: "Конфіденційність", hi: "गोपनीयता", id: "Privasi", it: "Privacy", vi: "Quyền riêng tư" },
  chartFooterTerms: { en: "Terms", ru: "Условия", es: "Condiciones", de: "Nutzungsbedingungen", fr: "Conditions", pt: "Termos", tr: "Koşullar", ar: "الشروط", zh: "条款", ja: "利用規約", ko: "이용약관", uk: "Умови", hi: "शर्तें", id: "Ketentuan", it: "Condizioni", vi: "Điều khoản" },
  chartFooterRisk: { en: "Risk disclosure", ru: "Раскрытие рисков", es: "Divulgación de riesgos", de: "Risikohinweise", fr: "Information sur les risques", pt: "Divulgação de riscos", tr: "Risk bildirimi", ar: "الإفصاح عن المخاطر", zh: "风险披露", ja: "リスク開示", ko: "위험 고지", uk: "Розкриття ризиків", hi: "जोखिम प्रकटीकरण", id: "Pengungkapan risiko", it: "Informativa sui rischi", vi: "Công bố rủi ro" },
  chartFooterDirectory: { en: "Help and platform information", ru: "Помощь и информация о платформе", es: "Ayuda e información de la plataforma", de: "Hilfe und Plattforminformationen", fr: "Aide et informations sur la plateforme", pt: "Ajuda e informações sobre a plataforma", tr: "Yardım ve platform bilgileri", ar: "المساعدة ومعلومات المنصة", zh: "帮助与平台信息", ja: "ヘルプとプラットフォーム情報", ko: "도움말 및 플랫폼 정보", uk: "Допомога та інформація про платформу", hi: "सहायता और प्लेटफ़ॉर्म की जानकारी", id: "Bantuan dan informasi platform", it: "Guida e informazioni sulla piattaforma", vi: "Trợ giúp và thông tin nền tảng" },
  languagePreference: { en: "INTERFACE LANGUAGE", ru: "ЯЗЫК ИНТЕРФЕЙСА", es: "IDIOMA DE LA INTERFAZ", de: "OBERFLÄCHENSPRACHE", fr: "LANGUE DE L’INTERFACE", pt: "IDIOMA DA INTERFACE", tr: "ARAYÜZ DİLİ", ar: "لغة الواجهة", zh: "界面语言", ja: "表示言語", ko: "인터페이스 언어", uk: "МОВА ІНТЕРФЕЙСУ", hi: "इंटरफ़ेस की भाषा", id: "BAHASA ANTARMUKA", it: "LINGUA DELL’INTERFACCIA", vi: "NGÔN NGỮ GIAO DIỆN" },
  languageScopeHelp: { en: "English and Russian sync with your profile. Other languages are saved on this device.", ru: "Русский и английский синхронизируются с профилем. Остальные языки сохраняются на этом устройстве.", es: "El inglés y el ruso se sincronizan con tu perfil. Los demás idiomas se guardan en este dispositivo.", de: "Englisch und Russisch werden mit deinem Profil synchronisiert. Weitere Sprachen bleiben auf diesem Gerät gespeichert.", fr: "L’anglais et le russe se synchronisent avec votre profil. Les autres langues sont enregistrées sur cet appareil.", pt: "Inglês e russo são sincronizados com o perfil. Os outros idiomas ficam guardados neste dispositivo.", tr: "İngilizce ve Rusça profilinizle eşitlenir. Diğer diller bu cihazda kaydedilir.", ar: "تتم مزامنة الإنجليزية والروسية مع ملفك الشخصي. تُحفظ اللغات الأخرى على هذا الجهاز.", zh: "英语和俄语与个人资料同步，其他语言仅保存在此设备上。", ja: "英語とロシア語はプロフィールと同期します。その他の言語はこの端末に保存されます。", ko: "영어와 러시아어는 프로필과 동기화됩니다. 다른 언어는 이 기기에 저장됩니다.", uk: "Англійська та російська синхронізуються з профілем. Інші мови зберігаються на цьому пристрої.", hi: "अंग्रेज़ी और रूसी आपकी प्रोफ़ाइल से सिंक होती हैं। अन्य भाषाएँ इस डिवाइस पर सहेजी जाती हैं।", id: "Bahasa Inggris dan Rusia disinkronkan ke profil. Bahasa lain disimpan di perangkat ini.", it: "Inglese e russo si sincronizzano con il profilo. Le altre lingue vengono salvate su questo dispositivo.", vi: "Tiếng Anh và tiếng Nga được đồng bộ với hồ sơ. Các ngôn ngữ khác được lưu trên thiết bị này." },
  languageSavedDevice: { en: "Language preference saved on this device.", ru: "Выбранный язык сохранён на этом устройстве.", es: "Idioma guardado en este dispositivo.", de: "Spracheinstellung auf diesem Gerät gespeichert.", fr: "Langue enregistrée sur cet appareil.", pt: "Idioma guardado neste dispositivo.", tr: "Dil tercihi bu cihaza kaydedildi.", ar: "تم حفظ اللغة على هذا الجهاز.", zh: "语言偏好已保存在此设备上。", ja: "言語設定をこの端末に保存しました。", ko: "언어 설정이 이 기기에 저장되었습니다.", uk: "Мову збережено на цьому пристрої.", hi: "भाषा की सेटिंग इस डिवाइस पर सहेजी गई।", id: "Pilihan bahasa disimpan di perangkat ini.", it: "Preferenza della lingua salvata su questo dispositivo.", vi: "Đã lưu ngôn ngữ trên thiết bị này." },
  language: { en: "Language", ru: "Язык", es: "Idioma", de: "Sprache", fr: "Langue", pt: "Idioma", tr: "Dil", ar: "اللغة", zh: "语言", ja: "言語", ko: "언어", uk: "Мова", hi: "भाषा", id: "Bahasa", it: "Lingua", vi: "Ngôn ngữ" },
};

export function translate(key: string, locale: Locale): string {
  return DICT[key]?.[locale] ?? DICT[key]?.en ?? key;
}

/** Use current document language for async callbacks without coupling them to profile refetches. */
export function translateDocument(key: string): string {
  const current = typeof document !== "undefined" ? document.documentElement.lang : DEFAULT_LOCALE;
  return translate(key, isLocale(current) ? current : DEFAULT_LOCALE);
}

type I18nContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
};
const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children, urlLocale, documentLocale, onLocaleChange }: {
  children: ReactNode;
  urlLocale?: Locale | undefined;
  documentLocale?: Locale | "hy" | undefined;
  onLocaleChange?: ((locale: Locale) => void) | undefined;
}) {
  // Unspecified public URLs open in English. A prior explicit choice wins locally.
  const [preferredLocale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  const locale = urlLocale ?? preferredLocale;
  const htmlLocale = documentLocale ?? locale;
  useEffect(() => {
    let stored: string | null = null;
    try { stored = window.localStorage.getItem("veto-locale"); } catch { /* Storage can be blocked. */ }
    const preferred = isLocale(stored) ? stored : DEFAULT_LOCALE;
    setLocaleState(preferred);
    // Align canonical URL and SEO after restoring a previous explicit choice.
    // Do not override an explicit ?lang=... or Academy's special Armenian route.
    if (!urlLocale && preferred !== DEFAULT_LOCALE) onLocaleChange?.(preferred);
    // Initial hydration only: route changes are handled by urlLocale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    // Explicit shared URLs are authoritative and become the user's choice
    // for later internal links. Academy's special Armenian mode stays scoped.
    if (!urlLocale || documentLocale === "hy") return;
    setLocaleState(urlLocale);
    try { window.localStorage.setItem("veto-locale", urlLocale); }
    catch { /* Continue without persistence when storage is blocked. */ }
  }, [urlLocale, documentLocale]);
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
    () => ({ locale, setLocale, t: (key: string) => translate(key, locale) }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Optional locale context for isolated previews/tests that mount a panel without the root shell. */
export function useOptionalI18n() {
  return useContext(I18nContext);
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
