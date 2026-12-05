import { lazy, Suspense, useEffect, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { chartsPriceUsd, type ChartsPlanId } from "@/domain/veto-charts-commerce";
import {
  parseChartsCheckoutAvailability, verifiedChartsRenewalHref, type EnabledChartsCheckoutPlan,
} from "@/domain/veto-charts-billing-availability";
import { useI18n, type Locale } from "@/lib/i18n";
import { VetoLanguageSwitcher } from "@/components/charts/veto-language-switcher";
import { trackProductEvent } from "@/lib/product-analytics";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoKineticIntelligence } from "./veto-kinetic-intelligence";
import { VetoGenesisResearch } from "./genesis/veto-genesis-research";
import type { GenesisClose } from "./genesis/veto-genesis-evidence";
import { VetoGenesisHero } from "./genesis/veto-genesis-hero";
import { VetoGenesisAI, VetoGenesisHelix, VetoGenesisTechnology, VetoGenesisFAQ, VetoGenesisLiving, VetoGenesisMobile } from "./genesis/veto-genesis-scenes";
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
import "./veto-responsive-landing.css";

const VetoLandingChartExplorer = lazy(() => import("./veto-landing-chart-explorer")
  .then(module => ({ default: module.VetoLandingChartExplorer })));
const VetoGenesisEvidence = lazy(() => import("./genesis/veto-genesis-evidence")
  .then(module => ({ default: module.VetoGenesisEvidence })));

const existingUserOnly = import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_ONLY"] === "true" ||
  import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_QA"] === "true";

