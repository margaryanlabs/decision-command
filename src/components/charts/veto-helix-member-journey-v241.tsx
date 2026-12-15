/**
 * HELIX Private V241 — membership-aware customer journey, presentation only.
 *
 * This component reads the existing owner-scoped /api/helix-access route.
 * The server trading API independently enforces HELIX/venue/risk permissions.
 * A positive membership readout is NOT an order authorization.
 * Crucially, this component does not hide the restored Command Center.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ArrowRight, RefreshCw, ShieldCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import { HELIX_MEMBERSHIP_PROPOSAL } from "@/domain/veto-helix-catalog";
import "./veto-helix-member-journey-v241.css";
import {HelixGuestShowcase} from "./veto-helix-guest-showcase-v249";

type Identity = { owner: string; token: string } | null;
type Access = "member" | "nonmember" | "unavailable";
type Verdict = {owner:string;token:string;access:Access};
type Phase = Access | "visitor" | "checking";
type Placement = "hero" | "discover" | "overview";

function useHelixAccess() {
  const [identity, setIdentity] = useState<Identity | undefined>(undefined);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [authAvailable, setAuthAvailable] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [authRevision, setAuthRevision] = useState(0);

  useEffect(() => {
    const client = vetoChartsSupabase();
    if (!client) {
      setAuthAvailable(false);
      setIdentity(null);
      return;
    }
    let alive = true;
    let eventSeen = false;
    const receive = (session: {user?:{id?:string};access_token?:string}|null) => {
      if (!alive) return;
      setAuthAvailable(true);
      const owner = session?.user?.id;
      const token = session?.access_token;
      setIdentity(owner && token ? {owner,token} : null);
    };
    const {data:{subscription}} = client.auth.onAuthStateChange((_event, session) => {
      eventSeen = true;
      receive(session);
    });
    void client.auth.getSession().then(({data,error}) => {
      if (!alive || eventSeen) return;
      if (error) {
        setAuthAvailable(false);
        setIdentity(null);
        return;
      }
      receive(data.session);
    }).catch(() => {
      if (alive && !eventSeen) {
        setAuthAvailable(false);
        setIdentity(null);
      }
    });
    return () => {alive = false; subscription.unsubscribe();};
  }, [authRevision]);

  useEffect(() => {
    if (!identity) return;
    const controller = new AbortController();
    setVerdict(null);
    void fetch("/api/helix-access", {
      method: "GET",
      headers: {Authorization: "Bearer " + identity.token},
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw Error("ACCESS_CHECK_UNAVAILABLE");
      return response.json() as Promise<unknown>;
    }).then(payload => {
      if (controller.signal.aborted) return;
      if (!payload || typeof payload !== "object" || Array.isArray(payload))
        throw Error("ACCESS_CHECK_INVALID");
      const result = payload as Record<string, unknown>;
      if (result["ok"] !== true ||
          result["source"] !== "HELIX_OWNER_SERVER_ACCESS" ||
          typeof result["helixGranted"] !== "boolean" ||
          result["liveOrderAuthorized"] !== false)
        throw Error("ACCESS_CHECK_INVALID");
      setVerdict({
        owner: identity.owner, token: identity.token,
        access: result["helixGranted"] ? "member" : "nonmember",
      });
    }).catch(() => {
      if (!controller.signal.aborted)
        setVerdict({owner:identity.owner,token:identity.token,access:"unavailable"});
    });
    return () => controller.abort();
  }, [identity?.owner, identity?.token, refresh]);

  const phase:Phase = !authAvailable ? "unavailable"
    : identity === undefined ? "checking"
    : identity === null ? "visitor"
    : verdict?.owner === identity.owner && verdict.token === identity.token
      ? verdict.access : "checking";

  return {phase, recheck:() => {
    setAuthAvailable(true);
    setIdentity(undefined);
    setVerdict(null);
    setAuthRevision(x => x+1);
    setRefresh(x => x+1);
  }};
}

const copy = {
  en: {
    member: "HELIX access confirmed",
    memberHint: "Your private command workspace is available. Exchange orders still require verified account and risk approval.",
    visitor: "Explore HELIX before joining",
    visitorHint: "Study the decision process and research evidence, then choose private membership when ready.",
    nonmember: "Discover the private trading system",
    nonmemberHint: "Your account has no confirmed HELIX access. Review membership without losing access to the public research experience.",
    unavailable: "HELIX access could not be checked",
    unavailableHint: "Account and trading permissions are not inferred. Your existing exchange safety controls remain available.",
    checking: "Checking HELIX membership",
    checkingHint: "Public research and the existing Command Center remain available while account status is checked.",
    open: "Open Command Center", plans: "Membership details", login: "Sign in",
    manage: "Manage membership", retry: "Retry access check", safety: "Exchange safety",
    start: "Private execution onboarding", startNote: "Follow the existing account and risk checks before enabling a live strategy.",
    step1: "01 / Verify exchange", step2: "02 / Set risk mandate", step3: "03 / Review positions",
    from: "Membership from", month: "/ month", public: "Public research stays accessible",
  },
  ru: {
    member: "Доступ HELIX подтверждён",
    memberHint: "Ваш торговый центр доступен. Для реальных ордеров отдельно проверяются биржа, счёт и ограничения риска.",
    visitor: "Исследуйте HELIX до подписки",
    visitorHint: "Изучите решения системы и данные исследований, затем выбирайте приватное членство.",
    nonmember: "Откройте возможности HELIX Private",
    nonmemberHint: "Доступ HELIX для аккаунта пока не подтверждён. Исследования остаются доступны без подписки.",
    unavailable: "Проверка доступа HELIX недоступна",
    unavailableHint: "Разрешения на торговлю не предполагаются. Защитное управление подключениями остаётся доступным.",
    checking: "Проверяем доступ HELIX",
    checkingHint: "Исследования и прежний торговый центр доступны, пока проверяется статус аккаунта.",
    open: "Открыть Command Center", plans: "Условия подписки", login: "Войти",
    manage: "Моя подписка", retry: "Повторить проверку", safety: "Безопасность биржи",
    start: "Подключение к Live", startNote: "Перед запуском стратегии пройдите проверку счёта и настроек риска.",
    step1: "01 / Проверить биржу", step2: "02 / Настроить риск", step3: "03 / Проверить позиции",
    from: "Членство", month: "/ месяц", public: "Исследования доступны бесплатно",
  },
} as const;

const HelixMembershipContext=createContext<ReturnType<typeof useHelixAccess>|null>(null);
export function HelixMembershipProvider({children}:{children:ReactNode}) {
  const value=useHelixAccess();
  return <HelixMembershipContext.Provider value={value}>{children}</HelixMembershipContext.Provider>;
}

/** The route defaults to the product experience only for confirmed guest states.
 * Members keep the restored operational workspace. Unknown/verifier-error states
 * are never reclassified as nonmembers, and no server order gates are changed.
 */
