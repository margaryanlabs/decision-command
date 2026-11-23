/**
 * HELIX Private visitor/member experience.
 *
 * This is a UI gate only. The /api/helix-access endpoint reuses the exact
 * owner-scoped HELIX server access decision, including explicit pilot grants.
 * The /api/charts-live handlers STILL enforce independent trading permissions,
 * risk rules, strategy releases and account-specific approval.
 *
 * No user-controlled plan string, browser-stored tier or JWT client claim
 * can unlock these premium UI components.
 */
import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, BookOpen, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import { HelixResearchEvidence } from "./veto-helix-research-evidence";
import { VetoHelixMarketUniverse } from "./veto-helix-market-universe";
import { VetoHelixProtectiveAccess } from "./veto-helix-protective-access";
import "./veto-helix-member-gate.css";

type Identity = { owner: string; token: string } | null;
type GateKind = "checking" | "member" | "nonmember" | "unavailable";
type Resolved = { owner: string; token: string; phase: GateKind };
const client = vetoChartsSupabase();

export function VetoHelixMemberGate({ ru, children }: { ru: boolean; children: ReactNode }) {
  const [identity, setIdentity] = useState<Identity | undefined>(undefined);
  const [resolved, setResolved] = useState<Resolved | null>(null);
  const [revision, setRevision] = useState(0);
  const [showMarkets,setShowMarkets] = useState(false);
  const [clientReady, setClientReady] = useState(client !== null);

  useEffect(() => {
    if (!client) { setClientReady(false); return; }
    let alive = true;
    let eventSeen = false;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      eventSeen = true;
      setIdentity(session?.user.id && session.access_token
        ? { owner: session.user.id, token: session.access_token } : null);
    });
    // Initial session read and auth events can race; the later auth event wins.
    void client.auth.getSession().then(({ data, error }) => {
      if (!alive || eventSeen) return;
      setIdentity(!error && data.session?.user.id && data.session.access_token
        ? { owner: data.session.user.id, token: data.session.access_token } : null);
    }).catch(() => { if (alive && !eventSeen) setIdentity(null); });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!identity || !clientReady) return;
    const request = new AbortController();
    // Only an authenticated, owner-scoped server response is accepted.
    void fetch("/api/helix-access", {
      cache: "no-store", credentials: "same-origin", signal: request.signal,
      headers: { Authorization: "Bearer " + identity.token },
    }).then(async response => {
      if (!response.ok) throw Error("MEMBERSHIP_UNAVAILABLE");
      return response.json() as Promise<unknown>;
    }).then(payload => {
      if (request.signal.aborted) return;
      const data=payload&&typeof payload==="object"&&!Array.isArray(payload)
        ? payload as Record<string,unknown> : null;
      if(!data||data["ok"]!==true||
        typeof data["helixGranted"]!=="boolean"||
        data["source"]!=="HELIX_OWNER_SERVER_ACCESS"||
        data["liveOrderAuthorized"]!==false)throw Error("INVALID_HELIX_ACCESS_REPLY");
      setResolved({ owner: identity.owner, token: identity.token,
        phase: data["helixGranted"] ? "member" : "nonmember" });
    }).catch(() => {
      if (!request.signal.aborted)
        setResolved({ owner: identity.owner, token: identity.token, phase: "unavailable" });
    });
    return () => request.abort();
  }, [identity, revision, clientReady]);

  // Keep any previous member response invisible immediately after sign-out,
  // refresh-token rotation, account change, or an unknown auth state.
  const phase: GateKind = !clientReady ? "nonmember"
    : identity === undefined ? "checking"
    : identity === null ? "nonmember"
    : resolved?.owner === identity.owner && resolved.token === identity.token
      ? resolved.phase : "checking";
  const signedIn = !!identity;

  if (phase === "member") return <>{children}</>;

  if (phase === "checking") return <div className="vhp-explorer">
    <section className="vhp-gate vhp-gate--pending" aria-live="polite" aria-busy="true">
      <span className="vhp-gate-kicker">HELIX / ACCESS VERIFICATION</span>
      <p>{ru ? "Проверяем ваш доступ к HELIX Private…" : "Verifying your HELIX Private membership…"}</p>
      {identity && <a href="/account?view=exchange">{ru ? "Управление безопасностью биржи" : "Exchange safety controls"}</a>}
    </section>
    {identity && <VetoHelixProtectiveAccess ru={ru} identity={identity}/>}
  </div>;

  if (phase === "unavailable") return <div className="vhp-explorer">
    <section className="vhp-gate" role="status">
    <span className="vhp-gate-kicker"><LockKeyhole size={14} aria-hidden="true"/> HELIX / SECURE ACCESS</span>
    <h2>{ru ? "Не удалось проверить доступ" : "Unable to verify membership"}</h2>
    <p>{ru
      ? "Ваш аккаунт и торговые данные не потеряны. Проверка подписки временно недоступна; управление торговлей закрыто до ответа сервера."
      : "Your account and trade records are not presumed lost. Membership verification is unavailable; private trading controls remain closed until the server responds."}</p>
    <div className="vhp-gate-actions">
      {clientReady && signedIn && <button type="button" onClick={() => {
        setResolved(null);
        setRevision(v => v + 1);
      }}><RefreshCw size={15} aria-hidden="true"/>{ru ? "Повторить проверку" : "Retry verification"}</button>}
      <a href="/account?view=membership">{ru ? "Открыть кабинет" : "Open account"} <ArrowUpRight size={14}/></a>
    </div>
    </section>
    {identity && <VetoHelixProtectiveAccess ru={ru} identity={identity}/>}
    <HelixResearchEvidence ru={ru}/>
  </div>;

  return <div className="vhp-explorer">
    <section className="vhp-gate" aria-labelledby="vhp-explorer-title">
      <span className="vhp-gate-kicker"><BookOpen size={14} aria-hidden="true"/> HELIX / RESEARCH EXPLORER</span>
      <h2 id="vhp-explorer-title">{ru
        ? "Исследования открыты. Торговый центр — для участников HELIX."
        : "Explore the intelligence. Command your trading with HELIX."}</h2>
      <p>{ru
        ? "Познакомьтесь с историческими рыночными исследованиями и подходом HELIX к принятию решений. Подписка открывает закрытый командный центр, управление подключениями и контролем риска при наличии подтверждённых серверных допусков."
        : "Explore recorded market research and the decision process behind HELIX. Membership opens the private command experience, connected-account management and risk controls, subject to verified server permissions."}</p>
      <div className="vhp-explorer-features">
        <span><ShieldCheck size={15} aria-hidden="true"/>{ru ? "Анализ рыночных режимов" : "Market-regime analysis"}</span>
        <span><ShieldCheck size={15} aria-hidden="true"/>{ru ? "Проверка гипотез" : "Hypothesis challenges"}</span>
        <span><ShieldCheck size={15} aria-hidden="true"/>{ru ? "Контроль риска" : "Risk-first decisions"}</span>
      </div>
      <div className="vhp-gate-actions">
        <a className="vhp-gate-primary" href="/billing?plan=HELIX">
          {ru ? "HELIX Private · $149/мес." : "Explore membership · $149/month"} <ArrowUpRight size={14}/>
        </a>
        <a href={signedIn ? "/account?view=membership" : "/account?view=profile"}>
          {signedIn ? (ru ? "Моя подписка" : "My membership") : (ru ? "Войти / Регистрация" : "Sign in / Create account")}
        </a>
      </div>
      <small>{!clientReady
        ? (ru ? "Исследования доступны для просмотра. Вход временно недоступен — подключение Auth не настроено."
          : "Research remains available. Sign-in is currently unavailable because the Auth connection is not configured.")
        : (ru ? "Доступность оформления подписки и торговых функций определяется сервером."
          : "Subscription checkout and trading capabilities depend on independently verified service availability.")}</small>
    </section>
    {identity && <VetoHelixProtectiveAccess ru={ru} identity={identity}/>}
    <HelixResearchEvidence ru={ru}/>
    <section className="vhp-explorer-universe">
      <button type="button" aria-expanded={showMarkets}
        onClick={()=>setShowMarkets(v=>!v)}>
        {ru?"Исследовать рынки бирж":"Browse exchange markets"}
      </button>
      {showMarkets && <VetoHelixMarketUniverse ru={ru}/>}
    </section>
  </div>;
}