const translations = {
  en: {
    lead: "Understand the market.", challenge: "Challenge the decision.", control: "Control the execution.",
    description: "Analyze digital asset markets with AutoCharts, assess LONG/SHORT/WAIT scenarios, manage risk, and explore automated strategies and exchange connectivity.",
    charts: "Explore VETO Charts", helix: "Discover HELIX Private", replay: "Explore the chart demo",
    final: "Start with the market.", finalBody: "Open the terminal. Save your workspace when you’re ready.",
    account: "Open my account", login: "Sign in", register: "Create an account",
  },
  ru: {
    lead: "Пойми рынок.", challenge: "Проверь решение.", control: "Контролируй исполнение.",
    description: "Анализируйте рынки через AutoCharts, оценивайте LONG/SHORT/WAIT, контролируйте риск, изучайте автоматизацию стратегий и подключение бирж.",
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

type LandingDetailCopy = { ecosystemTitle: string; ecosystemBody: string; openWorkspace: string; proofTitle: string; pricingTitle: string; pricingBody: string; comparePlans: string; renewal: string; month: string; openCharts: string; planDetails: string; continueCheckout: string; openHelix: string };
const detailTranslations: Record<Locale, LandingDetailCopy> = {
  en: { ecosystemTitle: "From market evidence to trading decisions.", ecosystemBody: "Analyze markets in Charts, explore VETO Bots automation and HELIX Private, and connect exchanges through the dedicated workspace.", openWorkspace: "Open workspace", proofTitle: "Check the source. Check the method.", pricingTitle: "Plans and membership.", pricingBody: "Start with Free. HELIX membership is separate from the Charts plans.", comparePlans: "Compare plans and terms", renewal: "Web checkout covers a fixed term. Renew manually.", month: "month", openCharts: "Open Charts", planDetails: "Plan details", continueCheckout: "Continue to checkout", openHelix: "Open HELIX" },
  ru: { ecosystemTitle: "От рыночного анализа к торговому решению.", ecosystemBody: "Изучайте рынки в Charts, автоматизацию VETO Bots, отдельный HELIX Private и подключение бирж.", openWorkspace: "Открыть модуль", proofTitle: "Проверяйте источник и метод.", pricingTitle: "Тарифы и членство.", pricingBody: "Начните с Free. Членство HELIX оформляется отдельно от тарифов Charts.", comparePlans: "Сравнить тарифы и условия", renewal: "Оплата на сайте оформляется на выбранный срок. Продление вручную.", month: "мес.", openCharts: "Открыть графики", planDetails: "Подробнее", continueCheckout: "К оформлению", openHelix: "В HELIX" },
  es: { ecosystemTitle: "Del gráfico al diario.", ecosystemBody: "Charts es tu espacio de análisis. HELIX es una membresía independiente. Elige el siguiente paso.", openWorkspace: "Abrir espacio", proofTitle: "Comprueba la fuente y el método.", pricingTitle: "Planes y membresías.", pricingBody: "Empieza con Free. HELIX se contrata por separado de los planes Charts.", comparePlans: "Comparar planes y condiciones", renewal: "El pago cubre un período fijo. Renueva manualmente.", month: "mes", openCharts: "Abrir gráficos", planDetails: "Detalles del plan", continueCheckout: "Continuar al pago", openHelix: "Abrir HELIX" },
  de: { ecosystemTitle: "Vom Chart zum Journal.", ecosystemBody: "Charts ist dein Markt-Arbeitsbereich. HELIX ist eine separate Mitgliedschaft. Wähle den nächsten Schritt.", openWorkspace: "Arbeitsbereich öffnen", proofTitle: "Prüfe Quelle und Methode.", pricingTitle: "Tarife und Mitgliedschaft.", pricingBody: "Starte mit Free. Die HELIX-Mitgliedschaft ist unabhängig von Charts.", comparePlans: "Tarife und Bedingungen vergleichen", renewal: "Die Zahlung gilt für einen festen Zeitraum. Manuell verlängern.", month: "Monat", openCharts: "Charts öffnen", planDetails: "Tarifdetails", continueCheckout: "Weiter zur Zahlung", openHelix: "HELIX öffnen" },
  fr: { ecosystemTitle: "Du graphique au journal.", ecosystemBody: "Charts est votre espace de marché. HELIX est un abonnement distinct. Choisissez la prochaine étape.", openWorkspace: "Ouvrir l’espace", proofTitle: "Vérifiez la source et la méthode.", pricingTitle: "Offres et abonnements.", pricingBody: "Commencez avec Free. HELIX est un abonnement distinct des offres Charts.", comparePlans: "Comparer les offres et conditions", renewal: "Le paiement couvre une durée fixe. Renouvellement manuel.", month: "mois", openCharts: "Ouvrir Charts", planDetails: "Détails de l’offre", continueCheckout: "Passer au paiement", openHelix: "Ouvrir HELIX" },
  pt: { ecosystemTitle: "Do gráfico ao diário.", ecosystemBody: "Charts é o espaço de análise de mercado. HELIX é uma assinatura separada. Escolha o próximo passo.", openWorkspace: "Abrir espaço", proofTitle: "Verifique a fonte e o método.", pricingTitle: "Planos e assinaturas.", pricingBody: "Comece com Free. HELIX é uma assinatura separada dos planos Charts.", comparePlans: "Comparar planos e condições", renewal: "O pagamento cobre um período fixo. Renove manualmente.", month: "mês", openCharts: "Abrir Charts", planDetails: "Detalhes do plano", continueCheckout: "Continuar para pagamento", openHelix: "Abrir HELIX" },
  tr: { ecosystemTitle: "Grafikten işlem günlüğüne.", ecosystemBody: "Charts piyasa çalışma alanıdır. HELIX ayrı bir üyeliktir. Sonraki adımı seçin.", openWorkspace: "Çalışma alanını aç", proofTitle: "Kaynağı ve yöntemi kontrol edin.", pricingTitle: "Planlar ve üyelikler.", pricingBody: "Free ile başlayın. HELIX, Charts planlarından ayrı bir üyeliktir.", comparePlans: "Planları ve koşulları karşılaştır", renewal: "Ödeme sabit bir dönemi kapsar. Yenileme manueldir.", month: "ay", openCharts: "Charts'ı aç", planDetails: "Plan ayrıntıları", continueCheckout: "Ödemeye devam et", openHelix: "HELIX'i aç" },
  ar: { ecosystemTitle: "من الرسم البياني إلى سجل التداول.", ecosystemBody: "Charts مساحة عمل للسوق. HELIX عضوية مستقلة. اختر خطوتك التالية.", openWorkspace: "افتح مساحة العمل", proofTitle: "تحقق من المصدر والمنهجية.", pricingTitle: "الخطط والعضويات.", pricingBody: "ابدأ بالخطة المجانية. عضوية HELIX منفصلة عن خطط Charts.", comparePlans: "قارن الخطط والشروط", renewal: "الدفع لفترة محددة، والتجديد يدوي.", month: "شهر", openCharts: "افتح Charts", planDetails: "تفاصيل الخطة", continueCheckout: "المتابعة إلى الدفع", openHelix: "افتح HELIX" },
  zh: { ecosystemTitle: "从图表到交易日志。", ecosystemBody: "Charts 是市场工作区。HELIX 是独立会员服务。选择下一步操作。", openWorkspace: "打开工作区", proofTitle: "核查数据来源与方法。", pricingTitle: "套餐与会员。", pricingBody: "从免费版开始。HELIX 会员与 Charts 套餐独立。", comparePlans: "比较套餐和条款", renewal: "付款涵盖固定期限，需要手动续费。", month: "月", openCharts: "打开 Charts", planDetails: "套餐详情", continueCheckout: "继续付款", openHelix: "打开 HELIX" },
  ja: { ecosystemTitle: "チャートから取引記録へ。", ecosystemBody: "Charts は市場分析ワークスペースです。HELIX は別の会員サービスです。次のステップを選択してください。", openWorkspace: "ワークスペースを開く", proofTitle: "情報源と手法を確認。", pricingTitle: "プランとメンバーシップ。", pricingBody: "まずは Free から。HELIX は Charts とは別の会員サービスです。", comparePlans: "プランと条件を比較", renewal: "お支払いは期間固定です。更新は手動で行います。", month: "月", openCharts: "Chartsを開く", planDetails: "プラン詳細", continueCheckout: "決済へ進む", openHelix: "HELIXを開く" },
  ko: { ecosystemTitle: "차트에서 거래 일지까지.", ecosystemBody: "Charts는 시장 분석 작업 공간입니다. HELIX는 별도 멤버십입니다. 다음 단계를 선택하세요.", openWorkspace: "작업 공간 열기", proofTitle: "출처와 방법을 검증하세요.", pricingTitle: "요금제와 멤버십.", pricingBody: "Free부터 시작하세요. HELIX 멤버십은 Charts 요금제와 별개입니다.", comparePlans: "요금제와 약관 비교", renewal: "결제 기간은 고정되어 있으며 갱신은 수동입니다.", month: "월", openCharts: "Charts 열기", planDetails: "요금제 세부 정보", continueCheckout: "결제 계속", openHelix: "HELIX 열기" },
  uk: { ecosystemTitle: "Від графіка до журналу.", ecosystemBody: "Charts — робоче середовище для аналізу ринку. HELIX — окреме членство. Оберіть наступний крок.", openWorkspace: "Відкрити модуль", proofTitle: "Перевіряйте джерело та метод.", pricingTitle: "Тарифи та членство.", pricingBody: "Почніть із Free. HELIX оформлюється окремо від тарифів Charts.", comparePlans: "Порівняти тарифи й умови", renewal: "Оплата діє протягом визначеного строку. Поновлення вручну.", month: "міс.", openCharts: "Відкрити Charts", planDetails: "Деталі тарифу", continueCheckout: "Перейти до оплати", openHelix: "Відкрити HELIX" },
  hi: { ecosystemTitle: "चार्ट से ट्रेडिंग जर्नल तक।", ecosystemBody: "Charts बाज़ार विश्लेषण का कार्यक्षेत्र है। HELIX अलग सदस्यता है। अगला कदम चुनें।", openWorkspace: "कार्यस्थल खोलें", proofTitle: "स्रोत और विधि जाँचें।", pricingTitle: "प्लान और सदस्यता।", pricingBody: "Free से शुरू करें। HELIX सदस्यता Charts प्लान से अलग है।", comparePlans: "प्लान और शर्तों की तुलना करें", renewal: "भुगतान तय अवधि के लिए है। नवीनीकरण मैन्युअल है।", month: "माह", openCharts: "Charts खोलें", planDetails: "प्लान विवरण", continueCheckout: "भुगतान पर जाएँ", openHelix: "HELIX खोलें" },
  id: { ecosystemTitle: "Dari grafik ke jurnal.", ecosystemBody: "Charts adalah ruang kerja pasar. HELIX adalah keanggotaan terpisah. Pilih langkah berikutnya.", openWorkspace: "Buka ruang kerja", proofTitle: "Periksa sumber dan metode.", pricingTitle: "Paket dan keanggotaan.", pricingBody: "Mulai dari Free. Keanggotaan HELIX terpisah dari paket Charts.", comparePlans: "Bandingkan paket dan ketentuan", renewal: "Pembayaran berlaku untuk masa tertentu. Perpanjang secara manual.", month: "bulan", openCharts: "Buka Charts", planDetails: "Detail paket", continueCheckout: "Lanjut ke pembayaran", openHelix: "Buka HELIX" },
  it: { ecosystemTitle: "Dal grafico al diario.", ecosystemBody: "Charts è lo spazio di lavoro per i mercati. HELIX è un abbonamento separato. Scegli il prossimo passo.", openWorkspace: "Apri area di lavoro", proofTitle: "Verifica la fonte e il metodo.", pricingTitle: "Piani e abbonamenti.", pricingBody: "Inizia con Free. HELIX è un abbonamento separato dai piani Charts.", comparePlans: "Confronta piani e condizioni", renewal: "Il pagamento copre un periodo fisso. Rinnovo manuale.", month: "mese", openCharts: "Apri Charts", planDetails: "Dettagli piano", continueCheckout: "Continua al pagamento", openHelix: "Apri HELIX" },
  vi: { ecosystemTitle: "Từ biểu đồ đến nhật ký giao dịch.", ecosystemBody: "Charts là không gian phân tích thị trường. HELIX là gói thành viên riêng. Chọn bước tiếp theo.", openWorkspace: "Mở không gian làm việc", proofTitle: "Kiểm tra nguồn và phương pháp.", pricingTitle: "Gói dịch vụ và thành viên.", pricingBody: "Bắt đầu với Free. HELIX là gói thành viên riêng với Charts.", comparePlans: "So sánh gói và điều khoản", renewal: "Thanh toán áp dụng cho thời hạn cố định. Gia hạn thủ công.", month: "tháng", openCharts: "Mở Charts", planDetails: "Chi tiết gói", continueCheckout: "Tiếp tục thanh toán", openHelix: "Mở HELIX" },
};

type LandingProofCopy = { approach: string; sourceLinked: string; challenge: string; risk: string; interactiveChart: string; marketData: string; marketDataBody: string; sourceStatus: string; research: string; researchBody: string; evidenceLab: string; paperBody: string; riskDisclosure: string };
const proofTranslations: Record<Locale, LandingProofCopy> = {
  en: { approach: "VETO approach", sourceLinked: "Source-linked markets", challenge: "Challenge before action", risk: "Risk before execution", interactiveChart: "Interactive VETO chart", marketData: "Market data", marketDataBody: "Venue, instrument, timeframe and candle close time.", sourceStatus: "Source status", research: "Research", researchBody: "Testable rules and reproducible examples.", evidenceLab: "Evidence lab", paperBody: "Virtual capital and disclosed execution assumptions.", riskDisclosure: "Risks and limitations" },
  ru: { approach: "Подход VETO", sourceLinked: "Источники данных", challenge: "Проверка гипотез", risk: "Контроль риска", interactiveChart: "Интерактивный график VETO", marketData: "Рыночные данные", marketDataBody: "Биржа, инструмент, таймфрейм и время закрытия свечи.", sourceStatus: "Статус источников", research: "Исследования", researchBody: "Проверяемые правила и воспроизводимые примеры.", evidenceLab: "Лаборатория доказательств", paperBody: "Виртуальный капитал и явно указанные допущения симуляции.", riskDisclosure: "Ограничения и риски" },
  es: { approach: "Enfoque VETO", sourceLinked: "Mercados con fuentes verificables", challenge: "Cuestiona antes de actuar", risk: "Riesgo antes de ejecutar", interactiveChart: "Gráfico interactivo VETO", marketData: "Datos de mercado", marketDataBody: "Mercado, instrumento, intervalo y cierre de vela.", sourceStatus: "Estado de fuentes", research: "Investigación", researchBody: "Reglas comprobables y ejemplos reproducibles.", evidenceLab: "Laboratorio de evidencias", paperBody: "Capital virtual y supuestos de simulación explícitos.", riskDisclosure: "Riesgos y limitaciones" },
  de: { approach: "VETO-Ansatz", sourceLinked: "Märkte mit belegten Quellen", challenge: "Vor dem Handeln hinterfragen", risk: "Risiko vor Ausführung", interactiveChart: "Interaktiver VETO-Chart", marketData: "Marktdaten", marketDataBody: "Börse, Instrument, Zeitrahmen und Kerzenschluss.", sourceStatus: "Quellenstatus", research: "Research", researchBody: "Prüfbare Regeln und reproduzierbare Beispiele.", evidenceLab: "Evidenz-Labor", paperBody: "Virtuelles Kapital und offengelegte Simulationsannahmen.", riskDisclosure: "Risiken und Einschränkungen" },
  fr: { approach: "Approche VETO", sourceLinked: "Marchés liés aux sources", challenge: "Questionnez avant d’agir", risk: "Le risque avant l’exécution", interactiveChart: "Graphique VETO interactif", marketData: "Données de marché", marketDataBody: "Place de marché, instrument, unité de temps et clôture de bougie.", sourceStatus: "État des sources", research: "Recherche", researchBody: "Règles vérifiables et exemples reproductibles.", evidenceLab: "Laboratoire de preuves", paperBody: "Capital virtuel et hypothèses de simulation explicites.", riskDisclosure: "Risques et limites" },
  pt: { approach: "Abordagem VETO", sourceLinked: "Mercados com fontes verificáveis", challenge: "Questione antes de agir", risk: "Risco antes da execução", interactiveChart: "Gráfico VETO interativo", marketData: "Dados de mercado", marketDataBody: "Bolsa, instrumento, período e fechamento da vela.", sourceStatus: "Estado das fontes", research: "Pesquisa", researchBody: "Regras testáveis e exemplos reproduzíveis.", evidenceLab: "Laboratório de evidências", paperBody: "Capital virtual e premissas de simulação divulgadas.", riskDisclosure: "Riscos e limitações" },
  tr: { approach: "VETO yaklaşımı", sourceLinked: "Kaynağı doğrulanmış piyasalar", challenge: "İşlemden önce sorgula", risk: "İşlemden önce risk", interactiveChart: "Etkileşimli VETO grafiği", marketData: "Piyasa verileri", marketDataBody: "Borsa, enstrüman, zaman aralığı ve mum kapanışı.", sourceStatus: "Kaynak durumu", research: "Araştırma", researchBody: "Test edilebilir kurallar ve tekrarlanabilir örnekler.", evidenceLab: "Kanıt laboratuvarı", paperBody: "Sanal sermaye ve açıkça belirtilen simülasyon varsayımları.", riskDisclosure: "Riskler ve sınırlamalar" },
  ar: { approach: "منهج VETO", sourceLinked: "أسواق مرتبطة بمصادر البيانات", challenge: "اختبر قبل أن تتصرف", risk: "المخاطر قبل التنفيذ", interactiveChart: "رسم VETO البياني التفاعلي", marketData: "بيانات السوق", marketDataBody: "البورصة والأداة والإطار الزمني ووقت إغلاق الشمعة.", sourceStatus: "حالة المصادر", research: "الأبحاث", researchBody: "قواعد قابلة للاختبار وأمثلة قابلة لإعادة الإنتاج.", evidenceLab: "مختبر الأدلة", paperBody: "رأس مال افتراضي وافتراضات محاكاة معلنة.", riskDisclosure: "المخاطر والقيود" },
  zh: { approach: "VETO 方法", sourceLinked: "可追溯来源的市场数据", challenge: "行动前先验证", risk: "执行前先评估风险", interactiveChart: "交互式 VETO 图表", marketData: "市场数据", marketDataBody: "交易所、交易品种、时间周期和K线收盘时间。", sourceStatus: "数据源状态", research: "研究", researchBody: "可测试规则与可复现示例。", evidenceLab: "证据实验室", paperBody: "虚拟资金及明确披露的模拟假设。", riskDisclosure: "风险与限制" },
  ja: { approach: "VETOのアプローチ", sourceLinked: "出典を確認できる市場", challenge: "行動前に検証", risk: "執行前にリスク確認", interactiveChart: "インタラクティブなVETOチャート", marketData: "市場データ", marketDataBody: "取引所、銘柄、時間足、ローソク足の確定時刻。", sourceStatus: "データソースの状態", research: "リサーチ", researchBody: "検証可能なルールと再現可能な事例。", evidenceLab: "エビデンスラボ", paperBody: "仮想資金と明示されたシミュレーションの前提。", riskDisclosure: "リスクと制限" },
  ko: { approach: "VETO 접근법", sourceLinked: "출처를 확인할 수 있는 시장", challenge: "행동 전에 검증", risk: "실행 전에 위험 확인", interactiveChart: "대화형 VETO 차트", marketData: "시장 데이터", marketDataBody: "거래소, 상품, 시간대와 캔들 마감 시각.", sourceStatus: "데이터 소스 상태", research: "연구", researchBody: "검증 가능한 규칙과 재현 가능한 예시.", evidenceLab: "근거 연구실", paperBody: "가상 자본과 명시된 시뮬레이션 가정.", riskDisclosure: "위험 및 한계" },
  uk: { approach: "Підхід VETO", sourceLinked: "Ринки з перевіреними джерелами", challenge: "Перевірка до дії", risk: "Ризик до виконання", interactiveChart: "Інтерактивний графік VETO", marketData: "Ринкові дані", marketDataBody: "Біржа, інструмент, таймфрейм та час закриття свічки.", sourceStatus: "Статус джерел", research: "Дослідження", researchBody: "Правила, які можна перевірити, і відтворювані приклади.", evidenceLab: "Лабораторія доказів", paperBody: "Віртуальний капітал і відкриті припущення симуляції.", riskDisclosure: "Ризики й обмеження" },
  hi: { approach: "VETO का दृष्टिकोण", sourceLinked: "स्रोत से जुड़े बाज़ार", challenge: "कार्रवाई से पहले जाँच", risk: "निष्पादन से पहले जोखिम", interactiveChart: "इंटरैक्टिव VETO चार्ट", marketData: "बाज़ार डेटा", marketDataBody: "एक्सचेंज, इंस्ट्रूमेंट, टाइमफ़्रेम और कैंडल बंद होने का समय।", sourceStatus: "स्रोत की स्थिति", research: "अनुसंधान", researchBody: "जाँच योग्य नियम और दोहराए जा सकने वाले उदाहरण।", evidenceLab: "साक्ष्य प्रयोगशाला", paperBody: "वर्चुअल पूँजी और स्पष्ट सिमुलेशन मान्यताएँ।", riskDisclosure: "जोखिम और सीमाएँ" },
  id: { approach: "Pendekatan VETO", sourceLinked: "Pasar dengan sumber terverifikasi", challenge: "Uji sebelum bertindak", risk: "Risiko sebelum eksekusi", interactiveChart: "Grafik VETO interaktif", marketData: "Data pasar", marketDataBody: "Bursa, instrumen, kerangka waktu dan waktu penutupan candle.", sourceStatus: "Status sumber", research: "Riset", researchBody: "Aturan yang dapat diuji dan contoh yang dapat direproduksi.", evidenceLab: "Laboratorium bukti", paperBody: "Modal virtual dan asumsi simulasi yang dinyatakan.", riskDisclosure: "Risiko dan batasan" },
  it: { approach: "Approccio VETO", sourceLinked: "Mercati con fonti verificabili", challenge: "Verifica prima di agire", risk: "Rischio prima dell’esecuzione", interactiveChart: "Grafico VETO interattivo", marketData: "Dati di mercato", marketDataBody: "Borsa, strumento, timeframe e chiusura della candela.", sourceStatus: "Stato delle fonti", research: "Ricerca", researchBody: "Regole verificabili ed esempi riproducibili.", evidenceLab: "Laboratorio delle evidenze", paperBody: "Capitale virtuale e ipotesi di simulazione dichiarate.", riskDisclosure: "Rischi e limitazioni" },
  vi: { approach: "Phương pháp VETO", sourceLinked: "Thị trường có nguồn dữ liệu rõ ràng", challenge: "Kiểm chứng trước khi hành động", risk: "Rủi ro trước khi khớp lệnh", interactiveChart: "Biểu đồ VETO tương tác", marketData: "Dữ liệu thị trường", marketDataBody: "Sàn giao dịch, công cụ, khung thời gian và lúc đóng nến.", sourceStatus: "Trạng thái nguồn", research: "Nghiên cứu", researchBody: "Quy tắc có thể kiểm tra và ví dụ có thể tái tạo.", evidenceLab: "Phòng nghiên cứu bằng chứng", paperBody: "Vốn ảo và các giả định mô phỏng được công bố.", riskDisclosure: "Rủi ro và giới hạn" },
};

const plans = [
  { id: "FREE", name: "Free", en: "Public charts and research", ru: "Открытые графики и исследования" },
  { id: "PLUS", name: "Plus", en: "Decision tools, risk budget and journal", ru: "Карточка решения, бюджет риска и журнал" },
  { id: "PRO", name: "Pro", en: "Strategy Lab and VETO Bots", ru: "Strategy Lab и VETO Bots" },
  { id: "HELIX", name: "HELIX Private", en: "Separate Command Center and Risk Mandate", ru: "Отдельный Command Center и мандат риска" },
] as const;
type LandingPlan = typeof plans[number]["id"];

const ecosystem = [
  { label: "VETO Charts", href: "/veto-charts", en: "Market structure and evidence", ru: "Структура рынка и доказательства" },
  { label: "Strategy Lab", href: "/account?view=quant", en: "Design and test a hypothesis", ru: "Разработка и проверка гипотезы" },
  { label: "VETO Bots", href: "/charts-bots", en: "Trading automation, risk controls and strategy testing", ru: "Автоматизация торговли, контроль риска и тестирование стратегий" },
  { label: "Decision Memory", href: "/account?view=journal", en: "Review decisions and results", ru: "Разбор решений и результатов" },
] as const;

const landingPlanDescriptions: Record<Locale, readonly [string, string, string, string]> = {
  en: ["Public charts and research", "Decision tools, risk budget and journal", "Strategy Lab and VETO Bots", "Separate Command Center and Risk Mandate"],
  ru: ["Открытые графики и исследования", "Карточка решения, бюджет риска и журнал", "Strategy Lab и VETO Bots", "Отдельный Command Center и мандат риска"],
  es: ["Gráficos y análisis públicos", "Herramientas de decisión, presupuesto de riesgo y diario", "Laboratorio de estrategias y VETO Bots", "Centro de mando y mandato de riesgo independientes"],
  de: ["Öffentliche Charts und Research", "Entscheidungstools, Risikobudget und Journal", "Strategy Lab und VETO Bots", "Eigenständige Kommandozentrale mit Risikomandat"],
  fr: ["Graphiques publics et recherches", "Outils de décision, budget de risque et journal", "Laboratoire de stratégies et VETO Bots", "Centre de commande et mandat de risque distincts"],
  pt: ["Gráficos públicos e pesquisas", "Ferramentas de decisão, orçamento de risco e diário", "Laboratório de estratégias e VETO Bots", "Centro de comando e mandato de risco separados"],
  tr: ["Herkese açık grafikler ve araştırma", "Karar araçları, risk bütçesi ve günlük", "Strateji Laboratuvarı ve VETO Bots", "Ayrı Komuta Merkezi ve Risk Yetkisi"],
  ar: ["رسوم بيانية وأبحاث عامة", "أدوات اتخاذ القرار وميزانية المخاطر وسجل التداول", "مختبر الاستراتيجيات وVETO Bots", "مركز قيادة وتفويض مخاطر منفصلان"],
  zh: ["公开图表与研究", "决策工具、风险预算与交易日志", "策略实验室与 VETO Bots", "独立指挥中心与风险授权"],
  ja: ["公開チャートとリサーチ", "意思決定ツール、リスク予算、取引記録", "戦略ラボとVETO Bots", "独立したコマンドセンターとリスク管理方針"],
  ko: ["공개 차트와 리서치", "의사결정 도구, 위험 예산 및 거래 일지", "전략 연구실과 VETO Bots", "별도 명령 센터 및 위험 지침"],
  uk: ["Відкриті графіки та дослідження", "Інструменти рішень, ризик-бюджет і журнал", "Лабораторія стратегій і VETO Bots", "Окремий командний центр і мандат ризику"],
  hi: ["सार्वजनिक चार्ट और शोध", "निर्णय उपकरण, जोखिम बजट और जर्नल", "रणनीति प्रयोगशाला और VETO Bots", "अलग कमांड सेंटर और जोखिम अधिदेश"],
  id: ["Grafik publik dan riset", "Alat keputusan, anggaran risiko dan jurnal", "Lab strategi dan VETO Bots", "Pusat komando dan mandat risiko terpisah"],
  it: ["Grafici pubblici e ricerca", "Strumenti decisionali, budget di rischio e diario", "Laboratorio strategie e VETO Bots", "Centro di comando e mandato di rischio separati"],
  vi: ["Biểu đồ công khai và nghiên cứu", "Công cụ quyết định, ngân sách rủi ro và nhật ký", "Phòng nghiên cứu chiến lược và VETO Bots", "Trung tâm điều hành và giới hạn rủi ro riêng biệt"],
};
const landingModuleDescriptions: Record<Locale, readonly [string, string, string, string]> = {
  en: ["Market structure and evidence", "Design and test a hypothesis", "Model execution on virtual capital", "Review decisions and results"],
  ru: ["Структура рынка и доказательства", "Разработка и проверка гипотезы", "Симуляция на виртуальном капитале", "Разбор решений и результатов"],
  es: ["Estructura de mercado y evidencias", "Diseña y prueba una hipótesis", "Simula operaciones con capital virtual", "Revisa decisiones y resultados"],
  de: ["Marktstruktur und Evidenz", "Hypothesen entwerfen und prüfen", "Ausführung mit virtuellem Kapital simulieren", "Entscheidungen und Ergebnisse auswerten"],
  fr: ["Structure de marché et preuves", "Concevoir et tester une hypothèse", "Simuler l’exécution avec un capital virtuel", "Examiner les décisions et résultats"],
  pt: ["Estrutura de mercado e evidências", "Criar e testar uma hipótese", "Simular a execução com capital virtual", "Rever decisões e resultados"],
  tr: ["Piyasa yapısı ve kanıtlar", "Bir hipotez tasarla ve test et", "Sanal sermayeyle işlemleri simüle et", "Kararları ve sonuçları incele"],
  ar: ["هيكل السوق والأدلة", "صمّم فرضية واختبرها", "حاكِ التنفيذ برأس مال افتراضي", "راجع القرارات والنتائج"],
  zh: ["市场结构与证据", "设计并检验假设", "使用虚拟资金模拟执行", "回顾决策与结果"],
  ja: ["市場構造と根拠", "仮説を設計して検証", "仮想資金で執行をシミュレーション", "意思決定と結果を振り返る"],
  ko: ["시장 구조와 근거", "가설 설계 및 검증", "가상 자본으로 거래 실행 모의", "의사결정과 결과 검토"],
  uk: ["Структура ринку та докази", "Створення й перевірка гіпотези", "Моделювання виконання на віртуальному капіталі", "Аналіз рішень і результатів"],
  hi: ["बाज़ार संरचना और साक्ष्य", "परिकल्पना बनाएँ और जाँचें", "वर्चुअल पूँजी पर निष्पादन का मॉडल", "निर्णयों और परिणामों की समीक्षा"],
  id: ["Struktur pasar dan bukti", "Rancang dan uji hipotesis", "Simulasikan eksekusi dengan modal virtual", "Tinjau keputusan dan hasil"],
  it: ["Struttura di mercato ed evidenze", "Progetta e verifica un’ipotesi", "Simula l’esecuzione con capitale virtuale", "Analizza decisioni e risultati"],
  vi: ["Cấu trúc thị trường và bằng chứng", "Xây dựng và kiểm định giả thuyết", "Mô phỏng giao dịch bằng vốn ảo", "Xem lại quyết định và kết quả"],
};

export function VetoChartsLanding({ standalone = false, genesis = false, initialClose = 1 }: { standalone?: boolean; genesis?: boolean; initialClose?: GenesisClose }) {
  const { locale, t: tr } = useI18n();
  const ru = locale === "ru";
  const showGenesis = genesis && (locale === "en" || ru);
  const t = translations[locale];
  const detail = detailTranslations[locale];
  const proof = proofTranslations[locale];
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
  const [close, selectClose] = useState<GenesisClose>(initialClose);
  const [moduleIndex, selectModule] = useState(0);
  const track = (target: string) => trackProductEvent("cta_click", { surface: "charts_landing", target });
  const activeModule = ecosystem[moduleIndex]!;

  return <div className={`vi-platform-landing vc86-landing vc92-cinematic vl-flagship${showGenesis ? " veto-genesis" : ""}`}
    data-v86-landing="true" data-v106-landing="editorial-rebuild" data-v208-visual="true" data-v209-visual="true"
    lang={locale}>
    {standalone && <header className="vl-review-nav">
      <a href="/" aria-label="VETO Intelligence"><img src="/veto-mark.svg" width={26} height={26} alt=""/></a>
      <nav aria-label={ru ? "Разделы VETO Charts" : "VETO Charts sections"}>
        <a href={local("/veto-charts")}>Charts</a>
        <a href={local("/eye-lite")}>VETO EYE</a>
        <a href={local("/pricing")}>{tr("chartNavPricing")}</a>
      </nav>
      <VetoLanguageSwitcher mode="compact" />
      <a href={account}>{signedIn ? t.account : t.login}</a>
    </header>}
    <main>
      {showGenesis ? <>
        <VetoGenesisHero ru={ru} account={ru ? account + "?lang=ru" : account}
          accountLabel={signedIn ? t.account : existingUserOnly ? t.login : ru ? "Начать бесплатно" : "Start for free"}
          onNavigate={track}/>
        <Suspense fallback={<section id="capabilities" className="genesis-band genesis-evidence" aria-busy="true">
          <div className="genesis-shell"><h2>{ru ? "Разбор рынка" : "Market walkthrough"}</h2></div>
        </section>}>
          <VetoGenesisEvidence ru={ru} onNavigate={track} step={close} selectStep={selectClose}/>
        </Suspense>
        <VetoGenesisAI ru={ru} onNavigate={track} step={close} selectStep={selectClose}/>
        <VetoGenesisHelix ru={ru} onNavigate={track}/>
        <VetoGenesisResearch key={locale} ru={ru} onNavigate={track}/>
        <VetoGenesisLiving ru={ru} onNavigate={track} step={close} selectStep={selectClose}/>
        <VetoGenesisMobile ru={ru} onNavigate={track} step={close}/>
        <VetoGenesisTechnology ru={ru}/>
      </> : <>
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
          <div className="vl-hero-proof" aria-label={proof.approach}>
            <span>{proof.sourceLinked}</span>
            <span>{proof.challenge}</span>
            <span>{proof.risk}</span>
          </div>
        </div>
        <div id="capabilities" className="vl-hero-visual vl-charts"
          aria-label={proof.interactiveChart}>
          <Suspense fallback={<p role="status">{ru ? "Загружаем график…" : "Loading chart…"}</p>}>
            <VetoLandingChartExplorer ru={ru}/>
          </Suspense>
        </div>
      </section>

      <VetoHelixKineticStory ru={ru}/>
      <VetoLandingDecision ru={ru}/>
      <VetoLandingHelix ru={ru} href={helixHref} active={helixActive} purchase={helixCheckout !== null} salesKnown={availability !== null}/>
      </>}
      <VetoLandingRisk ru={ru}/>
      <VetoLandingPaper ru={ru}/>
      <VetoLandingEye ru={ru}/>
      <VetoLandingWorkflow ru={ru}/>

      <section id="veto-platform" className="vl-section vl-split vl-ecosystem">
        <header className="vl-scene-head">
          <p className="vl-kicker">VETO INTELLIGENCE</p>
          <h2>{detail.ecosystemTitle}</h2>
          <p>{detail.ecosystemBody}</p>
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
            <h3>{activeModule.label}</h3><p>{landingModuleDescriptions[locale][moduleIndex]}</p>
            <a className="vl-text-link" href={local(activeModule.href)}>{detail.openWorkspace} <ArrowUpRight size={16} aria-hidden="true"/></a>
          </div>
        </div>
      </section>

      <section className="vl-section vl-proof" id="veto-proof">
        <header className="vl-scene-head">
          <h2>{detail.proofTitle}</h2>
        </header>
        <dl className="vl-proof-list">
          <div><dt>{proof.marketData}</dt><dd>{proof.marketDataBody} <a href={local("/system-status")}>{proof.sourceStatus} <ArrowUpRight size={15} aria-hidden="true"/></a></dd></div>
          <div><dt>{proof.research}</dt><dd>{proof.researchBody} <a href={local("/academy/evidence")}>{proof.evidenceLab} <ArrowUpRight size={15} aria-hidden="true"/></a></dd></div>
          <div><dt>VETO Bots · Testing</dt><dd>{proof.paperBody} <a href={local("/risk-disclosure")}>{proof.riskDisclosure} <ArrowUpRight size={15} aria-hidden="true"/></a></dd></div>
        </dl>
      </section>

      <section id="veto-pricing" className={`vl-section vl-pricing${showGenesis ? " genesis-membership" : ""}`}>
        <header className="vl-scene-head">
          {showGenesis && <p className="genesis-kicker">VETO / MEMBERSHIP</p>}
          <h2>{detail.pricingTitle}</h2>
          <p>{showGenesis ? (ru ? "Начните с Free. Актуальные условия доступны на странице тарифов." : "Start on Free. See current terms on the plans page.") : detail.pricingBody}</p>
        </header>
        <ul className="vl-plan-list">
          {plans.map((plan, index) => {
            if (showGenesis && plan.id === "HELIX") return null;
            const active = plan.id === "HELIX" && helixActive;
            const purchasable = !showGenesis && plan.id !== "FREE" && availability?.includes(plan.id);
            const action = active ? detail.openHelix
              : purchasable ? detail.continueCheckout
              : plan.id === "FREE" ? detail.openCharts : detail.planDetails;
            return <li key={plan.id} data-plan={plan.id}>
              <div><strong>{plan.name}</strong><span>{landingPlanDescriptions[locale][index]}</span>{showGenesis && plan.id === "PRO" && <span className="genesis-plan-focus">{ru ? "Контекст AI · Strategy Lab · Challenge Engine" : "AI context · Strategy Lab · Challenge Engine"}</span>}</div>
              <div className="vl-price"><strong>${chartsPriceUsd(plan.id, "monthly")}</strong>{plan.id !== "FREE" && <span> / {detail.month}</span>}</div>
              <a className="vl-text-link" href={showGenesis && plan.id !== "FREE" ? local("/pricing") : destinations[plan.id]} onClick={() => track("plan_" + plan.id)}>{action} <ArrowUpRight size={15} aria-hidden="true"/></a>
            </li>;
          })}
        </ul>
        {showGenesis && <p className="genesis-membership-note">{ru ? "Стоимость по каталогу Charts. Доступность функций и оплаты проверяйте перед оформлением. HELIX Private — отдельная подписка." : "Charts catalogue pricing. Check feature and payment availability before subscribing. HELIX Private is a separate membership."}</p>}
        <p className="vl-note">{detail.renewal}</p>
        <a className="vl-text-link" href={local("/pricing")} onClick={() => track("pricing")}>{detail.comparePlans} <ArrowUpRight size={16} aria-hidden="true"/></a>
      </section>

      {showGenesis && <VetoGenesisFAQ ru={ru} onNavigate={track}/>}

      <section className="vl-section vl-final">
        <div><h2>{t.final}</h2><p>{t.finalBody}</p></div>
        <div className="vl-actions">
          <a className="vl-primary" href={local("/veto-charts")} onClick={() => track("terminal")}>{t.charts} <ArrowUpRight size={18} aria-hidden="true"/></a>
          <a className="vl-outline vl-final-helix" href={showGenesis ? local("/helix-private") : helixHref} onClick={() => track("helix_final")}>{t.helix} <ArrowUpRight size={18} aria-hidden="true"/></a>
          <a className="vl-outline" href={showGenesis && ru ? account + "?lang=ru" : account} onClick={() => track(signedIn ? "account" : existingUserOnly ? "sign_in" : "register")}>{signedIn ? t.account : existingUserOnly ? t.login : t.register} <ArrowRight size={18} aria-hidden="true"/></a>
        </div>
      </section>
    </main>
    {standalone && <footer className="vl-review-nav">
      <a href={local("/privacy")}>{tr("chartFooterPrivacy")}</a>
      <a href={local("/risk-disclosure")}>{tr("chartFooterRisk")}</a>
      <a href={local("/support")}>{tr("chartNavHelp")}</a>
    </footer>}
  </div>;
}