export function HelixGuestPresentationGate({ru,enabled,children}:{
  ru:boolean;enabled:boolean;children:ReactNode;
}) {
  const access=useContext(HelixMembershipContext);
  if (!enabled || !access) return <>{children}</>;
  if (access.phase==="visitor" || access.phase==="nonmember")
    return <HelixGuestShowcase ru={ru} signedIn={access.phase==="nonmember"}/>;
  if (access.phase==="checking") return <section className="vh249-pending" role="status" aria-busy="true">
    <h1>HELIX Private</h1>
    <p>{ru?"Проверяем доступ к вашему торговому центру…":"Verifying access to your trading workspace…"}</p>
  </section>;
  // Verified members and verification errors retain access to the existing
  // interface. Real execution still independently requires server permission.
  return <>{children}</>;
}

export function VetoHelixMemberJourney({ru, placement}: {ru:boolean;placement:Placement}) {
  const access=useContext(HelixMembershipContext);
  if(!access) return null;
  return <VetoHelixMemberJourneyContent ru={ru} placement={placement} phase={access.phase} recheck={access.recheck}/>;
}
function VetoHelixMemberJourneyContent({ru, placement, phase, recheck}: {
  ru:boolean; placement:Placement; phase:Phase; recheck:()=>void;
}) {
  const t=ru?copy.ru:copy.en;
  if (placement==="hero") return <div className="vhx-member-bar" data-helix-member-journey={phase} aria-live="polite">
    {phase==="member" ? <>
      <span className="vhx-member-confirmed"><ShieldCheck size={14} aria-hidden="true"/>{t.member}</span>
      <a className="vhx-secondary" href="/account?view=membership">{t.manage} <ArrowRight size={14} aria-hidden="true"/></a>
    </> : phase==="visitor" || phase==="nonmember" ? <>
      <a className="vhx-secondary" href="/billing?plan=HELIX">{t.plans} <ArrowRight size={14} aria-hidden="true"/></a>
      <span className="vhx-member-detail">${HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd} {t.month}</span>
    </> : <>
      <span className="vhx-member-detail" role="status">{phase==="checking"?t.checking:t.unavailable}</span>
      {phase==="unavailable" && <button className="vhx-member-retry" onClick={recheck} type="button"><RefreshCw size={14} aria-hidden="true"/>{t.retry}</button>}
    </>}
  </div>;

  if (placement==="discover") return <section className="vhx-membership-card" data-helix-member-journey={phase} aria-live="polite">
    <div>
      <span className="vhx-eyebrow">HELIX / PRIVATE MEMBERSHIP</span>
      <h3>{phase==="member"?t.member:(ru?"Откройте возможности HELIX Private":"Explore HELIX Private")}</h3>
      <p>{phase==="member"
        ? (ru?"Профессиональная аналитика, управление рисками и работа с подключёнными биржами доступны в вашем торговом центре."
          :"Your private command centre brings research, risk controls and connected trading workflows together.")
        : (ru?"Профессиональный подход к рынку: исследования, сценарии решений и инструменты управления капиталом в единой системе."
          :"A professional approach to markets: research, decision scenarios and capital controls in one connected workspace.")}</p>
      <span className="vhx-member-price">${HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd} {t.month}</span>
    </div>
    <div className="vhx-membership-actions">
      {phase==="member" ? <>
        <Link className="vhx-primary" to="/helix-private" search={{view:undefined,mode:"live"}}>{t.open} <ArrowRight size={14} aria-hidden="true"/></Link>
        <a className="vhx-secondary" href="/account?view=membership">{t.manage}</a>
      </> : phase==="visitor" || phase==="nonmember" ? <>
        <a className="vhx-primary" href="/billing?plan=HELIX">{t.plans} <ArrowRight size={14} aria-hidden="true"/></a>
        <a className="vhx-secondary" href={phase==="visitor"?"/account?view=profile":"/account?view=membership"}>{phase==="visitor"?t.login:t.manage}</a>
      </> : <>
        <Link className="vhx-secondary" to="/helix-private" search={{view:undefined,mode:"live"}}>{t.open}</Link>
        {phase==="unavailable" && <button className="vhx-member-retry" type="button" onClick={recheck}>{t.retry}</button>}
        <Link className="vhx-secondary" to="/helix-private" search={{view:"markets",mode:"live"}}>{ru?"Исследовать рынки":"Explore markets"}</Link>
      </>}
    </div>
    <div className="vh-master-membership-boundary" data-helix-membership-boundary>
      <strong>{t[phase]}</strong><p>{t[(phase+"Hint") as keyof typeof t]}</p>
      <p>{ru?"Подписка не разрешает реальные сделки. Версия стратегии, счёт, Risk Firewall и согласие проверяются независимо.":"Membership is not live order authorization. Strategy release, account, Risk Firewall and consent are checked independently."}</p>
    </div>
  </section>;

  return <section className="vhx-member-onboarding" data-helix-member-journey={phase} aria-live="polite">
    <div className="vhx-member-onboarding-top">
      <div>
        <span className="vhx-eyebrow">HELIX / MEMBERSHIP & ACCESS</span>
        <h3>{phase==="member"?t.start:t[phase]}</h3>
        <p>{phase==="member"?t.startNote:t[(phase+"Hint") as keyof typeof t]}</p>
      </div>
      {phase==="nonmember" || phase==="visitor" ?
        <a className="vhx-secondary" href={ru?"/?lang=ru#private-access":"/#private-access"}>{ru?"Условия доступа":"Access terms"} <ArrowRight size={14} aria-hidden="true"/></a> :
        phase==="unavailable" ? <button className="vhx-member-retry" type="button" onClick={recheck}>{t.retry}</button> :
        null}
    </div>
    {phase==="member" && <div className="vhx-member-steps">
      <Link to="/helix-private" search={{view:"exchanges",mode:"live"}}>{t.step1}<ArrowRight size={14} aria-hidden="true"/></Link>
      <Link to="/helix-private" search={{view:"risk",mode:"live"}}>{t.step2}<ArrowRight size={14} aria-hidden="true"/></Link>
      <Link to="/helix-private" search={{view:"positions",mode:"live"}}>{t.step3}<ArrowRight size={14} aria-hidden="true"/></Link>
    </div>}
  </section>;
}
