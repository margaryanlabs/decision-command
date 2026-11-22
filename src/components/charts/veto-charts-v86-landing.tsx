import { useEffect, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { chartsPriceUsd, type ChartsPlanId } from "@/domain/veto-charts-commerce";
import {
  parseChartsCheckoutAvailability, verifiedChartsRenewalHref, type EnabledChartsCheckoutPlan,
} from "@/domain/veto-charts-billing-availability";
import { useI18n } from "@/lib/i18n";
import { VetoLanguageSwitcher } from "@/components/charts/veto-language-switcher";
import { trackProductEvent } from "@/lib/product-analytics";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoKineticIntelligence } from "./veto-kinetic-intelligence";
import { VetoLandingChartExplorer } from "./veto-landing-chart-explorer";
import { VetoHelixKineticStory } from "./veto-helix-kinetic-story";
import {
  VetoLandingDecision, VetoLandingEye, VetoLandingHelix, VetoLandingPaper,
  VetoLandingRisk, VetoLandingWorkflow,
} from "./veto-landing-product-scenes";
import "./veto-charts-v93-chart-first.css";
import "./veto-charts-v106-landing-rebuild.css";
import "./veto-charts-v107-research-motion.css";
import "./veto-charts-v108-intelligence-ui.css";
import "./veto-charts-v109-cinematic-research.css";
import "./veto-landing-editorial.css";
import "./veto-landing-flagship.css";
import "./veto-landing-cinematic-polish.css";
import "./veto-landing-helix-chart-ux.css";
import "./veto-kinetic-intelligence.css";
import "./veto-landing-film.css";
import "./veto-landing-film-v2.css";

const existingUserOnly = import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_ONLY"] === "true" ||
  import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_QA"] === "true";

