import { FormEvent, useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  Check,
  Eye,
  EyeOff,
  Globe2,
  History,
  KeyRound,
  LockKeyhole,
  Mail,
  Radio,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Wordmark } from "@/components/shared/logo";
import { LOCALE_OPTIONS, type Locale, useI18n } from "@/lib/i18n";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { trackProductEvent } from "@/lib/product-analytics";
import { safePrivateDestination } from "@/domain/private-access-routing";
import { buildVetoAuthRedirectUrl } from "@/domain/veto-auth-redirect";

type AuthSearch = {
  next?: string | undefined;
  mode?: "signin" | undefined;
  intent?: "confirm" | "recovery" | undefined;
};

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): AuthSearch => ({
    next: typeof search['next'] === "string" ? safePrivateDestination(search['next']) : undefined,
    mode: search['mode'] === "signin" ? ("signin" as const) : undefined,
    intent: search['intent'] === "confirm" || search['intent'] === "recovery" ? search['intent'] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Create your VETO — Private Decision Command" },
      { name: "description", content: "Create or access your private VETO workspace for decision intelligence, risk policy, portfolio context, Decision Memory and governed paper execution." },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "recover" | "reset";

type AuthCopy = {
  eyebrow: string;
  headline: string;
  sub: string;
  publicLive: string;
  publicLiveText: string;
  oneDecision: string;
  proof: string;
  alerts: string;
  signupTitle: string;
  signinTitle: string;
  recoverTitle: string;
  resetTitle: string;
  create: string;
  signIn: string;
  email: string;
  password: string;
  newPassword: string;
  passwordHint: string;
  forgot: string;
  back: string;
  signupCta: string;
  signinCta: string;
  recoverCta: string;
  resetCta: string;
  watchLive: string;
  language: string;
  privateNote: string;
  noCustody: string;
};

const EN: AuthCopy = {
  eyebrow: "VETO / PRIVATE DECISION COMMAND",
  headline: "Your decision system, from market context to execution.",
  sub: "Watch public intelligence for free. Create your VETO to add private risk policy, portfolio context, Decision Memory, alerts and governed VETO Agent paper execution.",
  publicLive: "VETO LIVE · PUBLIC",
  publicLiveText: "VETO watches the market continuously and updates only when trusted evidence changes.",
  oneDecision: "Governed capital decision",
  proof: "Decision Memory + outcomes",
  alerts: "VETO Agent · governed paper",
  signupTitle: "Create your VETO.",
  signinTitle: "Welcome back.",
  recoverTitle: "Recover your access.",
  resetTitle: "Set a new password.",
  create: "Create account",
  signIn: "Sign in",
  email: "Email",
  password: "Password",
  newPassword: "New password",
  passwordHint: "12+ characters",
  forgot: "Forgot password?",
  back: "Back to sign in",
  signupCta: "Create my VETO",
  signinCta: "Enter VETO",
  recoverCta: "Send recovery link",
  resetCta: "Save new password",
  watchLive: "Watch BTC Live",
  language: "Language",
  privateNote: "Private account · protected by Supabase Auth",
  noCustody: "No custody. Portfolio starts read-only; paper execution is isolated and Guarded Live stays locked.",
};

const LOCAL: Partial<Record<Locale, Partial<AuthCopy>>> = {
  ru: {
    eyebrow: "VETO / ПРИВАТНЫЙ DECISION COMMAND",
    headline: "Ваша система решений — от контекста рынка до исполнения.",
    sub: "Смотрите публичный intelligence бесплатно. Создайте VETO, чтобы добавить личную risk policy, портфельный контекст, Decision Memory, alerts и governed paper execution через VETO Agent.",
    publicLive: "VETO LIVE · ПУБЛИЧНО",
    publicLiveText: "VETO непрерывно следит за рынком и меняет решение только когда меняются подтверждённые данные.",
    oneDecision: "Управляемое решение по капиталу",
    proof: "Decision Memory + outcomes",
    alerts: "VETO Agent · governed paper",
    signupTitle: "Создайте свой VETO.",
    signinTitle: "С возвращением.",
    recoverTitle: "Восстановите доступ.",
    resetTitle: "Задайте новый пароль.",
    create: "Создать аккаунт",
    signIn: "Войти",
    email: "Почта",
    password: "Пароль",
    newPassword: "Новый пароль",
    passwordHint: "Минимум 12 символов",
    forgot: "Забыли пароль?",
    back: "Назад ко входу",
    signupCta: "Создать мой VETO",
    signinCta: "Войти в VETO",
    recoverCta: "Отправить ссылку",
    resetCta: "Сохранить пароль",
    watchLive: "Смотреть BTC Live",
    language: "Язык",
    privateNote: "Приватный аккаунт · защищён Supabase Auth",
    noCustody: "Без custody. Портфель начинается read-only; paper execution изолирован, а Guarded Live остаётся закрытым.",
  },
  es: { headline: "Tu decisión de mercado, siempre despierta.", sub: "Observa BTC gratis. Crea tu VETO para guardar el historial, recibir alertas y abrir tu espacio privado.", publicLive: "BTC LIVE · PÚBLICO", signupTitle: "Crea tu VETO.", signinTitle: "Bienvenido de nuevo.", recoverTitle: "Recupera tu acceso.", resetTitle: "Crea una nueva contraseña.", create: "Crear cuenta", signIn: "Iniciar sesión", email: "Correo", password: "Contraseña", newPassword: "Nueva contraseña", forgot: "¿Olvidaste la contraseña?", back: "Volver al inicio", signupCta: "Crear mi VETO", signinCta: "Entrar a VETO", watchLive: "Ver BTC Live", language: "Idioma" },
  de: { headline: "Deine Marktentscheidung, immer wach.", sub: "Beobachte BTC kostenlos. Erstelle dein VETO für Entscheidungshistorie, Alerts und deinen privaten Workspace.", publicLive: "BTC LIVE · ÖFFENTLICH", signupTitle: "Erstelle dein VETO.", signinTitle: "Willkommen zurück.", recoverTitle: "Zugang wiederherstellen.", resetTitle: "Neues Passwort festlegen.", create: "Konto erstellen", signIn: "Anmelden", email: "E-Mail", password: "Passwort", newPassword: "Neues Passwort", forgot: "Passwort vergessen?", back: "Zurück zur Anmeldung", signupCta: "Mein VETO erstellen", signinCta: "VETO öffnen", watchLive: "BTC Live ansehen", language: "Sprache" },
  fr: { headline: "Votre décision de marché ne dort jamais.", sub: "Suivez BTC gratuitement. Créez votre VETO pour conserver l’historique, recevoir des alertes et ouvrir votre espace privé.", publicLive: "BTC LIVE · PUBLIC", signupTitle: "Créez votre VETO.", signinTitle: "Bon retour.", recoverTitle: "Récupérez votre accès.", resetTitle: "Définissez un nouveau mot de passe.", create: "Créer un compte", signIn: "Se connecter", email: "E-mail", password: "Mot de passe", newPassword: "Nouveau mot de passe", forgot: "Mot de passe oublié ?", back: "Retour à la connexion", signupCta: "Créer mon VETO", signinCta: "Entrer dans VETO", watchLive: "Voir BTC Live", language: "Langue" },
  pt: { headline: "Sua decisão de mercado, sempre acordada.", sub: "Acompanhe BTC grátis. Crie seu VETO para histórico de decisões, alertas e seu espaço privado.", publicLive: "BTC LIVE · PÚBLICO", signupTitle: "Crie seu VETO.", signinTitle: "Bem-vindo de volta.", recoverTitle: "Recupere seu acesso.", resetTitle: "Defina uma nova senha.", create: "Criar conta", signIn: "Entrar", email: "E-mail", password: "Senha", newPassword: "Nova senha", forgot: "Esqueceu a senha?", back: "Voltar ao login", signupCta: "Criar meu VETO", signinCta: "Entrar no VETO", watchLive: "Ver BTC Live", language: "Idioma" },
  tr: { headline: "Piyasa kararın, her zaman uyanık.", sub: "BTC’yi ücretsiz izle. Karar geçmişi, uyarılar ve özel çalışma alanın için VETO hesabını oluştur.", publicLive: "BTC LIVE · HERKESE AÇIK", signupTitle: "VETO hesabını oluştur.", signinTitle: "Tekrar hoş geldin.", recoverTitle: "Erişimini kurtar.", resetTitle: "Yeni şifre belirle.", create: "Hesap oluştur", signIn: "Giriş yap", email: "E-posta", password: "Şifre", newPassword: "Yeni şifre", forgot: "Şifreni mi unuttun?", back: "Girişe dön", signupCta: "VETO’mu oluştur", signinCta: "VETO’ya gir", watchLive: "BTC Live izle", language: "Dil" },
  ar: { headline: "قرارك في السوق لا ينام.", sub: "راقب بيتكوين مجانًا. أنشئ VETO لحفظ سجل القرارات والتنبيهات ومساحة السوق الخاصة بك.", publicLive: "BTC LIVE · عام", signupTitle: "أنشئ VETO الخاص بك.", signinTitle: "مرحبًا بعودتك.", recoverTitle: "استعد وصولك.", resetTitle: "عيّن كلمة مرور جديدة.", create: "إنشاء حساب", signIn: "تسجيل الدخول", email: "البريد الإلكتروني", password: "كلمة المرور", newPassword: "كلمة مرور جديدة", forgot: "نسيت كلمة المرور؟", back: "العودة لتسجيل الدخول", signupCta: "إنشاء VETO", signinCta: "الدخول إلى VETO", watchLive: "مشاهدة BTC Live", language: "اللغة" },
  zh: { headline: "你的市场决策，永不休眠。", sub: "免费观察 BTC。创建 VETO，保存决策历史、接收提醒，并开启你的私人市场工作区。", publicLive: "BTC LIVE · 公开", signupTitle: "创建你的 VETO。", signinTitle: "欢迎回来。", recoverTitle: "恢复访问权限。", resetTitle: "设置新密码。", create: "创建账户", signIn: "登录", email: "邮箱", password: "密码", newPassword: "新密码", forgot: "忘记密码？", back: "返回登录", signupCta: "创建我的 VETO", signinCta: "进入 VETO", watchLive: "观看 BTC Live", language: "语言" },
  ja: { headline: "市場の判断は、眠らない。", sub: "BTCを無料で監視。VETOを作成して、判断履歴・アラート・プライベートな市場ワークスペースを利用できます。", publicLive: "BTC LIVE · 公開", signupTitle: "VETOを作成。", signinTitle: "おかえりなさい。", recoverTitle: "アクセスを復旧。", resetTitle: "新しいパスワードを設定。", create: "アカウント作成", signIn: "ログイン", email: "メール", password: "パスワード", newPassword: "新しいパスワード", forgot: "パスワードを忘れた？", back: "ログインへ戻る", signupCta: "VETOを作成", signinCta: "VETOに入る", watchLive: "BTC Liveを見る", language: "言語" },
  ko: { headline: "시장 결정은 잠들지 않습니다.", sub: "BTC를 무료로 지켜보세요. VETO를 만들면 결정 기록, 알림, 개인 시장 워크스페이스를 이용할 수 있습니다.", publicLive: "BTC LIVE · 공개", signupTitle: "VETO를 만드세요.", signinTitle: "다시 오신 것을 환영합니다.", recoverTitle: "접근 권한 복구.", resetTitle: "새 비밀번호 설정.", create: "계정 만들기", signIn: "로그인", email: "이메일", password: "비밀번호", newPassword: "새 비밀번호", forgot: "비밀번호를 잊으셨나요?", back: "로그인으로 돌아가기", signupCta: "내 VETO 만들기", signinCta: "VETO 입장", watchLive: "BTC Live 보기", language: "언어" },
  uk: { headline: "Рішення по ринку, яке не спить.", sub: "Слідкуйте за BTC безкоштовно. Створіть VETO для історії рішень, сповіщень і приватного робочого простору.", publicLive: "BTC LIVE · ПУБЛІЧНО", signupTitle: "Створіть свій VETO.", signinTitle: "З поверненням.", recoverTitle: "Відновіть доступ.", resetTitle: "Задайте новий пароль.", create: "Створити акаунт", signIn: "Увійти", email: "Пошта", password: "Пароль", newPassword: "Новий пароль", forgot: "Забули пароль?", back: "Назад до входу", signupCta: "Створити мій VETO", signinCta: "Увійти у VETO", watchLive: "Дивитися BTC Live", language: "Мова" },
  hi: { headline: "आपका मार्केट निर्णय, हमेशा जागता हुआ।", sub: "BTC को मुफ़्त देखें। निर्णय इतिहास, अलर्ट और निजी मार्केट वर्कस्पेस के लिए अपना VETO बनाएं।", publicLive: "BTC LIVE · सार्वजनिक", signupTitle: "अपना VETO बनाएं।", signinTitle: "वापसी पर स्वागत है।", recoverTitle: "अपनी पहुँच वापस पाएं।", resetTitle: "नया पासवर्ड सेट करें।", create: "खाता बनाएं", signIn: "साइन इन", email: "ईमेल", password: "पासवर्ड", newPassword: "नया पासवर्ड", forgot: "पासवर्ड भूल गए?", back: "साइन इन पर वापस", signupCta: "मेरा VETO बनाएं", signinCta: "VETO खोलें", watchLive: "BTC Live देखें", language: "भाषा" },
  id: { headline: "Keputusan pasar Anda, selalu terjaga.", sub: "Pantau BTC gratis. Buat VETO untuk riwayat keputusan, peringatan, dan ruang kerja pasar pribadi Anda.", publicLive: "BTC LIVE · PUBLIK", signupTitle: "Buat VETO Anda.", signinTitle: "Selamat datang kembali.", recoverTitle: "Pulihkan akses Anda.", resetTitle: "Atur kata sandi baru.", create: "Buat akun", signIn: "Masuk", email: "Email", password: "Kata sandi", newPassword: "Kata sandi baru", forgot: "Lupa kata sandi?", back: "Kembali ke masuk", signupCta: "Buat VETO saya", signinCta: "Masuk VETO", watchLive: "Lihat BTC Live", language: "Bahasa" },
};

function friendlyAuthError(value: unknown, locale: Locale) {
  const ru = locale === "ru";
  const code =
    typeof value === "object" && value !== null && "code" in value
      ? String((value as { code?: unknown }).code ?? "")
      : "";
  const status = typeof value === "object" && value !== null && "status" in value
    ? Number((value as { status?: unknown }).status)
    : 0;
  if (code === "request_timeout" || code === "unexpected_failure" || status >= 500) {
    return ru
      ? "Сервер входа VETO временно не отвечает. Это не означает, что пароль неверный. Попробуйте войти позже."
      : "VETO authentication is temporarily unavailable. This does not mean your password is wrong. Please try again later.";
  }
  if (code === "invalid_credentials") return ru ? "Почта или пароль не совпадают." : "Email or password does not match.";
  if (code === "email_not_confirmed") return ru ? "Сначала подтвердите почту. Можно отправить новую ссылку ниже." : "Confirm your email first. You can send a fresh link below.";
  if (code === "user_already_exists" || code === "email_exists") return ru ? "Аккаунт с этой почтой уже существует. Попробуйте войти." : "An account with this email already exists. Try signing in.";
  if (code === "weak_password") return ru ? "Пароль слишком простой. Используйте минимум 12 символов." : "That password is too weak. Use at least 12 characters.";
  if (code === "over_email_send_rate_limit") return ru ? "Письма отправлялись слишком часто. Подождите немного и попробуйте снова." : "Too many emails were requested. Wait a little and try again.";
  if (code === "email_address_invalid") return ru ? "Проверьте адрес электронной почты." : "Check the email address.";
  if (code === "signup_disabled") return ru ? "Создание новых аккаунтов временно недоступно." : "New account creation is temporarily unavailable.";
  if (code === "same_password") return ru ? "Новый пароль должен отличаться от текущего." : "Choose a password different from the current one.";
  if (code === "session_not_found") return ru ? "Ссылка восстановления устарела. Запросите новую." : "The recovery link has expired. Request a new one.";
  return ru ? "Не удалось завершить действие. Проверьте данные и попробуйте ещё раз." : "We could not complete that action. Check your details and try again.";
}

function AuthPage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const { locale, setLocale } = useI18n();
  const copy = useMemo<AuthCopy>(() => ({ ...EN, ...(LOCAL[locale] ?? {}) }), [locale]);
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmationPending, setConfirmationPending] = useState(false);

  // Supabase returns expired/invalid confirmation tokens in the callback URL.
  // Give the user an actionable retry state instead of an unexplained signup page.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const query = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const callbackFailure = query.get("error_code") || fragment.get("error_code");
    if (!callbackFailure) return;
    const isRecovery = query.get("intent") === "recovery";
    setMode(isRecovery ? "recover" : "signin");
    setConfirmationPending(!isRecovery);
    setError(locale === "ru"
      ? (isRecovery
        ? "Ссылка восстановления недействительна или устарела. Введите почту и запросите новую."
        : "Ссылка подтверждения недействительна или устарела. Введите почту и отправьте письмо снова.")
      : (isRecovery
        ? "Your recovery link is invalid or expired. Enter your email to request another."
        : "Your confirmation link is invalid or expired. Enter your email to resend the confirmation."));
  }, [locale]);

  useEffect(() => {
    // Password sign-in must not refresh an old/stale Supabase session first.
    // On a busy Auth database this unnecessary getSession() competes with
    // signInWithPassword() and can trigger another 500/504 or hold the auth lock.
    // Only an email confirmation/recovery callback needs to restore its session.
    if (!supabase || typeof window === "undefined") return;
    const callbackIntent = new URLSearchParams(window.location.search).get("intent");
    if (callbackIntent !== "confirm" && callbackIntent !== "recovery") return;
    let active = true;
    const resolveCallback = (intent: string | null, isRecoveryEvent = false) => {
      if (!active) return;
      if (intent === "confirm") {
        void navigate({ to: "/onboarding", replace: true });
      } else if (intent === "recovery" || isRecoveryEvent) {
        setMode("reset");
        setPassword("");
        setConfirmationPending(false);
        setMessage(locale === "ru" ? "Ссылка подтверждена. Задайте новый пароль." : "Recovery session verified. Choose a new password.");
        setError(null);
      }
    };
    const currentIntent = () => typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("intent");

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        resolveCallback(currentIntent(), true);
      } else if (event === "SIGNED_IN") {
        resolveCallback(currentIntent());
      }
    });

    // Supabase can restore a valid callback session before this listener mounts.
    // Handle that state as well, otherwise email confirmation appears stuck at signup.
    void supabase.auth.getSession().then(({ data: restored, error: restoreError }) => {
      if (!restoreError && restored.session) resolveCallback(currentIntent());
    }).catch(() => {
      // The signed-in event or an explicit login can still complete the flow.
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [locale, navigate]);

  const authRedirectUrl = (intent: "confirm" | "recovery") =>
    buildVetoAuthRedirectUrl(
      intent,
      String(import.meta.env["VITE_PUBLIC_APP_URL"] ?? ""),
      typeof window !== "undefined" ? window.location.origin : "",
      import.meta.env.DEV,
    );
  const clearState = () => { setConfirmationPending(false); setMessage(null); setError(null); setAcceptedTerms(false); };

  async function resendConfirmation() {
    setMessage(null);
    setError(null);
    if (!supabase || !email) {
      setError(locale === "ru" ? "Сначала введите почту, использованную при регистрации." : "Enter the email address you used for registration first.");
      return;
    }
    setBusy(true);
    try {
      const redirect = authRedirectUrl("confirm");
      const { error: authError } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: redirect } });
      if (authError) throw authError;
      setConfirmationPending(true);
      setMessage(locale === "ru" ? "Новое письмо подтверждения отправлено. Используйте самую свежую ссылку." : "A fresh confirmation email was sent. Use the newest link in your inbox.");
    } catch (value) {
      setError(friendlyAuthError(value, locale));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    if (mode === "signup" && !acceptedTerms) {
      setError(locale === "ru"
        ? "Перед созданием аккаунта ознакомьтесь с условиями и подтвердите согласие."
        : "Read and accept the Terms before creating an account.");
      return;
    }
    if (!supabase) {
      setError(locale === "ru" ? "Сервис аккаунтов временно недоступен. VETO Live продолжает работать." : "Account service is temporarily unavailable. VETO Live is still available.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "recover") {
        const redirect = authRedirectUrl("recovery");
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirect });
        if (authError) throw authError;
        setMessage(locale === "ru" ? "Ссылка для восстановления отправлена на почту." : "Password recovery link sent. Open it from your email to choose a new password.");
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setConfirmationPending(false);
        setMessage(locale === "ru" ? "Пароль обновлён. VETO готов." : "Password updated. Your VETO workspace is ready.");
        setPassword("");
        await navigate({ to: "/profile" });
      } else if (mode === "signup") {
        trackProductEvent("signup_start", { source: "auth_form", locale });
        const redirect = authRedirectUrl("confirm");
        const { data, error: authError } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (authError) throw authError;
        if (data.session) {
          trackProductEvent("signup_complete", { confirmation: "immediate", locale });
          setConfirmationPending(false);
          await navigate({ to: "/onboarding" });
        } else {
          trackProductEvent("signup_complete", { confirmation: "email_required", locale });
          setConfirmationPending(true);
          setMessage(locale === "ru" ? "Проверьте почту и подтвердите аккаунт. Если ссылка не работает — отправьте новую ниже." : "Check your email to confirm the account. If the link fails, resend a fresh one below.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) {
          if (authError.code === "email_not_confirmed") {
            setConfirmationPending(true);
            setError(locale === "ru" ? "Почта ещё не подтверждена. Отправьте новую ссылку ниже." : "Email is not confirmed yet. Send a fresh confirmation link below.");
            return;
          }
          throw authError;
        }
        trackProductEvent("signin_complete", { locale });
        setConfirmationPending(false);
        await navigate({ to: (next ? safePrivateDestination(next) : "/profile") as "/app", replace: true });
      }
    } catch (value) {
      setError(friendlyAuthError(value, locale));
    } finally {
      setBusy(false);
    }
  }

  const showEmail = mode !== "reset";
  const showPasswordField = mode !== "recover";
  const panelTitle = mode === "signin" ? copy.signinTitle : mode === "recover" ? copy.recoverTitle : mode === "reset" ? copy.resetTitle : copy.signupTitle;
  const submitLabel = busy ? (locale === "ru" ? "Работаем…" : "Working…") : mode === "signup" ? copy.signupCta : mode === "signin" ? copy.signinCta : mode === "recover" ? copy.recoverCta : copy.resetCta;

  return (
    <main className="veto-auth-page relative min-h-screen overflow-hidden bg-[#050608] text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_14%_12%,rgba(255,85,61,.16),transparent_26rem),radial-gradient(circle_at_82%_76%,rgba(83,108,255,.11),transparent_32rem)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[.26] [background-image:linear-gradient(rgba(255,255,255,.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.02)_1px,transparent_1px)] [background-size:72px_72px]" />
      <div className="relative mx-auto grid min-h-screen max-w-[1600px] lg:grid-cols-[1.06fr_.94fr]">
        <section className="relative flex min-h-[52vh] flex-col justify-between overflow-hidden p-6 sm:p-10 lg:min-h-screen lg:p-14 xl:p-16">
          <div className="flex items-center justify-between gap-4">
            <Link to="/" aria-label="VETO home"><Wordmark size="md" /></Link>
            <div className="flex items-center gap-2">
              <Link to="/live" className="hidden items-center gap-2 rounded-full border border-primary/20 bg-primary/[.05] px-3 py-2 text-[9px] font-semibold tracking-[.14em] text-primary transition hover:bg-primary/[.09] sm:inline-flex"><Radio className="size-3" />LIVE</Link>
              <LocaleSelect locale={locale} setLocale={setLocale} label={copy.language} />
            </div>
          </div>

          <div className="my-14 max-w-[760px] lg:my-0">
            <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.17em] text-primary"><Sparkles className="size-3.5" />{copy.eyebrow}</div>
            <h1 className="mt-6 max-w-[720px] text-[clamp(3.2rem,6.4vw,7rem)] font-semibold leading-[.88] tracking-[-.065em]">{copy.headline}</h1>
            <p className="mt-7 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">{copy.sub}</p>

            <div className="mt-9 overflow-hidden rounded-[24px] border border-white/[.08] bg-black/30 shadow-[0_24px_90px_rgba(0,0,0,.28)] backdrop-blur-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] px-5 py-4">
                <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.15em]"><span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-pos opacity-50" /><span className="relative inline-flex size-2 rounded-full bg-pos" /></span>{copy.publicLive}</div>
                <span className="text-[9px] font-medium tracking-[.12em] text-muted-foreground">THE DECISION THAT NEVER SLEEPS</span>
              </div>
              <div className="grid gap-px bg-white/[.055] sm:grid-cols-[1.25fr_.75fr]">
                <div className="bg-[#08090c] p-5 sm:p-6">
                  <div className="text-[9px] font-semibold tracking-[.16em] text-muted-foreground">CONTINUOUS MONITORING</div>
                  <p className="mt-3 max-w-lg text-sm leading-6 text-foreground/85">{copy.publicLiveText}</p>
                  <div className="mt-5 flex flex-wrap gap-2">{["STRUCTURE", "DERIVATIVES", "LIQUIDITY", "REGIME", "KRONOS"].map((item) => <span key={item} className="rounded-full border border-white/[.07] bg-white/[.025] px-2.5 py-1.5 text-[8px] font-semibold tracking-[.13em] text-muted-foreground">{item}</span>)}</div>
                </div>
                <div className="grid gap-px bg-white/[.055] sm:grid-rows-3">
                  <MiniProof icon={<Check className="size-3.5" />} text={copy.oneDecision} />
                  <MiniProof icon={<History className="size-3.5" />} text={copy.proof} />
                  <MiniProof icon={<Bot className="size-3.5" />} text={copy.alerts} />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[.06] pt-5 text-[10px] text-muted-foreground">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="size-3.5 text-pos" />{copy.noCustody}</span>
            <Link to="/live" className="inline-flex items-center gap-1.5 font-semibold text-foreground/75 transition hover:text-primary">{copy.watchLive}<ArrowRight className="size-3.5" /></Link>
          </div>
        </section>

        <section className="flex items-center border-t border-white/[.07] bg-white/[.018] p-5 backdrop-blur-3xl lg:border-l lg:border-t-0 sm:p-9 xl:p-14">
          <div className="mx-auto w-full max-w-[500px]">
            <div className="rounded-[28px] border border-white/[.085] bg-[#090a0d]/88 p-5 shadow-[0_28px_100px_rgba(0,0,0,.38)] sm:p-7 lg:p-8">
              <div className="mb-7 flex items-start justify-between gap-4">
                <div><div className="text-[9px] font-bold tracking-[.17em] text-primary">MY VETO</div><h2 className="mt-3 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">{panelTitle}</h2></div>
                <div className="grid size-11 shrink-0 place-items-center rounded-2xl border border-primary/15 bg-primary/[.055] text-primary"><LockKeyhole className="size-4" /></div>
              </div>

              {mode !== "reset" ? <div className="flex rounded-2xl border border-white/[.07] bg-black/30 p-1.5"><button type="button" onClick={() => { setMode("signup"); clearState(); }} className={`flex-1 rounded-xl px-3 py-3 text-xs font-semibold transition ${mode === "signup" ? "bg-white/[.09] text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{copy.create}</button><button type="button" onClick={() => { setMode("signin"); clearState(); }} className={`flex-1 rounded-xl px-3 py-3 text-xs font-semibold transition ${mode === "signin" ? "bg-white/[.09] text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{copy.signIn}</button></div> : null}

              <form onSubmit={submit} className="mt-6 space-y-4">
                {showEmail ? <label className="block"><span className="text-[9px] font-bold uppercase tracking-[.14em] text-muted-foreground">{copy.email}</span><div className="group relative mt-2"><Mail className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground transition group-focus-within:text-primary" /><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-13 w-full rounded-2xl border border-white/[.075] bg-black/25 py-3.5 pl-11 pr-4 text-sm outline-none transition placeholder:text-muted-foreground/45 focus:border-primary/35 focus:bg-black/35 focus:ring-4 focus:ring-primary/[.045]" placeholder="you@example.com" /></div></label> : null}
                {showPasswordField ? <label className="block"><span className="text-[9px] font-bold uppercase tracking-[.14em] text-muted-foreground">{mode === "reset" ? copy.newPassword : copy.password}</span><div className="group relative mt-2"><KeyRound className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground transition group-focus-within:text-primary" /><input type={showPassword ? "text" : "password"} required minLength={mode === "signin" ? undefined : 12} autoComplete={mode === "signup" || mode === "reset" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="h-13 w-full rounded-2xl border border-white/[.075] bg-black/25 py-3.5 pl-11 pr-12 text-sm outline-none transition placeholder:text-muted-foreground/45 focus:border-primary/35 focus:bg-black/35 focus:ring-4 focus:ring-primary/[.045]" placeholder={copy.passwordHint} /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition hover:bg-white/[.04] hover:text-foreground" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div></label> : null}

                {mode === "signin" ? <button type="button" onClick={() => { setMode("recover"); clearState(); }} className="text-xs text-muted-foreground transition hover:text-primary">{copy.forgot}</button> : null}
                {mode === "recover" ? <button type="button" onClick={() => { setMode("signin"); clearState(); }} className="text-xs text-muted-foreground transition hover:text-primary">← {copy.back}</button> : null}

                {error ? <div className="rounded-2xl border border-neg/20 bg-neg/[.055] p-3.5 text-xs leading-5 text-neg">{error}</div> : null}
                {message ? <div className="rounded-2xl border border-pos/20 bg-pos/[.055] p-3.5 text-xs leading-5 text-pos">{message}</div> : null}
                {confirmationPending && mode !== "reset" && mode !== "recover" ? <button type="button" disabled={busy || !supabaseConfigured || !email} onClick={resendConfirmation} className="inline-flex h-11 w-full items-center justify-center rounded-2xl border border-primary/25 bg-primary/[.05] px-3 text-xs font-semibold text-primary transition hover:bg-primary/[.09] disabled:opacity-40">{locale === "ru" ? "Отправить письмо подтверждения снова" : "Resend confirmation email"}</button> : null}
                {!supabaseConfigured ? <div className="rounded-2xl border border-warn/20 bg-warn/[.055] p-3.5 text-[11px] leading-5 text-warn">{locale === "ru" ? "Сервис аккаунтов временно недоступен. Публичный VETO Live продолжает работать." : "Account service is temporarily unavailable. Public VETO Live still works."}</div> : null}

                {mode === "signup" ? <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/[.08] bg-white/[.025] p-3.5 text-xs leading-6 text-muted-foreground">
                  <input type="checkbox" required checked={acceptedTerms}
                    onChange={(event) => setAcceptedTerms(event.target.checked)}
                    className="mt-1 size-4 shrink-0 accent-primary"
                    aria-label={locale === "ru" ? "Согласие с условиями VETO" : "Agree to VETO Terms"} />
                  <span>{locale === "ru" ? "Я прочитал(а) и принимаю " : "I have read and agree to the "}
                    <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                      {locale === "ru" ? "условия использования" : "Terms of Use"}
                    </a>{locale === "ru" ? ", ознакомился(лась) с " : " and have reviewed the "}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                      {locale === "ru" ? "политикой конфиденциальности" : "Privacy Policy"}
                    </a>.
                    <span className="block text-[10px] opacity-80">
                      {locale === "ru"
                        ? "Это не согласие на необязательную аналитику. Её можно отдельно настроить в политике приватности."
                        : "This does not opt you in to optional analytics, which is controlled separately."}
                    </span>
                  </span>
                </label> : null}

                <button disabled={busy || !supabaseConfigured || (mode === "signup" && !acceptedTerms)} className="inline-flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3.5 text-sm font-bold text-primary-foreground shadow-[0_18px_48px_rgba(255,85,61,.16)] transition hover:-translate-y-px hover:shadow-[0_22px_58px_rgba(255,85,61,.22)] disabled:translate-y-0 disabled:opacity-40">{submitLabel}<ArrowRight className="size-4" /></button>
              </form>

              <div className="mt-5 flex items-center justify-center gap-2 text-center text-[10px] leading-4 text-muted-foreground"><ShieldCheck className="size-3.5 text-pos" />{copy.privateNote}</div>
              <Link to="/live" className="mt-5 flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/[.075] bg-white/[.018] text-xs font-semibold text-foreground/80 transition hover:border-primary/20 hover:bg-primary/[.035] hover:text-primary"><Radio className="size-3.5" />{copy.watchLive}</Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function LocaleSelect({ locale, setLocale, label }: { locale: Locale; setLocale: (locale: Locale) => void; label: string }) {
  return <label className="relative inline-flex h-10 items-center gap-2 rounded-xl border border-white/[.075] bg-black/25 px-3 text-[9px] font-semibold tracking-[.12em] text-muted-foreground transition hover:border-white/[.14] hover:text-foreground"><Globe2 className="size-3.5 shrink-0" /><span className="sr-only">{label}</span><select aria-label={label} value={locale} onChange={(event) => setLocale(event.target.value as Locale)} className="max-w-[122px] cursor-pointer appearance-none bg-transparent pr-3 text-[10px] font-semibold tracking-normal text-foreground outline-none sm:max-w-[150px]">{LOCALE_OPTIONS.map((item) => <option key={item.code} value={item.code} className="bg-[#0b0c0f] text-foreground">{item.label}</option>)}</select><span className="pointer-events-none absolute right-2 text-[8px] text-muted-foreground">⌄</span></label>;
}

function MiniProof({ icon, text }: { icon: ReactNode; text: string }) {
  return <div className="flex items-center gap-3 bg-[#08090c] px-4 py-3.5 text-[10px] font-semibold text-foreground/78"><span className="text-primary">{icon}</span><span>{text}</span></div>;
}
