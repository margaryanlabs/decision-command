import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  ChartNoAxesCombined,
  Database,
  History,
  LockKeyhole,
  LogIn,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useMarketState } from "@/data/intelligence/use-market-state";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { safePrivateDestination } from "@/domain/private-access-routing";
import { useI18n } from "@/lib/i18n";
import "./private-access-gateway.css";

const modules = [
  { prefix: "/portfolio", en: "Portfolio", ru: "Портфель", icon: Wallet,
    enDetail: "Your positions, risk context and exposure.", ruDetail: "Позиции, риск и экспозиция." },
  { prefix: "/bots", en: "VETO Agent", ru: "VETO Agent", icon: Bot,
    enDetail: "Governed agent and paper-trade controls.", ruDetail: "Контроль агента и виртуальных сделок." },
  { prefix: "/behavior-memory", en: "Decision Memory", ru: "Память решений", icon: History,
    enDetail: "Verified decision history and outcomes.", ruDetail: "История решений и их результатов." },
  { prefix: "/app", en: "Decision Command", ru: "Центр решений", icon: ChartNoAxesCombined,
    enDetail: "One asset, one decision and its evidence.", ruDetail: "Один актив, одно решение, доказательства." },
] as const;

/** The guest landing is a real product doorway, not an auth error or a fake live demo. */
export function PrivateAccessGateway({ pathname }: { pathname: string }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const runtime = useRuntimeHealth();
  const market = useMarketState();
  const destination = safePrivateDestination(pathname);
  const module = modules.find((item) => pathname === item.prefix || pathname.startsWith(item.prefix + "/"));
  const selectedName = module ? (ru ? module.ru : module.en) : (ru ? "Личный кабинет" : "Private workspace");
  const verifiedCount = PRODUCTION_DECISION_SYMBOLS.filter((symbol) => market.trustedBySymbol[symbol] === true).length;
  const connecting = market.transport === "CONNECTING";
  const runtimeLabel = runtime.effective === "LIVE"
    ? (ru ? "Heartbeat подтверждён" : "Heartbeat verified")
    : runtime.transport === "CONNECTING"
      ? (ru ? "Проверяем heartbeat" : "Checking heartbeat")
      : (ru ? "Heartbeat не подтверждён" : "Heartbeat not verified");

  return (
    <div className="veto-gateway">
      <section className="veto-gateway__hero" aria-labelledby="veto-gateway-title">
        <div className="veto-gateway__copy">
          <div className="veto-gateway__eyebrow"><LockKeyhole size={13} aria-hidden="true" />
            VETO / PRIVATE COMMAND
          </div>
          <div className="veto-gateway__location">
            <span>{ru ? "Ваш маршрут" : "Your destination"}</span>
            <ArrowRight size={13} aria-hidden="true" />
            <strong>{selectedName}</strong>
          </div>
          <h1 id="veto-gateway-title">
            {ru ? "Рынок открыт. Ваш центр решений — личный." : "The market is open. Your command centre is private."}
          </h1>
          <p className="veto-gateway__lead">
            {ru
              ? "Вы можете изучать рынки без регистрации. Для портфеля, личных правил риска и истории решений нужен аккаунт. После входа мы вернём вас в выбранный раздел."
              : "Explore public markets without signing in. Portfolio context, personal risk rules and decision memory require an account. After signing in, return to the section you chose."}
          </p>
          <div className="veto-gateway__actions">
            <Link
              to="/auth"
              search={{ mode: "signin", next: destination }}
              className="veto-gateway__primary"
            >
              <LogIn size={17} aria-hidden="true" />
              {ru ? "Войти и продолжить" : "Sign in and continue"}
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link to="/markets" className="veto-gateway__secondary">
              {ru ? "Смотреть рынки" : "Explore markets"}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="veto-gateway__trust">
            <ShieldCheck size={16} aria-hidden="true" />
            {ru
              ? "Авторизация не является подпиской PRO и не разрешает торговлю. Доступ и риск проверяются отдельно."
              : "Signing in does not grant PRO or trading authority. Entitlements and risk gates remain independent."}
          </div>
        </div>
        <div className="veto-gateway__preview" aria-label={ru ? "Возможности личного кабинета" : "Private workspace features"}>
          <div className="veto-gateway__preview-head">
            <span>MY VETO / WORKSPACES</span>
            <span className="veto-gateway__preview-lock"><LockKeyhole size={12} aria-hidden="true" />{ru ? "После входа" : "Sign in required"}</span>
          </div>
          {modules.map(({ prefix, en, ru: ruName, enDetail, ruDetail, icon: Icon }, index) => (
            <div key={prefix} className="veto-gateway__module" data-selected={module?.prefix === prefix ? "true" : "false"}>
              <span className="veto-gateway__index">{String(index + 1).padStart(2, "0")}</span>
              <span className="veto-gateway__module-icon"><Icon size={19} aria-hidden="true" /></span>
              <span className="veto-gateway__module-text">
                <strong>{ru ? ruName : en}</strong>
                <small>{ru ? ruDetail : enDetail}</small>
              </span>
              <LockKeyhole className="veto-gateway__module-lock" size={15} aria-hidden="true" />
            </div>
          ))}
          <div className="veto-gateway__preview-foot">
            {ru ? "Превью разделов — без вымышленных результатов и сигналов." : "Workspace preview · no simulated decisions or returns."}
          </div>
        </div>
      </section>

      <div className="veto-gateway__status">
        <div className="veto-gateway__status-copy">
          <Database size={17} aria-hidden="true" />
          <div>
            <strong>{ru ? "Публичная прозрачность источников" : "Public source transparency"}</strong>
            <span>{runtimeLabel} · {connecting
              ? (ru ? "Проверяем рыночные записи" : "Checking market records")
              : (ru ? `Актуальных состояний: ${verifiedCount}/${PRODUCTION_DECISION_SYMBOLS.length}` : `Verified states: ${verifiedCount}/${PRODUCTION_DECISION_SYMBOLS.length}`)}</span>
          </div>
        </div>
        <Link to="/system-status">
          {ru ? "Проверить данные" : "Inspect sources"}
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