const translations = {
  en: {
    lead: "Understand the market.", challenge: "Challenge the decision.", control: "Control the execution.",
    description: "Chart digital asset markets, test your thesis against the evidence and define the risk before you execute.",
    charts: "Explore VETO Charts", helix: "Discover HELIX Private", replay: "Explore the chart demo",
    final: "Start with the market.", finalBody: "Open the terminal. Save your workspace when you’re ready.",
    account: "Open my account", login: "Sign in", register: "Create an account",
  },
  ru: {
    lead: "Пойми рынок.", challenge: "Проверь решение.", control: "Контролируй исполнение.",
    description: "Изучайте графики цифровых активов, проверяйте гипотезы по рыночным данным и оценивайте риск до исполнения.",
    charts: "Открыть VETO Charts", helix: "Узнать о HELIX Private", replay: "Попробовать график",
    final: "Начните с рынка.", finalBody: "Откройте терминал. Когда будете готовы, сохраните рабочее пространство в аккаунте.",
    account: "Открыть кабинет", login: "Войти", register: "Создать аккаунт",
  },
  es: {
    lead: "Entiende el mercado.",
    challenge: "Cuestiona la decisión.",
    control: "Controla la ejecución.",
    description: "Analiza los mercados de activos digitales, contrasta tu hipótesis con la evidencia y define el riesgo antes de operar.",
    charts: "Explorar VETO Charts",
    helix: "Descubrir HELIX Private",
    replay: "Explorar la demo del gráfico",
    final: "Empieza por el mercado.",
    finalBody: "Abre el terminal. Guarda tu espacio de trabajo cuando estés listo.",
    account: "Abrir mi cuenta",
    login: "Iniciar sesión",
    register: "Crear cuenta",
  },
  de: {
    lead: "Verstehe den Markt.",
    challenge: "Hinterfrage die Entscheidung.",
    control: "Kontrolliere die Ausführung.",
    description: "Analysiere Märkte für digitale Vermögenswerte, prüfe deine These anhand von Daten und bestimme das Risiko vor der Ausführung.",
    charts: "VETO Charts entdecken",
    helix: "HELIX Private entdecken",
    replay: "Chart-Demo erkunden",
    final: "Beginne beim Markt.",
    finalBody: "Öffne das Terminal. Speichere deinen Arbeitsbereich, wenn du bereit bist.",
    account: "Mein Konto öffnen",
    login: "Anmelden",
    register: "Konto erstellen",
  },
  fr: {
    lead: "Comprenez le marché.",
    challenge: "Remettez la décision à l'épreuve.",
    control: "Maîtrisez l'exécution.",
    description: "Analysez les marchés d'actifs numériques, confrontez votre hypothèse aux données et définissez le risque avant toute exécution.",
    charts: "Découvrir VETO Charts",
    helix: "Découvrir HELIX Private",
    replay: "Explorer la démo du graphique",
    final: "Commencez par le marché.",
    finalBody: "Ouvrez le terminal. Enregistrez votre espace de travail quand vous êtes prêt.",
    account: "Ouvrir mon compte",
    login: "Se connecter",
    register: "Créer un compte",
  },
  pt: {
    lead: "Entenda o mercado.",
    challenge: "Questione a decisão.",
    control: "Controle a execução.",
    description: "Analise mercados de ativos digitais, confronte sua hipótese com evidências e defina o risco antes de executar.",
    charts: "Explorar VETO Charts",
    helix: "Conhecer HELIX Private",
    replay: "Explorar a demonstração do gráfico",
    final: "Comece pelo mercado.",
    finalBody: "Abra o terminal. Salve seu espaço de trabalho quando estiver pronto.",
    account: "Abrir minha conta",
    login: "Entrar",
    register: "Criar conta",
  },
  tr: {
    lead: "Piyasayı anlayın.",
    challenge: "Kararı sorgulayın.",
    control: "İşlemi kontrol edin.",
    description: "Dijital varlık piyasalarını analiz edin, tezinizi kanıtlarla sınayın ve işlemden önce riski belirleyin.",
    charts: "VETO Charts'ı keşfet",
    helix: "HELIX Private'ı keşfet",
    replay: "Grafik demosunu incele",
    final: "Piyasadan başlayın.",
    finalBody: "Terminali açın. Hazır olduğunuzda çalışma alanınızı kaydedin.",
    account: "Hesabımı aç",
    login: "Giriş yap",
    register: "Hesap oluştur",
  },
  ar: {
    lead: "افهم السوق.",
    challenge: "اختبر القرار.",
    control: "تحكّم في التنفيذ.",
    description: "حلّل أسواق الأصول الرقمية، واختبر فرضيتك مقابل الأدلة، وحدّد المخاطر قبل التنفيذ.",
    charts: "استكشف VETO Charts",
    helix: "تعرّف على HELIX Private",
    replay: "استكشف العرض التجريبي للرسم البياني",
    final: "ابدأ بالسوق.",
    finalBody: "افتح منصة التداول، واحفظ مساحة عملك عندما تصبح جاهزًا.",
    account: "افتح حسابي",
    login: "تسجيل الدخول",
    register: "إنشاء حساب",
  },
  zh: {
    lead: "看懂市场。",
    challenge: "检验决策。",
    control: "掌控执行。",
    description: "分析数字资产市场，以证据验证交易假设，并在执行前明确风险。",
    charts: "探索 VETO Charts",
    helix: "了解 HELIX Private",
    replay: "查看图表演示",
    final: "从市场开始。",
    finalBody: "打开终端，准备好后保存您的工作区。",
    account: "打开我的账户",
    login: "登录",
    register: "创建账户",
  },
  ja: {
    lead: "市場を理解する。",
    challenge: "意思決定を検証する。",
    control: "執行を管理する。",
    description: "デジタル資産市場を分析し、根拠に照らして仮説を検証し、取引前にリスクを定義します。",
    charts: "VETO Chartsを試す",
    helix: "HELIX Privateについて",
    replay: "チャートデモを見る",
    final: "市場から始めましょう。",
    finalBody: "ターミナルを開き、準備ができたらワークスペースを保存してください。",
    account: "アカウントを開く",
    login: "ログイン",
    register: "アカウント作成",
  },
  ko: {
    lead: "시장을 이해하세요.",
    challenge: "결정을 검증하세요.",
    control: "실행을 통제하세요.",
    description: "디지털 자산 시장을 분석하고 근거를 바탕으로 가설을 검증한 뒤 실행 전에 위험을 정의하세요.",
    charts: "VETO Charts 살펴보기",
    helix: "HELIX Private 알아보기",
    replay: "차트 데모 살펴보기",
    final: "시장에서 시작하세요.",
    finalBody: "터미널을 열고 준비되면 작업 공간을 저장하세요.",
    account: "내 계정 열기",
    login: "로그인",
    register: "계정 만들기",
  },
  uk: {
    lead: "Зрозумій ринок.",
    challenge: "Перевір рішення.",
    control: "Контролюй виконання.",
    description: "Аналізуйте ринки цифрових активів, перевіряйте гіпотези за доказами та визначайте ризик до виконання.",
    charts: "Відкрити VETO Charts",
    helix: "Дізнатися про HELIX Private",
    replay: "Переглянути демо графіка",
    final: "Почніть із ринку.",
    finalBody: "Відкрийте термінал. Збережіть робочий простір, коли будете готові.",
    account: "Відкрити кабінет",
    login: "Увійти",
    register: "Створити акаунт",
  },
  hi: {
    lead: "बाज़ार को समझें।",
    challenge: "निर्णय की जाँच करें।",
    control: "निष्पादन को नियंत्रित करें।",
    description: "डिजिटल एसेट बाज़ारों का विश्लेषण करें, सबूतों से अपनी परिकल्पना जाँचें और ट्रेड से पहले जोखिम तय करें।",
    charts: "VETO Charts देखें",
    helix: "HELIX Private जानें",
    replay: "चार्ट डेमो देखें",
    final: "बाज़ार से शुरू करें।",
    finalBody: "टर्मिनल खोलें। तैयार होने पर अपना कार्यक्षेत्र सहेजें।",
    account: "मेरा खाता खोलें",
    login: "साइन इन करें",
    register: "खाता बनाएँ",
  },
  id: {
    lead: "Pahami pasar.",
    challenge: "Uji keputusan.",
    control: "Kendalikan eksekusi.",
    description: "Analisis pasar aset digital, uji hipotesis dengan bukti, dan tetapkan risiko sebelum mengeksekusi.",
    charts: "Jelajahi VETO Charts",
    helix: "Kenali HELIX Private",
    replay: "Lihat demo grafik",
    final: "Mulai dari pasar.",
    finalBody: "Buka terminal. Simpan ruang kerja saat Anda siap.",
    account: "Buka akun saya",
    login: "Masuk",
    register: "Buat akun",
  },
  it: {
    lead: "Comprendi il mercato.",
    challenge: "Metti alla prova la decisione.",
    control: "Controlla l'esecuzione.",
    description: "Analizza i mercati degli asset digitali, verifica la tua ipotesi con le evidenze e definisci il rischio prima di operare.",
    charts: "Esplora VETO Charts",
    helix: "Scopri HELIX Private",
    replay: "Esplora la demo del grafico",
    final: "Parti dal mercato.",
    finalBody: "Apri il terminale. Salva il tuo spazio di lavoro quando sei pronto.",
    account: "Apri il mio account",
    login: "Accedi",
    register: "Crea un account",
  },
  vi: {
    lead: "Hiểu thị trường.",
    challenge: "Kiểm chứng quyết định.",
    control: "Kiểm soát khớp lệnh.",
    description: "Phân tích thị trường tài sản số, kiểm chứng giả thuyết bằng dữ liệu và xác định rủi ro trước khi giao dịch.",
    charts: "Khám phá VETO Charts",
    helix: "Tìm hiểu HELIX Private",
    replay: "Xem bản demo biểu đồ",
    final: "Bắt đầu từ thị trường.",
    finalBody: "Mở terminal và lưu không gian làm việc khi bạn sẵn sàng.",
    account: "Mở tài khoản của tôi",
    login: "Đăng nhập",
    register: "Tạo tài khoản",
  },
};

function useLandingAccess() {
  const [token, setToken] = useState<string | null>(null);
  const [helixOwnerToken, setHelixOwnerToken] = useState<string | null>(null);
  const [availability, setAvailability] = useState<readonly EnabledChartsCheckoutPlan[] | null>(null);
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    // Give the public first paint priority over the account SDK. Account links
    // have valid guest destinations while the current session is resolved.
    const loadIdentity = () => {
      void import("@/lib/veto-charts-identity").then(({ vetoChartsSupabase }) => {
        if (!active) return;
        const client = vetoChartsSupabase();
        if (!client) return;
        const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
          if (active) setToken(session?.access_token ?? null);
        });
        unsubscribe = () => subscription.unsubscribe();
      }).catch(() => { if (active) setToken(null); });
    };
    const idleSupported = typeof window.requestIdleCallback === "function";
    const task = idleSupported
      ? window.requestIdleCallback(loadIdentity, { timeout: 1_000 })
      : window.setTimeout(loadIdentity, 100);
    return () => {
      active = false;
      if (idleSupported) window.cancelIdleCallback(task);
      else clearTimeout(task);
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    void fetch("/api/vc-billing/availability", { cache: "no-store", signal: controller.signal })
      .then(async response => response.ok ? await response.json() as unknown : null)
      .then(value => { if (!controller.signal.aborted) setAvailability(parseChartsCheckoutAvailability(value)); })
      .catch(() => { if (!controller.signal.aborted) setAvailability(null); })
      .finally(() => clearTimeout(timeout));
    return () => { controller.abort(); clearTimeout(timeout); };
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    void fetch("/api/vc-billing/membership", {
      cache: "no-store", signal: controller.signal, headers: { Authorization: "Bearer " + token },
    }).then(async response => response.ok ? await response.json() : null)
      .then(data => {
        if (!controller.signal.aborted) {
          const active = data?.ok === true && data?.ready === true && data?.active === true &&
            data?.tier === "HELIX" && data?.membership?.tier === "HELIX" &&
            Date.parse(data.membership.activeUntil) > Date.now();
          setHelixOwnerToken(active ? token : null);
        }
      }).catch(() => { if (!controller.signal.aborted) setHelixOwnerToken(null); })
      .finally(() => clearTimeout(timeout));
    return () => { controller.abort(); clearTimeout(timeout); };
  }, [token]);

  return { signedIn: token !== null, helixActive: token !== null && helixOwnerToken === token, availability };
}

const plans = [
  { id: "FREE", name: "Free", en: "Public charts and research", ru: "Открытые графики и исследования" },
  { id: "PLUS", name: "Plus", en: "Decision tools, risk budget and journal", ru: "Карточка решения, бюджет риска и журнал" },
  { id: "PRO", name: "Pro", en: "Strategy Lab and Paper Bot", ru: "Strategy Lab и Paper Bot" },
  { id: "HELIX", name: "HELIX Private", en: "Separate Command Center and Risk Mandate", ru: "Отдельный Command Center и мандат риска" },
] as const;
type LandingPlan = typeof plans[number]["id"];

const ecosystem = [
  { label: "VETO Charts", href: "/veto-charts", en: "Market structure and evidence", ru: "Структура рынка и доказательства" },
  { label: "Strategy Lab", href: "/account?view=quant", en: "Design and test a hypothesis", ru: "Разработка и проверка гипотезы" },
  { label: "Paper Trading", href: "/charts-bots", en: "Model execution on virtual capital", ru: "Симуляция на виртуальном капитале" },
  { label: "Decision Memory", href: "/account?view=journal", en: "Review decisions and results", ru: "Разбор решений и результатов" },
] as const;

export function VetoChartsLanding({ standalone = false }: { standalone?: boolean }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const t = translations[locale];
  const local = (href: string) => localizedPublicHref(href, locale);
  const { signedIn, helixActive, availability } = useLandingAccess();
  const account = signedIn ? "/account" : existingUserOnly ? "/login" : "/register";
  const checkout = (plan: ChartsPlanId) => {
    const path = verifiedChartsRenewalHref(plan, "monthly", availability ?? []);
    return path && (signedIn ? path : account + "?returnTo=" + encodeURIComponent(path));
  };
  const helixCheckout = checkout("HELIX");
  const helixHref = helixActive ? local("/helix-private") : helixCheckout ?? local("/helix-private");
  const destinations: Record<LandingPlan, string> = {
    FREE: local("/veto-charts"), PLUS: checkout("PLUS") ?? local("/pricing"),
    PRO: checkout("PRO") ?? local("/pricing"), HELIX: helixHref,
  };
  const [moduleIndex, selectModule] = useState(0);
  const track = (target: string) => trackProductEvent("cta_click", { surface: "charts_landing", target });
  const activeModule = ecosystem[moduleIndex]!;

  return <div className="vi-platform-landing vc86-landing vc92-cinematic vl-flagship"
    data-v86-landing="true" data-v106-landing="editorial-rebuild" data-v208-visual="true" data-v209-visual="true"
    lang={locale}>
    {standalone && <header className="vl-review-nav">
      <a href="/" aria-label="VETO Intelligence"><img src="/veto-mark.svg" width={26} height={26} alt=""/></a>
      <nav aria-label={ru ? "Разделы VETO Charts" : "VETO Charts sections"}>
        <a href={local("/veto-charts")}>Charts</a>
        <a href={local("/eye-lite")}>Eye Lite</a>
        <a href={local("/pricing")}>{ru ? "Тарифы" : "Pricing"}</a>
      </nav>
      <VetoLanguageSwitcher mode="compact" />
      <a href={account}>{signedIn ? t.account : t.login}</a>
    </header>}
    <main>
      <section className="vl-hero" aria-labelledby="vc86-main-heading">
        <div className="vl-hero-content">
          <p className="vl-kicker"><img src="/veto-mark.svg" width={26} height={26} alt=""/> VETO INTELLIGENCE</p>
          <h1 id="vc86-main-heading"><span>{t.lead}</span><span>{t.challenge}</span><span>{t.control}</span></h1>
          <p className="vl-hero-summary">{t.description}</p>
          <div className="vl-actions">
            <a className="vl-primary" href={local("/veto-charts")} onClick={() => track("terminal")}>{t.charts} <ArrowUpRight size={18} aria-hidden="true"/></a>
            <a className="vl-outline" href="#veto-helix" onClick={() => track("helix_showcase")}>{t.helix} <ArrowDown size={16} aria-hidden="true"/></a>
          </div>
          <a className="vl-text-link vl-hero-demo" href="#capabilities" onClick={() => track("chart_demo")}>{t.replay} <ArrowRight size={15} aria-hidden="true"/></a>
          <div className="vl-hero-proof" aria-label={ru ? "Подход VETO" : "VETO approach"}>
            <span>{ru ? "Источники данных" : "Source-linked markets"}</span>
            <span>{ru ? "Проверка гипотез" : "Challenge before action"}</span>
            <span>{ru ? "Контроль риска" : "Risk before execution"}</span>
          </div>
        </div>
        <div id="capabilities" className="vl-hero-visual vl-charts"
          aria-label={ru ? "Интерактивный график VETO" : "Interactive VETO chart"}>
          <VetoLandingChartExplorer ru={ru}/>
        </div>
      </section>

      <VetoHelixKineticStory ru={ru}/>
      <VetoLandingDecision ru={ru}/>
      <VetoLandingHelix ru={ru} href={helixHref} active={helixActive} purchase={helixCheckout !== null} salesKnown={availability !== null}/>
      <VetoLandingRisk ru={ru}/>
      <VetoLandingPaper ru={ru}/>
      <VetoLandingEye ru={ru}/>
      <VetoLandingWorkflow ru={ru}/>

      <section id="veto-platform" className="vl-section vl-split vl-ecosystem">
        <header className="vl-scene-head">
          <p className="vl-kicker">VETO INTELLIGENCE</p>
          <h2>{ru ? "От графика до журнала." : "From the chart to the journal."}</h2>
          <p>{ru ? "Charts — рабочий терминал, HELIX — отдельное членство. Выберите следующий шаг по сценарию."
            : "Charts is the market workspace. HELIX is a separate membership. Choose where to take the decision next."}</p>
          <nav className="vl-related" aria-label={ru ? "Сервисы VETO" : "VETO resources"}>
            <a href={local("/academy")}>Academy <ArrowUpRight size={14} aria-hidden="true"/></a>
            <a href="/account?view=exchange">Exchange Hub <ArrowUpRight size={14} aria-hidden="true"/></a>
            <a href="/telegram">Telegram Mini App <ArrowUpRight size={14} aria-hidden="true"/></a>
          </nav>
        </header>
        <div className="vl-panel vl-module-panel">
          <VetoKineticIntelligence kind="memory" ru={ru} active={moduleIndex}/>
          <div className="vl-controls" role="group" aria-label={ru ? "Рабочие пространства" : "Product workspaces"}>
            {ecosystem.map((item, index) => <button type="button" key={item.label}
              aria-pressed={moduleIndex === index} aria-controls="vl-module-detail" onClick={() => selectModule(index)}>
              {item.label}
            </button>)}
          </div>
          <div className="vl-reading" id="vl-module-detail" key={moduleIndex}>
            <h3>{activeModule.label}</h3><p>{activeModule[ru ? "ru" : "en"]}</p>
            <a className="vl-text-link" href={local(activeModule.href)}>{ru ? "Открыть модуль" : "Open workspace"} <ArrowUpRight size={16} aria-hidden="true"/></a>
          </div>
        </div>
      </section>

      <section className="vl-section vl-proof" id="veto-proof">
        <header className="vl-scene-head">
          <h2>{ru ? "Проверяйте источник и метод." : "Check the source. Check the method."}</h2>
        </header>
        <dl className="vl-proof-list">
          <div><dt>{ru ? "Рыночные данные" : "Market data"}</dt><dd>{ru ? "Биржа, инструмент, таймфрейм и время закрытия свечи." : "Venue, instrument, timeframe and candle close time."} <a href={local("/system-status")}>{ru ? "Статус источников" : "Source status"} <ArrowUpRight size={15} aria-hidden="true"/></a></dd></div>
          <div><dt>{ru ? "Исследования" : "Research"}</dt><dd>{ru ? "Проверяемые правила и воспроизводимые примеры." : "Testable rules and reproducible examples."} <a href={local("/academy/evidence")}>{ru ? "Лаборатория доказательств" : "Evidence lab"} <ArrowUpRight size={15} aria-hidden="true"/></a></dd></div>
          <div><dt>Paper Trading</dt><dd>{ru ? "Виртуальный капитал и явно указанные допущения симуляции." : "Virtual capital and disclosed execution assumptions."} <a href={local("/risk-disclosure")}>{ru ? "Ограничения и риски" : "Risks and limitations"} <ArrowUpRight size={15} aria-hidden="true"/></a></dd></div>
        </dl>
      </section>

      <section id="veto-pricing" className="vl-section vl-pricing">
        <header className="vl-scene-head">
          <h2>{ru ? "Тарифы и членство." : "Plans and membership."}</h2>
          <p>{ru ? "Начните с Free. Членство HELIX оформляется отдельно от тарифов Charts." : "Start with Free. HELIX membership is separate from the Charts plans."}</p>
        </header>
        <ul className="vl-plan-list">
          {plans.map(plan => {
            const active = plan.id === "HELIX" && helixActive;
            const purchasable = plan.id !== "FREE" && availability?.includes(plan.id);
            const action = active ? (ru ? "В HELIX" : "Open HELIX")
              : purchasable ? (ru ? "К оформлению" : "Continue to checkout")
              : plan.id === "FREE" ? (ru ? "Открыть графики" : "Open Charts") : (ru ? "Подробнее" : "Plan details");
            return <li key={plan.id} data-plan={plan.id}>
              <div><strong>{plan.name}</strong><span>{plan[ru ? "ru" : "en"]}</span></div>
              <div className="vl-price"><strong>${chartsPriceUsd(plan.id, "monthly")}</strong>{plan.id !== "FREE" && <span> / {ru ? "мес." : "month"}</span>}</div>
              <a className="vl-text-link" href={destinations[plan.id]} onClick={() => track("plan_" + plan.id)}>{action} <ArrowUpRight size={15} aria-hidden="true"/></a>
            </li>;
          })}
        </ul>
        <p className="vl-note">{ru ? "Оплата на сайте оформляется на выбранный срок. Продление вручную." : "Web checkout covers a fixed term. Renew manually."}</p>
        <a className="vl-text-link" href={local("/pricing")} onClick={() => track("pricing")}>{ru ? "Сравнить тарифы и условия" : "Compare plans and terms"} <ArrowUpRight size={16} aria-hidden="true"/></a>
      </section>

      <section className="vl-section vl-final">
        <div><h2>{t.final}</h2><p>{t.finalBody}</p></div>
        <div className="vl-actions">
          <a className="vl-primary" href={local("/veto-charts")} onClick={() => track("terminal")}>{t.charts} <ArrowUpRight size={18} aria-hidden="true"/></a>
          <a className="vl-outline vl-final-helix" href={helixHref} onClick={() => track("helix_final")}>{t.helix} <ArrowUpRight size={18} aria-hidden="true"/></a>
          <a className="vl-outline" href={account} onClick={() => track(signedIn ? "account" : existingUserOnly ? "sign_in" : "register")}>{signedIn ? t.account : existingUserOnly ? t.login : t.register} <ArrowRight size={18} aria-hidden="true"/></a>
        </div>
      </section>
    </main>
    {standalone && <footer className="vl-review-nav">
      <a href={local("/privacy")}>{ru ? "Конфиденциальность" : "Privacy"}</a>
      <a href={local("/risk-disclosure")}>{ru ? "Раскрытие рисков" : "Risk disclosure"}</a>
      <a href={local("/support")}>{ru ? "Поддержка" : "Support"}</a>
    </footer>}
  </div>;
}
