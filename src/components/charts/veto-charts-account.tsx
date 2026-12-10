import { VetoChartPriceAlerts } from "./veto-chart-price-alerts";
import { VetoAccountNotificationInbox } from "./veto-account-notification-inbox";
import {readVerifiedChartsBillingSnapshot} from "@/domain/veto-charts-billing-readout";
import { resolveChartsOwnerTier } from "@/domain/veto-charts-tier-access";
import {lazy,Suspense,useCallback,useEffect,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {useI18n, translate, translateDocument, type Locale} from "@/lib/i18n";
import { VETO_ACCOUNT_SHELL } from "@/lib/veto-account-shell-copy";
import { ACCOUNT_AUTH_COPY, accountAuthError } from "@/lib/veto-account-auth-copy";
import { localizedPublicHref, chartsProductSite } from "@/lib/veto-charts-public-seo";
import {decisionAiNavigationAvailable} from "@/domain/veto-pcc-ai-handoff";
import {VetoLanguageSwitcher} from "@/components/charts/veto-language-switcher";
import {VetoLiveWorkspace} from "./veto-execution-workspace";
import {readAccountTab,readAccountRun,readAccountPaperStrategy,readBotMode,accountHref,safeAuthReturn,isChartsAccountPath,type ChartsAccountTab,type ChartsBotMode} from "@/domain/veto-charts-account-route";
import {ArrowLeft,ArrowRight,Bookmark,CheckCircle2,KeyRound,LoaderCircle,LockKeyhole,
  Mail,Plus,ShieldAlert,ShieldCheck,Star,Trash2,BellRing,UserRound,Send,ChartCandlestick,Globe2,Settings2,ChevronRight,Link2,LayoutDashboard,Cloud,ExternalLink,Bot,BookOpen,FlaskConical,Wallet,Menu,X,Users,CreditCard,LifeBuoy,ChevronDown} from "lucide-react";
import type {User} from "@supabase/supabase-js";
import {isCurrentChartsMember} from "@/domain/veto-charts-v133-owner-guard";
import {VetoChartsBillingDashboard} from "./veto-charts-billing-dashboard";
import {chartsOAuthEnabled,verifiedChartsOAuthRedirect,type ChartsOAuthProvider} from "@/domain/veto-charts-oauth-guard";
import {
  chartsWorkstationCloudReady,normalizeMarketSymbol,readTelegramInitData,vetoChartsPublishableKey,
  vetoChartsSupabase,vetoChartsTelegramEndpoint,
} from "@/lib/veto-charts-identity";
import "./veto-charts-account.css";
import "./veto-charts-v86-entry.css";
import "./veto-charts-v91-intelligence-brand.css";
import "./veto-charts-v92-access.css";
import "./veto-charts-v110-account.css";
import "./veto-charts-command-center.css";
import "./veto-charts-profile-locale.css";
import "./veto-charts-v172-account-workspace.css";
import "./veto-charts-v210-bot-modes.css";
import "./veto-responsive-account.css";
import "./veto-pcc-premium.css";
import {VetoChartsMemberCommand} from "./veto-charts-member-command";
import {useTodayResume} from "./veto-today-resume";
import {VetoPersonalWorkspaces} from "./veto-personal-workspaces";
import { VetoChartDrawingBackup } from "./veto-chart-drawing-backup";
import {VetoChartsCloudPresetPanel} from "./veto-charts-v76-cloud-preset";
import {v86PublicEmailReadiness} from "@/domain/veto-charts-v86-entry";
import {chartLinkForSavedMarket,chartLinkForSavedWatch,readRequestedChartMarket,readRequestedChartInterval} from "@/domain/veto-charts-v74-market-links";
import {fetchChartMarkets} from "@/data/market/market-intelligence";
import {isVerifiedWatchlistMarket,normalizeVetoMemberEmail,otpRetrySeconds,
  VETO_EMAIL_OTP_RETRY_MS,VETO_EMAIL_OTP_LENGTH,normalizeVetoEmailOtp,isValidVetoEmailOtp,watchlistPrecheck} from "@/domain/veto-charts-v75-account-guard";

const VetoAccountAssetContext=lazy(()=>import("./veto-account-asset-context")
  .then(x=>({default:x.VetoAccountAssetContext})));
const VetoChartsExchangeReadOnly=lazy(()=>import("./veto-charts-v112-trading-lab")
  .then(x=>({default:x.VetoChartsExchangeReadOnly})));
const VetoChartsLiveTradingLab=lazy(()=>import("./veto-charts-live-trading-lab")
  .then(x=>({default:x.VetoChartsLiveTradingLab})));
const VetoChartsWatchCenter=lazy(()=>import("./veto-charts-v127-watch-center")
  .then(m=>({default:m.VetoChartsWatchCenter})));
const VetoChartsPaperPulse=lazy(()=>import("./veto-charts-paper-pulse").then(m=>({default:m.VetoChartsPaperPulse})));
const VetoAutoPaperLive=lazy(()=>import("./veto-auto-paper-live").then(m=>({default:m.VetoAutoPaperLive})));
const VetoChartsProspectiveMemory=lazy(()=>import("./veto-charts-prospective-memory")
  .then(x=>({default:x.VetoChartsProspectiveMemory})));
const VetoChartsPaperJournal=lazy(()=>import("./veto-charts-v112-trading-lab")
  .then(x=>({default:x.VetoChartsPaperJournal})));
const VetoChartsQuantLab=lazy(()=>import("./veto-charts-v112-trading-lab")
  .then(x=>({default:x.VetoChartsQuantLab})));
type Mode="register"|"login";
const workspaceSections = [
  {id:"overview", en:"Overview", ru:"Обзор", Icon:LayoutDashboard},
  {id:"workspaces", en:"My Workspaces", ru:"Мои рабочие пространства", Icon:Cloud},
  {id:"bots", en:"My Bots", ru:"Мои боты", Icon:Bot},
  {id:"portfolio", en:"Portfolio & Performance", ru:"Портфель и результаты", Icon:ChartCandlestick},
  {id:"asset", en:"Asset intelligence", ru:"Анализ рынка", Icon:Globe2},
  {id:"exchange", en:"Exchanges", ru:"Биржи", Icon:Wallet},
  {id:"journal", en:"Decisions & Journal", ru:"Решения и журнал", Icon:BookOpen},
  {id:"risk", en:"Risk Center", ru:"Контроль риска", Icon:ShieldCheck},
  {id:"membership", en:"Membership", ru:"Подписка", Icon:CreditCard},
  {id:"watch", en:"Watch & Notifications", ru:"Наблюдения и уведомления", Icon:BellRing},
  {id:"watchlist", en:"Saved Markets", ru:"Мои рынки", Icon:Bookmark},
  {id:"quant", en:"Strategy Lab", ru:"Strategy Lab", Icon:FlaskConical},
  {id:"cloud", en:"Sync", ru:"Синхронизация", Icon:Cloud},
  {id:"profile", en:"Settings", ru:"Настройки", Icon:Settings2},
] as const;

const pccNavigationGroups = [{"key":"desk","en":"Command","ru":"Управление","ids":["overview","workspaces","asset","watchlist"]},{"key":"research","en":"Research & capital","ru":"Исследования и капитал","ids":["portfolio","journal","risk","watch","quant","bots","exchange"]},{"key":"account","en":"Account","ru":"Аккаунт","ids":["membership","cloud","profile"]}] as const;

type AccountTab=ChartsAccountTab;
type Member={user:User;displayName:string;locale:"ru"|"en";favorites:string[];plan:string;membershipVerified:boolean;activeUntil:string|null;helix:boolean};
type TelegramMember={telegramId:number;displayName:string;favorites:string[];token:string};
type TelegramResult={ok?:boolean;error?:string;token?:string;
  user?:{id?:number;first_name?:string;username?:string};
  favorites?:string[]};

const client=vetoChartsSupabase();
const SYMBOLS=["BTC","ETH","SOL","XRP","DOGE","BNB"];
const message=(error:unknown):string=>error instanceof Error?error.message:
  (typeof error==="object"&&error!==null&&"message" in error
    ?String(error.message):accountAuthError("requestFailed"));
function deliveryError(error:unknown):string{
  const original=message(error);
  if(/email address not authorized|not authorized to send|recipient not authorized/i.test(original))
    return accountAuthError("emailRestricted");
  if(/rate.limit|too many requests|429/i.test(original))
    return accountAuthError("rateLimited");
  return original;
}
function otpVerificationError(error:unknown):string {
  const raw=message(error);
  if(/token has expired|token.*invalid|expired.*token|otp expired|invalid.*otp|invalid.*token/i.test(raw))
    return accountAuthError("otpExpired");
  return raw;
}
function telegramError(code:string):string{
  if(code==="TELEGRAM_LOGIN_NOT_CONFIGURED")
    return accountAuthError("telegramNotLinked");
  if(code==="ORIGIN_NOT_AUTHORIZED")
    return accountAuthError("telegramOrigin");
  if(code==="INVALID_TELEGRAM_INIT_DATA")
    return accountAuthError("telegramInvalid");
  if(code==="RETRY_AFTER_10_SECONDS")
    return accountAuthError("telegramRetry");
  if(code==="SESSION_EXPIRED")
    return accountAuthError("telegramExpired");
  return code;
}

export function VetoChartsAccountPage({initialMode="register"}:{initialMode?:Mode}={}){
  const {locale,setLocale}=useI18n();
  const ru=locale==="ru";
  const shell=VETO_ACCOUNT_SHELL[locale];
  const auth=ACCOUNT_AUTH_COPY[locale];
   // V132: an explicit QA frontend with a real public Charts key must never
  // *offer* self-signup; only pre-existing Charts accounts can request OTP.
  // This is a UI safety gate, not server enforcement of Supabase signups.
  const existingUserQa=import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_QA"]==="true";
  // A controlled public launch permits existing sign-ins while new-account
  // email flow and two-owner paper isolation await actual acceptance.
  const existingUserOnly=existingUserQa||
    import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_ONLY"]==="true";
  const [mode,setMode]=useState<Mode>(existingUserOnly?"login":initialMode);
  const emailPublicReady=v86PublicEmailReadiness(
    import.meta.env["VITE_VETO_CHARTS_EMAIL_PUBLIC_READY"]);
  const [email,setEmail]=useState("");
  const [code,setCode]=useState("");
  const [codeSent,setCodeSent]=useState(false);
  const [otpRetryAt,setOtpRetryAt]=useState(0);
  const [otpClock,setOtpClock]=useState(()=>Date.now());
  const [busy,setBusy]=useState(false);
  const [oauthBusy,setOauthBusy]=useState(false);
  const [oauthOrigin,setOauthOrigin]=useState("");
  useEffect(()=>{setOauthOrigin(window.location.origin);},[]);
  // Prevent two rapid Enter/touch events from launching overlapping OTP requests.
  const otpInFlight=useRef(false);
  // Monotonic generation: every auth change revokes outstanding profile reads.
  // An old request must never repopulate another person's workspace.
  const authGenerationRef=useRef(0);
  const authOwnerRef=useRef<string|null>(null);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [member,setMember]=useState<Member|null>(null);
  const todayResume=useTodayResume(member?.user.id??null);
  const [telegram,setTelegram]=useState<TelegramMember|null>(null);
  const [name,setName]=useState("");
  const [symbol,setSymbol]=useState("");
  const [telegramReady,setTelegramReady]=useState(false);
  const [tab,setTabState]=useState<AccountTab>(()=>{
  if(typeof window==="undefined")return "overview";
  return readAccountTab(window.location.search);
 });
 const [assetSearch,setAssetSearch]=useState(()=>typeof window==="undefined"?"":window.location.search);
 useEffect(()=>setAssetSearch(window.location.search),[]);
 const assetSymbol=readRequestedChartMarket(assetSearch);
 const assetInterval=readRequestedChartInterval(assetSearch);
 const [botMode,setBotMode]=useState<ChartsBotMode>(()=>typeof window==="undefined"?"paper":readBotMode(window.location.search));
 const [selectedBotRunId,setSelectedBotRunId]=useState<string|null>(()=>{
  if(typeof window==="undefined")return null;
  // URL selects only; server-side owner checks remain mandatory.
  return readAccountRun(window.location.search);
 });
 const [paperStrategy,setPaperStrategy]=useState(()=>typeof window==="undefined"?null:readAccountPaperStrategy(window.location.search));
 // Account sections keep stable deep links. Back/Forward restores the section.
 const setTab=(next:AccountTab)=>{
  if(typeof window!=="undefined"&&isChartsAccountPath(window.location.pathname)){
   const href=localizedPublicHref(accountHref(next,null,next==="bots"?botMode:"paper"),locale);
   if(href!==window.location.pathname+window.location.search)
    window.history.pushState(window.history.state,"",href);
  }
  if(next!=="bots"){setSelectedBotRunId(null);setPaperStrategy(null);}
  setTabState(next);
 };
 useEffect(()=>{
  const onPop=()=>{
   setTabState(readAccountTab(window.location.search));
   setAssetSearch(window.location.search);
   setBotMode(readBotMode(window.location.search));
   setSelectedBotRunId(readAccountRun(window.location.search));
   setPaperStrategy(readAccountPaperStrategy(window.location.search));
  };
  window.addEventListener("popstate",onPop);
  return()=>window.removeEventListener("popstate",onPop);
 },[]);
  const selectBotMode=(next:ChartsBotMode)=>{
    if(next===botMode)return;
    setBotMode(next);setSelectedBotRunId(null);setPaperStrategy(null);
    if(typeof window!=="undefined"&&isChartsAccountPath(window.location.pathname))
      window.history.pushState(window.history.state,"",localizedPublicHref(accountHref("bots",null,next),locale));
  };
  const [legacyExchangeOpen,setLegacyExchangeOpen]=useState(false);
  const otpSeconds=otpRetrySeconds(otpRetryAt,otpClock);

  useEffect(()=>{
    if(otpSeconds===0)return;
    const timer=window.setTimeout(()=>setOtpClock(Date.now()),1_000);
    return()=>window.clearTimeout(timer);
  },[otpSeconds]);

  const loadMember=useCallback(async(user:User)=>{
    if(!client)return;
    const generation=authGenerationRef.current;
    try {
    const initial=await client.auth.getUser();
    if(!isCurrentChartsMember(generation,authGenerationRef.current,user.id,
       initial.error?null:initial.data.user?.id??null))return;
    // No trusted tier or telegram id is taken from editable user_metadata.
    const {error:upsertError}=await client.from("vc_profiles")
      .upsert({user_id:user.id},{onConflict:"user_id",ignoreDuplicates:true});
    if(upsertError)throw upsertError;
    const serverMembership=(async()=>{
      try {
        const session=(await client.auth.getSession()).data.session;
        if(session?.user.id!==user.id)return null;
        const result=await fetch("/api/vc-billing/membership",{cache:"no-store",signal:AbortSignal.timeout(5000),
          headers:{Authorization:"Bearer "+session.access_token}});
        return result.ok?readVerifiedChartsBillingSnapshot(await result.json()):null;
      } catch {return null;}
    })();
    const [profile,watchlist,entitlement,billing,server]=await Promise.all([
      client.from("vc_profiles").select("display_name,locale").eq("user_id",user.id).single(),
      client.from("vc_watchlist").select("symbol").eq("user_id",user.id).order("created_at",{ascending:false}),
      client.from("vc_entitlements").select("user_id,tier,active_until").eq("user_id",user.id).maybeSingle(),
      // Billing schema is optional until reviewed; missing tables never break
      // the existing real Charts account. RLS still scopes to this user.
      client.from("vc_billing_memberships")
        .select("user_id,plan_code,status,active_from,active_until")
        .eq("user_id",user.id).maybeSingle(),
      serverMembership,
    ]);
    if(profile.error)throw profile.error;
    if(watchlist.error)throw watchlist.error;
    if(entitlement.error)throw entitlement.error;
    // Supabase RLS protects the database; this second identity check also
    // prevents an obsolete async result from being painted into the UI.
    const verified=await client.auth.getUser();
    if(!isCurrentChartsMember(generation,authGenerationRef.current,
        user.id,verified.error?null:verified.data.user?.id??null))return;
    const preferences=profile.data;
    const displayName=preferences?.display_name??"";
    const plan=billing.error?"FREE":resolveChartsOwnerTier(user.id,billing.data,entitlement.data);
    // Prefer the authoritative server readout (including Stars); owner-scoped
    // DB fallback remains informational, never a grant to a paid endpoint.
    const effectivePlan=server?.tier??plan;
    const activeMembership=plan!=="FREE"&&billing.data?.user_id===user.id?billing.data:null;
    const activeUntil=effectivePlan==="FREE"?null:server?.membership?.activeUntil??activeMembership?.active_until??entitlement.data?.active_until??null;
    setMember({
      user,displayName,locale:preferences?.locale==="en"?"en":"ru",
      favorites:(watchlist.data??[]).map(entry=>entry.symbol),
      // Informational badge, using the same policy as server feature gates.
      plan:effectivePlan,
      membershipVerified:server!==null||(!billing.error&&!entitlement.error),
      activeUntil:activeUntil&&Number.isFinite(Date.parse(activeUntil))?activeUntil:null,
      helix:server?.membership?.tier==="HELIX"||activeMembership?.plan_code==="HELIX",
    });
    setName(displayName);
    } catch {
      // A valid Supabase login MUST NOT be trapped on the OTP screen when
      // optional profile/watchlist/billing reads are missing or unavailable.
      // Verify again with the dedicated Charts Auth server; fail closed for
      // identity and for paid privileges, which remain server-authorized.
      const verified=await client.auth.getUser().catch(()=>null);
      const owner=verified?.error?null:verified?.data.user??null;
      if(!isCurrentChartsMember(generation,authGenerationRef.current,
          user.id,owner?.id??null)||!owner)return;
      setMember({user:owner,displayName:"",locale:"ru",favorites:[],
        plan:"FREE",membershipVerified:false,activeUntil:null,helix:false});
      setName("");
      setNotice(translateDocument("accountAuthFallback"));
    }
  },[]);

  useEffect(()=>{
    if(!client)return;
    let active=true;
    const generation=authGenerationRef.current;
    let pending:number|null=null;
    void client.auth.getUser().then(({data,error:authError})=>{
      if(active&&generation===authGenerationRef.current&&data.user&&!authError)
        void loadMember(data.user).catch(e=>{
          if(active&&generation===authGenerationRef.current)setError(message(e));
        });
    });
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
      if(!active)return;
      const latest=++authGenerationRef.current;
      const nextOwner=session?.user?.id??null;
      const ownerChanged=authOwnerRef.current!==nextOwner;
      authOwnerRef.current=nextOwner;
      if(pending!==null){window.clearTimeout(pending);pending=null;}
      // Reset all owner-specific form state on logout or A/B switch.
      setMember(previous=>previous?.user.id===nextOwner?previous:null);
      if(ownerChanged||!nextOwner){
        setName("");setSymbol("");setSelectedBotRunId(null);setPaperStrategy(null);
        setLegacyExchangeOpen(false);setNotice("");setError("");
      }
      if(!session?.user)return;
      // Never await Supabase Auth reads under the Auth callback's lock.
      pending=window.setTimeout(()=>{
        pending=null;
        if(!active||latest!==authGenerationRef.current)return;
        void loadMember(session.user).catch(e=>{
          if(active&&latest===authGenerationRef.current)setError(message(e));
        });
      },0);
    });
    return()=>{
      active=false;
      authGenerationRef.current++;
      if(pending!==null)window.clearTimeout(pending);
      subscription.unsubscribe();
    };
  },[loadMember]);

  useEffect(()=>{
    // Only a verified Charts session can request a single transactional
    // welcome. The server's owner-bound unique mail ledger prevents repeats.
    // No outbound email until sender + reply-to are independently verified.
    if(!member?.user.id||!member.user.email_confirmed_at)return;
    const joined=Date.parse(member.user.created_at);
    if(!Number.isFinite(joined)||Date.now()-joined>21*86_400_000||joined>Date.now())return;
    let active=true;
    const trigger=async()=>{
      try{
        const {data,error:sessionError}=await client?.auth.getSession()??{data:{session:null},error:null};
        if(sessionError||!active||data.session?.user.id!==member.user.id)return;
        await fetch("/api/vc-communications/welcome",{
          method:"POST",cache:"no-store",
          headers:{Authorization:"Bearer "+data.session.access_token},
        });
      }catch{
        // Welcome is noncritical: never block access or show raw mail errors.
      }
    };
    void trigger();
    return()=>{active=false;};
  },[member?.user.id,member?.user.email_confirmed_at,member?.user.created_at]);

  useEffect(()=>{
    const initData=readTelegramInitData();
    if(!initData)return;
    setTelegramReady(true);
    const target=window as Window&{Telegram?:{WebApp?:{ready?:()=>void;expand?:()=>void}}};
    target.Telegram?.WebApp?.ready?.();
    target.Telegram?.WebApp?.expand?.();
    // Server-verification is required before any Telegram identity is accepted.
    const endpoint=vetoChartsTelegramEndpoint();
    if(!endpoint)return;
    let live=true;
    void fetch(endpoint,{
      method:"POST",headers:{"content-type":"application/json",
        apikey:vetoChartsPublishableKey()},
      body:JSON.stringify({action:"login",initData}),
      cache:"no-store",
    }).then(async r=>{
      const data=await r.json() as TelegramResult;
      if(!r.ok||!data.ok||!data.token||!data.user?.id)throw Error(telegramError(data.error??"Telegram login unavailable"));
      if(live)setTelegram({
        telegramId:data.user.id,displayName:data.user.first_name??data.user.username??"Telegram",
        favorites:data.favorites??[],token:data.token,
      });
    }).catch(e=>{if(live){setTelegramReady(false);setError(message(e));}});
    return()=>{live=false;};
  },[]);

  const oauthConfig={
    productSite:import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true",
    existingUserOnly,
    googleConfigured:import.meta.env["VITE_VETO_CHARTS_GOOGLE_OAUTH_READY"]==="true",
    appleConfigured:import.meta.env["VITE_VETO_CHARTS_APPLE_OAUTH_READY"]==="true",
    origin:oauthOrigin,
  };
  const googleOauthReady=!!client&&chartsOAuthEnabled("google",oauthConfig);
  const appleOauthReady=!!client&&chartsOAuthEnabled("apple",oauthConfig);
  const startOAuth=async(provider:ChartsOAuthProvider)=>{
    if(!client||!chartsOAuthEnabled(provider,oauthConfig)||oauthBusy||busy)return;
    const redirectTo=verifiedChartsOAuthRedirect(oauthOrigin);
    if(!redirectTo)return;
    setOauthBusy(true);setError("");setNotice("");
    try{
      const {error:oauthError}=await client.auth.signInWithOAuth({
        provider, options:{redirectTo},
      });
      if(oauthError)throw oauthError;
    }catch(e){setError(message(e));}
    finally{setOauthBusy(false);}
  };

  const sendOtp=async()=>{
    if(!client||busy||otpInFlight.current)return;
    otpInFlight.current=true;
    setBusy(true);setError("");setNotice("");
    try{
      const emailValue=normalizeVetoMemberEmail(email);
      if(!emailValue)throw Error(translateDocument("accountEmailRequired"));
      if(otpRetrySeconds(otpRetryAt,Date.now())>0)
        throw Error(translateDocument("accountOtpWait"));
      const {error:authError}=await client.auth.signInWithOtp({
        email:emailValue,options:{
          shouldCreateUser:!existingUserOnly&&mode==="register",
          // The default Supabase SITE_URL can still point at localhost.
          // Return to the exact HTTPS origin that initiated this login.
          emailRedirectTo:new URL(safeAuthReturn(window.location.pathname,window.location.search),window.location.origin).toString(),
        },
      });
      if(authError)throw authError;
      setEmail(emailValue);setCode("");setCodeSent(true);
      setOtpRetryAt(Date.now()+VETO_EMAIL_OTP_RETRY_MS);
      setOtpClock(Date.now());
      setNotice(ru ? "Запрос принят. Откройте письмо и нажмите ссылку подтверждения. Если в письме есть код, его можно ввести ниже."
        : "Request accepted. Open the email and follow its confirmation link. If it includes a code, you can enter it below.");
    }catch(e){setError(deliveryError(e));}
    finally{otpInFlight.current=false;setBusy(false);}
  };
  const verifyOtp=async()=>{
    if(!client||busy||otpInFlight.current)return;
    otpInFlight.current=true;
    setBusy(true);setError("");setNotice("");
    try{
      if(!isValidVetoEmailOtp(code.trim()))throw Error(translateDocument("accountOtpIncomplete"));
      const {data,error:authError}=await client.auth.verifyOtp({
        email,token:code.trim(),type:"email",
      });
      if(authError)throw authError;
      if(!data.user)throw Error(translateDocument("accountVerifyFailed"));
      await loadMember(data.user);
       setNotice(translateDocument("accountWelcome"));
       setCode("");
       const destination=safeAuthReturn(window.location.pathname,window.location.search);
       if(destination!==window.location.pathname+window.location.search){
        // Authentication is already verified. Only local allowlisted destinations
        // can be reloaded; the destination fetches its own server entitlements.
        window.location.assign(destination);
       }else{
        setTabState(readAccountTab(window.location.search));
        setSelectedBotRunId(readAccountRun(window.location.search));
       }
    }catch(e){setError(otpVerificationError(e));}
    finally{otpInFlight.current=false;setBusy(false);}
  };
  const checkConfirmedEmail=async()=>{
    if(!client||busy||otpInFlight.current)return;
    otpInFlight.current=true;setBusy(true);setError("");setNotice("");
    try{
      const {data,error:authError}=await client.auth.getUser();
      if(authError||!data.user){
        setNotice(ru
          ?"В этом браузере пока нет подтверждённой сессии. Откройте ссылку из письма в этом же браузере или введите код из письма."
          :"No confirmed session in this browser yet. Open the email link in this browser or enter the code from the email.");
        return;
      }
      await loadMember(data.user);
      setCodeSent(false);setCode("");
    }catch(e){setError(otpVerificationError(e));}
    finally{otpInFlight.current=false;setBusy(false);}
  };
  // Every private mutation must verify the same owner before and after I/O.
  // A session transition invalidates a stale closure even if the request succeeded.
  const verifyMutationOwner=async(generation:number,ownerId:string)=>{
    if(!client||generation!==authGenerationRef.current)return false;
    const verified=await client.auth.getUser().catch(()=>null);
    return isCurrentChartsMember(generation,authGenerationRef.current,ownerId,
      verified?.error?null:verified?.data.user?.id??null);
  };
  const saveName=async()=>{
    if(!client||!member)return;
    const generation=authGenerationRef.current;
    const ownerId=member.user.id;
    setBusy(true);setError("");setNotice("");
    try{
      if(!await verifyMutationOwner(generation,ownerId))return;
      const displayName=name.trim();
      if(displayName.length>48)throw Error(translateDocument("accountNameLimit"));
      const {error:e}=await client.from("vc_profiles").update({
        display_name:displayName,
      }).eq("user_id",member.user.id);
      if(e)throw e;
      if(!await verifyMutationOwner(generation,ownerId))return;
      setMember(current=>current?.user.id===ownerId?{...current,displayName}:current);
      setNotice(translateDocument("accountProfileSaved"));
    }catch(e){if(generation===authGenerationRef.current)setError(message(e));}
    finally{setBusy(false);}
  };
  const changeLocale=async(next:Locale)=>{
    if(busy)return;
    // The existing vc_profiles locale constraint is RU/EN; keep additional
    // locales local until a separately reviewed owner-profile migration.
    if(next!=="ru"&&next!=="en"){
      setLocale(next);
      setNotice(translate("languageSavedDevice", next));
      return;
    }
    if(!client||!member)return;
    if(member.locale===next){setLocale(next);return;}
    const generation=authGenerationRef.current;
    const ownerId=member.user.id;
    setBusy(true);setError("");setNotice("");
    try{
      if(!await verifyMutationOwner(generation,ownerId))return;
      // Only the verified Charts user can change their own profile under RLS.
      const {error:e}=await client.from("vc_profiles").update({locale:next})
        .eq("user_id",member.user.id);
      if(e)throw e;
      if(!await verifyMutationOwner(generation,ownerId))return;
      setMember(current=>current?.user.id===ownerId?{...current,locale:next}:current);
      setLocale(next);
      try{window.localStorage.setItem("veto.charts.locale",next);}catch{}
      setNotice(next==="ru"?"Язык VETO Charts сохранён.":"VETO Charts language preference saved.");
    }catch(e){if(generation===authGenerationRef.current)setError(message(e));}
    finally{setBusy(false);}
  };

  const mutateTelegramWatch=async(next:string,op:"add"|"remove")=>{
    if(!telegram)return;
    const endpoint=vetoChartsTelegramEndpoint();
    if(!endpoint)throw Error("Telegram backend не настроен.");
    const response=await fetch(endpoint,{
      method:"POST",
      headers:{"content-type":"application/json",apikey:vetoChartsPublishableKey(),
        Authorization:"Bearer "+telegram.token},
      body:JSON.stringify({action:op==="add"?"watch_add":"watch_remove",symbol:next}),
      cache:"no-store",
    });
    const result=await response.json() as TelegramResult;
    if(!response.ok||!result.ok)throw Error(telegramError(result.error??"Не удалось сохранить избранное."));
    setTelegram(previous=>previous?.token===telegram.token?{...previous,favorites:result.favorites??[]}:previous);
  };
  const modifyWatch=async(value:string,op:"add"|"remove")=>{
    const next=normalizeMarketSymbol(value);
    if(!next||(!member&&!telegram))return;
    const generation=authGenerationRef.current;
    setBusy(true);setError("");setNotice("");
    try{
      if(telegram&&!member){await mutateTelegramWatch(next,op);}
      else if(member&&client){
        const ownerId=member.user.id;
        if(!await verifyMutationOwner(generation,ownerId))return;
        if(op==="add"){
          const check=watchlistPrecheck(next,member.favorites);
          if(check==="UNSUPPORTED_SYMBOL")
            throw Error(translateDocument("accountWatchUnsupported"));
          if(check==="ALREADY_SAVED"){
            setNotice(translateDocument("accountWatchSaved"));
            return;
          }
          if(check==="LIMIT_REACHED")
            throw Error(translateDocument("accountWatchLimit"));
          // Verify the actual exchange market listing before persisting a ticker.
          // A user-provided symbol is not evidence that a market exists.
          const controller=new AbortController();
          const timeout=window.setTimeout(()=>controller.abort(),12_000);
          try{
            let catalog;
            try{catalog=await fetchChartMarkets(controller.signal);}
            catch{throw Error(translateDocument("accountWatchUnavailable"));}
            if(!isVerifiedWatchlistMarket(next,catalog.markets,catalog.perpOk,catalog.spotOk))
              throw Error(translateDocument("accountWatchNotFound"));
          }finally{window.clearTimeout(timeout);}
          // The member role intentionally has INSERT/SELECT/DELETE, not UPDATE.
          // An upsert would require UPDATE and fail on the real Supabase RLS setup.
          if(!await verifyMutationOwner(generation,ownerId))return;
          const {error:e}=await client.from("vc_watchlist").insert({
            user_id:member.user.id,symbol:next,
          });
          // Re-adding an already saved market should be an idempotent action.
          if(e&&e.code!=="23505")throw e;
          if(!await verifyMutationOwner(generation,ownerId))return;
          setMember(current=>current?.user.id===ownerId?{...current,favorites:[next,...current.favorites.filter(s=>s!==next)]}:current);
        }else{
          const {error:e}=await client.from("vc_watchlist").delete()
            .eq("user_id",member.user.id).eq("symbol",next);
          if(e)throw e;
          if(!await verifyMutationOwner(generation,ownerId))return;
          setMember(current=>current?.user.id===ownerId?{...current,favorites:current.favorites.filter(s=>s!==next)}:current);
        }
      }
      if(generation===authGenerationRef.current)setSymbol("");
    }catch(e){if(generation===authGenerationRef.current)setError(message(e));}
    finally{setBusy(false);}
  };
  const logout=async()=>{
    setBusy(true);setError("");setNotice("");
    try{
      if(telegram){
        const endpoint=vetoChartsTelegramEndpoint();
        if(!endpoint)throw Error("Telegram backend не настроен.");
        const response=await fetch(endpoint,{
          method:"POST",
          headers:{"content-type":"application/json",apikey:vetoChartsPublishableKey(),
            Authorization:"Bearer "+telegram.token},
          body:JSON.stringify({action:"logout"}),cache:"no-store",
        });
        // An already expired/revoked server session is safe to discard.
        if(response.status!==401){
          const result=await response.json() as TelegramResult;
          if(!response.ok||!result.ok)throw Error(result.error??"Не удалось завершить Telegram-сессию.");
        }
        setTelegram(null);
      }
      if(member&&client){
        // Withdraw private UI immediately, before network sign-out completes.
        authGenerationRef.current++;
        authOwnerRef.current=null;
        setMember(null);
        setName("");setSymbol("");
        setSelectedBotRunId(null);setPaperStrategy(null);setLegacyExchangeOpen(false);
        const {error:e}=await client.auth.signOut();
        if(e)throw e;
      }
      setNotice(translateDocument("accountSignedOut"));
    }catch(e){setError(message(e));}
    finally{setBusy(false);}
  };
  const authenticated=!!member||!!telegram;
  const accessTitle=authenticated?"VETO Command Center":mode==="register"
    ?shell.createAccount:shell.signInVeto;
  const favoriteItems=member?.favorites??telegram?.favorites??[];
  return <main className={"vc73-auth vc92-auth vc110-auth vc111-auth"+(authenticated?" vc110-member-mode":"")} data-v73-account data-v92-access="rebuilt">
    <div className="vc73-aura vc73-aura-a" aria-hidden="true"/>
    <div className="vc73-aura vc73-aura-b" aria-hidden="true"/>
    <header className="vc73-top">
      <Link to="/" className="vc73-back"><ArrowLeft size={16}/><span>VETO CHARTS</span></Link>
      <span className="vc73-topmark">MARGARYAN LABS <i/> CHARTS</span>
      <span className="vc92-auth-build">{authenticated?"MEMBER SPACE":"SECURE ACCESS"}</span>
    </header>
    <div className="vc73-frame">
      <div className="vc73-story vi-access-story">
        <div className="vc73-overline"><span className="vc73-signal"/> VETO / PRIVATE TERMINAL</div>
        <div className="vc73-symbol" aria-hidden="true">V<span>Λ</span></div>
        <h1>{shell.workspaceTitle}</h1>
        <p>{shell.workspaceIntro}</p>
        <div className="vc73-story-metrics">
          <span><ShieldCheck size={16}/>{shell.verifiedSources}</span>
          <span><LockKeyhole size={16}/>{shell.privateData}</span>
          <span><Star size={16}/>{shell.startFree}</span>
        </div>
        <div className="vc73-footnote">Evidence first. Execution never implied.</div>
      </div>
      <section className="vc73-card" aria-label="VETO Charts account">
        <div className="vc92-access-crest">
          <div className="vc92-access-emblem" aria-hidden="true"><img src="/veto-mark.svg" width={43} height={43} alt=""/></div>
          <div className="vc92-access-crest-copy"><strong>VETO ACCESS</strong><span>VETO INTELLIGENCE</span></div>
          <span className="vc92-access-index">{authenticated?"ACTIVE":googleOauthReady?"GOOGLE / EMAIL":"EMAIL OTP"}</span>
        </div>
        <div className="vc73-card-top"><span>MEMBER ACCESS</span>
          <span className="vc73-folio">01 / VC</span></div>
        <div className="vc73-card-title">
          <div className="vc73-avatar"><UserRound size={21}/></div>
          <div><h2>{accessTitle}</h2>
            <p>{authenticated ? auth.memberDesc : googleOauthReady ? auth.oauthDesc : auth.otpDesc}</p></div>
        </div>
        {error&&<div className="vc73-alert" role="alert">{error}</div>}
        {notice&&<div className="vc73-notice" role="status"><CheckCircle2 size={16}/>{notice}</div>}
        {import.meta.env["VITE_VETO_CHARTS_SYNTHETIC_QA"]==="true"&&
          <div className="vc125-qa-banner" role="status">
            <ShieldAlert size={17}/>
            <span><strong>RENDER QA · ISOLATED</strong> {ru?"Тестовая сборка без реального ключа регистрации. Личные аккаунты и серверные Paper-команды здесь недоступны. Это не production VETO Charts.":"Test build without a production registration key. Personal accounts and server Paper controls are unavailable here. This is not VETO Charts production."}</span>
          </div>}
        {!authenticated&&existingUserOnly&&
          <p className="vc172-access-hint" data-v132-real-auth-qa={existingUserQa?"true":undefined}
            role="status">{auth.existingOnly}</p>}
        {!client&&<div className="vc73-alert" role="alert">
          {auth.unavailable}
        </div>}
        {!authenticated?<div className="vc73-authflow">
          {(googleOauthReady||appleOauthReady)&&<div className="vc-oauth-options" role="group" aria-label={auth.social}>
            {googleOauthReady&&<button type="button" disabled={oauthBusy||busy} aria-busy={oauthBusy}
              onClick={()=>void startOAuth("google")} className="vc-oauth-google" data-charts-oauth="google">
              <span className="vc-oauth-google-mark" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" focusable="false">
                  <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.87h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.89-1.74 2.98-4.3 2.98-7.34Z"/>
                  <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.24-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.81-1.76-5.6-4.12H3.06v2.58A10 10 0 0 0 12 22Z"/>
                  <path fill="#FBBC05" d="M6.4 13.91A6.01 6.01 0 0 1 6.1 12c0-.66.11-1.3.3-1.91V7.51H3.06a10 10 0 0 0 0 8.98l3.34-2.58Z"/>
                  <path fill="#EA4335" d="M12 5.97c1.47 0 2.79.51 3.82 1.5l2.86-2.85A9.57 9.57 0 0 0 12 2a10 10 0 0 0-8.94 5.51l3.34 2.58C7.19 7.73 9.4 5.97 12 5.97Z"/>
                </svg>
              </span>
              <span className="vc-oauth-google-copy">
                <strong>{auth.google}</strong>
                <small>{auth.googleHint}</small>
              </span>
              {oauthBusy?<LoaderCircle size={18} className="vc73-spin vc-oauth-google-action" aria-hidden="true"/>:
                <ArrowRight size={18} className="vc-oauth-google-action" aria-hidden="true"/>}
            </button>}
            {appleOauthReady&&<button type="button" disabled={oauthBusy||busy}
              onClick={()=>void startOAuth("apple")} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#34363a] bg-[#151619] text-sm font-semibold text-[#e7e7e9] hover:bg-[#202125]">
              <LockKeyhole size={17}/>{auth.apple}
            </button>}
            <p className="vc-oauth-divider"><span>{auth.orEmail}</span></p>
          </div>}
          {telegramReady&&<div className="vc73-telegram-note"><Send size={16}/>{auth.telegramChecking}</div>}
          <div className="vc73-modes" role="group" aria-label={ru?"Способ доступа":"Access method"}>
            {!existingUserOnly&&<button type="button" aria-pressed={mode==="register"}
              onClick={()=>{setMode("register");setCodeSent(false);setError("");setNotice("");}}>
              {shell.register}</button>}
            <button type="button" aria-pressed={mode==="login"}
              onClick={()=>{setMode("login");setCodeSent(false);setError("");setNotice("");}}>
              {shell.signIn}</button>
          </div>
          <div className="vc73-auth-hint">
            {codeSent ? auth.checkInbox : mode==="register" ? auth.createFree : auth.signInExisting}
          </div>
          {!codeSent?<>
            <label htmlFor="vc73-email">EMAIL</label>
            <div className="vc73-input-wrap"><Mail size={17}/>
              <input id="vc73-email" type="email" autoComplete="email"
                placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)}
                onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(!busy&&otpSeconds===0&&normalizeVetoMemberEmail(email))void sendOtp();}}}/></div>
            <button type="button" className="vc73-primary" disabled={busy||!client||otpSeconds>0||!normalizeVetoMemberEmail(email)}
              onClick={()=>void sendOtp()}>
              {busy?<LoaderCircle className="vc73-spin" size={18}/>:<span>{auth.continueEmail}</span>}
              <ArrowRight size={17}/>
            </button>
          </>:<>
            <label htmlFor="vc73-code">{auth.codeFromEmail}</label>
            <div className="vc73-input-wrap"><KeyRound size={17}/>
              <input id="vc73-code" type="text" inputMode="numeric"
                pattern="[0-9]*" maxLength={VETO_EMAIL_OTP_LENGTH} autoComplete="one-time-code"
                value={code} placeholder={auth.digits} aria-describedby="vc110-code-help"
                onChange={e=>setCode(normalizeVetoEmailOtp(e.target.value))}
                onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(!busy&&isValidVetoEmailOtp(code.trim()))void verifyOtp();}}}/></div>
            <p className="vc110-code-help" id="vc110-code-help" role="status">{auth.codeGuide}</p>
            <button type="button" className="vc73-primary" disabled={busy||!client||!isValidVetoEmailOtp(code)}
              onClick={()=>void verifyOtp()}><span>{auth.verifyCode}</span><ArrowRight size={17}/></button>
            <button type="button" className="vc73-link" disabled={busy||!client}
              onClick={()=>void checkConfirmedEmail()}>{auth.checkSignIn}</button>
            <div className="vc75-otp-actions">
              <button type="button" className="vc73-link" disabled={busy||otpSeconds>0}
                onClick={()=>void sendOtp()}>
                {otpSeconds>0 ? (ru ? "Повтор через "+otpSeconds+" сек." : "Resend in "+otpSeconds+" sec.")
                  : auth.resendEmail}
              </button>
              <button type="button" className="vc73-link" disabled={busy}
                onClick={()=>{setCodeSent(false);setCode("");setError("");setNotice("");}}>
                {auth.changeEmail}
              </button>
            </div>
          </>}
          <p className="vc73-auth-trust"><LockKeyhole size={13}/>
            {emailPublicReady ? auth.emailTrust : auth.spamHint}</p>
          <p className="vc73-policy">{ru?"Продолжая, вы принимаете":"By continuing, you accept the"} <Link to="/terms">{ru?"условия":"terms"}</Link> {ru?"и":"and"} <Link to="/privacy">{ru?"политику конфиденциальности":"privacy policy"}</Link>.</p>
        </div>:<>
          <div className="vc73-member vc111-shell" data-v111-member-shell data-pcc-premium>
            <aside className="vc111-sidebar" aria-label="VETO Command Center">
              <div className="vc111-side-caption"><img src="/veto-mark.svg" alt="" width={24} height={24}/><span>VETO COMMAND CENTER</span></div>
              <nav className="vc111-side-nav" aria-label={shell.sectionsLabel}>
                {pccNavigationGroups.map(group=><div className="pcc-nav-group" key={group.key} role="group" aria-label={ru?group.ru:group.en}>
                  <span className="pcc-nav-group-label" aria-hidden="true">{ru?group.ru:group.en}</span>
                  {group.ids.map(sectionId=>{
                    const section=workspaceSections.find(item=>item.id===sectionId);
                    if(!section)return null;
                    const {id,Icon}=section;
                    return <button type="button" key={id}
                      data-pcc-nav={id} data-active={tab===id} aria-current={tab===id?"page":undefined}
                      onClick={()=>setTab(id)}><Icon size={17} aria-hidden="true"/><span>{shell.sections[id]}</span></button>;
                  })}
                </div>)}
                <a className="vc-help-account-link" href={localizedPublicHref("/support?view=requests", locale)}><LifeBuoy size={17}/>{shell.myRequests}</a>
              </nav>
            </aside>
            <div className="vc111-content" data-pcc-section={tab}>
              <details className="vi-member-select" onKeyDown={event=>{
                if(event.key==="Escape"&&event.currentTarget.open){
                  event.stopPropagation();
                  event.currentTarget.open=false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}>
                <summary>
                  <span className="pcc-section-label"><small>{shell.sectionsLabel}</small><strong>{shell.sections[tab]}</strong></span>
                  <ChevronDown size={17} aria-hidden="true"/>
                </summary>
                <nav aria-label={shell.sectionsLabel}>
                  {workspaceSections.map(({id,Icon})=><button type="button" key={id}
                    data-pcc-mobile-nav={id} aria-current={id===tab?"page":undefined} onClick={event=>{
                      const picker=event.currentTarget.closest("details");
                      if(picker){picker.open=false;picker.querySelector("summary")?.focus();}
                      setTab(id);
                    }}><Icon size={16} aria-hidden="true"/><span>{shell.sections[id]}</span></button>)}
                  <a href={localizedPublicHref("/support?view=requests", locale)}><LifeBuoy size={16} aria-hidden="true"/>{shell.myRequests}</a>
                </nav>
              </details>
            {tab==="overview"?<div className="vc110-overview" data-v110-member-dashboard>
              <VetoChartsMemberCommand
                ru={ru}
                displayName={member?.displayName??telegram?.displayName??""}
                plan={member?.membershipVerified?member.plan:null}
                activeUntil={member?.activeUntil??null}
                helix={member?.helix??false}
                lastSymbol={todayResume.value?.symbol??null}
                lastInterval={todayResume.value?.interval??null}
                onClearResume={todayResume.clear}
                observationOwner={member?.user.id??null}
                notificationInbox={chartsWorkstationCloudReady&&member?<VetoAccountNotificationInbox key={member.user.id} ownerId={member.user.id} ru={ru}/>:null}
                favoriteSymbols={favoriteItems}
                decisionBrief={member?<Suspense fallback={<p role="status">{ru?"Загрузка памяти решений…":"Loading decision memory…"}</p>}><VetoChartsProspectiveMemory key={member.user.id} ownerId={member.user.id} ru={ru} onOpenJournal={()=>setTab("journal")}/></Suspense>:<p className="vc111-empty-hint">{ru?"Личная память решений доступна после входа по email.":"Sign in by email to access private decision memory."}</p>}
                onSection={setTab}
              >
                {member?<Suspense fallback={<section className="vc125-pulse ve-paper" role="status">
                  {ru?"Загрузка журнала Paper…":"Loading Paper ledger…"}
                </section>}>
                  <VetoChartsPaperPulse key={member.user.id} userId={member.user.id} ru={ru}
                    onOpenBots={()=>setTab("bots")}
                    onOpenBot={runId=>{setSelectedBotRunId(runId);setTab("bots");
                      if(/^[A-Za-z0-9_-]{1,128}$/.test(runId))
                       window.history.replaceState(window.history.state,"",accountHref("bots",runId));}}/>
                </Suspense>:<p className="vc111-empty-hint">{ru?"Личный журнал Paper доступен после входа по email.":"Sign in by email to see your personal Paper ledger."}</p>}
              </VetoChartsMemberCommand>
            </div>:tab==="workspaces"?<VetoPersonalWorkspaces key={member?.user.id??"telegram"}
              ru={ru} title={shell.sections.workspaces} emailMember={Boolean(member)} helix={member?.helix===true}
              onSection={setTab}/>:tab==="asset"?<div className="vi-workspace">
              <header className="vi-heading"><h2>{ru?"Анализ рынка":"Asset intelligence"}</h2></header>
              {assetSymbol && assetInterval ? <Suspense fallback={<p role="status">{ru?"Загрузка…":"Loading…"}</p>}>
                <VetoAccountAssetContext key={assetSymbol + ":" + assetInterval} symbol={assetSymbol} interval={assetInterval} ru={ru}/>
              </Suspense> : <div className="vi-panel">
                <p>{ru?"Выберите рынок в терминале и откройте анализ из меню «Ещё» или меню исследования.":"Choose a market in the terminal and open Asset intelligence from More or Research tools."}</p>
                <a className="vi-action" href="/veto-charts">{ru?"Открыть графики":"Open Charts"}</a>
              </div>}
            </div>:tab==="portfolio"?<div className="vi-workspace">
              <header className="vi-heading"><h2>{ru?"Портфель и результаты":"Portfolio & Performance"}</h2>
                <p>{ru?"Реальный, виртуальный и ручной капитал не суммируются.":"Real, virtual and manually reported capital are not combined."}</p></header>
              {member?<Suspense fallback={<p role="status">{ru?"Загрузка портфеля…":"Loading portfolio…"}</p>}>
                <VetoChartsPaperPulse key={member.user.id} userId={member.user.id} ru={ru}
                  portfolio onOpenBots={()=>setTab("bots")}/>
              </Suspense>:<div className="vi-panel">{ru?"Нужен вход по email.":"Sign in with email to review your ledger."}</div>}
              <div className="vi-panel vi-portfolio-live" data-pcc-capital-source="live">
                <h3>{ru?"Реальный капитал":"Real capital"}</h3>
                <p>{ru?"Подтверждённый Live-портфель недоступен.":"A verified Live portfolio is unavailable."}</p>
                <p>{ru?"Реальные позиции, P&L и экспозиция не подтверждены. Live Trading закрыт.":"Real positions, P&L and exposure are unverified. Live Trading is closed."}</p>
              </div>
              <div className="vi-panel" data-pcc-capital-source="manual" data-pcc-manual-capital="not-configured"><h3>{ru?"Ручной капитал":"Manually reported capital"}</h3><p>{ru?"Хранилище ручных активов ещё не подключено. Сумма не рассчитывается.":"Manual asset storage is not connected. No balance is calculated."}</p></div>
              <button type="button" className="vi-action" onClick={()=>setTab("journal")}>{ru?"Журнал и статистика исполнений":"Journal & execution statistics"}<ArrowRight size={15}/></button>
            </div>:tab==="risk"?<section className="vi-workspace">
              <header className="vi-heading"><h2>{ru?"Контроль риска":"Risk Center"}</h2><p>{ru?"Paper, локальные расчёты и реальные лимиты имеют разные полномочия.":"Paper, local calculations and real limits have separate authority."}</p></header>
              <div className="vi-panel" data-pcc-risk-authority><h3>{ru?"Личный бюджет риска":"Personal Risk Budget"}</h3><p>{ru?"Единый серверный лимит реального капитала не настроен. Risk Check — расчёт сценария, не установленный лимит исполнения.":"No verified server-wide real-capital limit is configured. Risk Check is a scenario calculation, not an enforced execution limit."}</p><button type="button" className="vi-action" onClick={()=>setTab("watch")}>{ru?"Наблюдения и уведомления":"Watch & notifications"}<ArrowRight size={15}/></button></div>
              {member && <Suspense fallback={<p role="status">{ru?"Загрузка журнала Paper…":"Loading Paper ledger…"}</p>}>
                <VetoChartsPaperPulse key={"risk:"+member.user.id} userId={member.user.id} ru={ru}
                  risk onOpenBots={()=>setTab("bots")}/>
              </Suspense>}
              <div className="vi-panel" data-pcc-risk-tool="position"><h3>{ru?"Проверка риска позиции":"Position risk check"}</h3>
                <p>{ru?"Рассчитайте риск позиции, параметры стопа и размер капитала, который вы готовы поставить под риск.":
                  "Evaluate position risk, stop parameters and the capital you are prepared to put at risk."}</p>
                <div className="vi-actions"><Link className="vi-action vi-action--primary" to="/risk-check">Risk Check <ArrowRight size={15}/></Link>
                  {member?.helix&&<a className="vi-action" href="/helix-private?view=risk&mode=paper">HELIX Paper Risk <ArrowRight size={15}/></a>}</div>
              </div>
              <div className="vi-panel" data-pcc-risk-tool="live"><h3>{ru?"Лимиты Live и аварийная остановка":"Live limits and emergency stop"}</h3>
                <p>{ru?"Профиль Live, дневной лимит, просадка, плечо и экспозиция ожидают подключения контроля исполнения.":
                  "Live profile, daily loss limit, drawdown, leverage and exposure await execution controls."}</p>
              </div>
            </section>:tab==="bots"?<section className="vc125-bots vc210-bots" aria-label="VETO Bots" data-vc210-bot-mode={botMode}>
  <header className="vc125-bots-head">
    <div><small>VETO / BOT COMMAND</small><h3>VETO Bots</h3>
    <p>{!ru?"Choose a mode. Each has a separate execution authority.":"Выбери режим. Каждый режим имеет отдельные права исполнения."}</p></div>
    <span><ShieldCheck size={15}/>{botMode==="paper"?"PAPER":"LIVE · DISABLED"}</span>
  </header>
  <div className="vc210-bot-modes" role="group" aria-label="Bot execution mode">
    <button type="button" aria-pressed={botMode==="paper"} data-selected={botMode==="paper"} onClick={()=>selectBotMode("paper")}>
      <FlaskConical size={22}/><span><strong>Paper Trading</strong><small>{!ru?"Virtual capital · available":"Виртуальный капитал · доступно"}</small></span>
    </button>
    <button type="button" aria-pressed={botMode==="live"} data-selected={botMode==="live"} onClick={()=>selectBotMode("live")}>
      <Wallet size={22}/><span><strong>Live Trading</strong><small>{!ru?"Real exchanges · gated":"Реальные биржи · требуется допуск"}</small></span>
    </button>
  </div>
  <a className="vi-action" href={botMode==="live"?"/charts-bots?engine=helix&mode=live":"/charts-bots?engine=helix"}>HELIX Private · {ru?"Адаптивная торговая аналитика":"Adaptive Trading Intelligence"}</a>
  {botMode==="paper"?<div className="vc210-paper-mode" data-vc210-paper>
    <p className="vc210-bot-note">{!ru?"Paper executions are virtual only.":"Paper Trading использует виртуальный капитал и отдельный журнал."}</p>
    <div id="vc-helix-existing-paper">
      {member?<Suspense fallback={<p className="vc111-empty-hint">{ru?"Загрузка Paper Trading…":"Loading Paper Trading…"}</p>}>
        <VetoAutoPaperLive key={member.user.id+":"+paperStrategy} ru={ru} initialStrategy={paperStrategy} embedded
          initialRunId={selectedBotRunId} onClose={()=>setTab("overview")} membershipPlan={member.plan}/>
      </Suspense>:<p className="vc111-empty-hint">{ru?"Для Paper Trading войдите по email.":"Sign in by email to use Paper Trading."}</p>}
    </div>
  </div>:<div className="vc210-live-mode" data-vc210-live>
    <VetoLiveWorkspace ru={ru}/>
  </div>}
  </section>:tab==="membership"?<section className="vc172-membership" aria-label={ru?"Подписка":"Membership"}>
              <div className="vc111-panel-heading"><span><CreditCard size={21}/></span>
                <div><small>VETO / MEMBERSHIP</small><h3>{ru?"Подписка":"Membership"}</h3>
                  <p>{ru?"Текущий доступ, история оплат и управление продлением.":"Current access period, payment history and renewal."}</p></div></div>
              {member?<VetoChartsBillingDashboard key={member.user.id} userId={member.user.id} locale={ru?"ru":"en"}/>:
                <p className="vc111-empty-hint">{ru?"Подписка доступна после входа по email.":"Sign in with email to view your membership."}</p>}
              <Link className="vc172-pricing-link" to="/pricing">{ru?"Сравнить тарифы":"Compare plans"} <ArrowRight size={16}/></Link>
            </section>:tab==="watch"?<Suspense fallback={<p className="vc111-empty-hint">{ru?"Читаем локальные наблюдения…":"Loading saved market observations…"}</p>}>
              <section className="vi-panel" data-pcc-watch-authority><h3>{ru?"Источники наблюдений":"Watch sources"}</h3><p>{ru?"Серверные уведомления привязаны к аккаунту. Сценарии Charts ниже разделены по аккаунтам в этом браузере, но не синхронизируются с сервером.":"Server notifications belong to your account. Chart scenarios below are account-scoped in this browser, not synchronized to the server."}</p>{(!chartsWorkstationCloudReady||!member)&&<p role="status">{ru?"Серверные уведомления недоступны в текущей сессии или сборке.":"Server notifications unavailable in this session or build."}</p>}<button type="button" className="vi-action" onClick={()=>setTab("risk")}>{ru?"Контроль риска":"Risk Center"}<ArrowRight size={15}/></button></section>
              {chartsWorkstationCloudReady && member && <VetoAccountNotificationInbox key={member.user.id} ownerId={member.user.id} ru={ru}/>}
              {chartsWorkstationCloudReady && <VetoChartPriceAlerts key={member?.user.id ?? "guest"} signedIn={Boolean(member)} ru={ru}/>}
              {member?<VetoChartsWatchCenter owner={member.user.id}/>:<p role="status">{ru?"Для просмотра наблюдений аккаунта войдите по email.":"Sign in by email to view account-scoped watches."}</p>}
            </Suspense>:tab==="journal"?<Suspense fallback={<p className="vc111-empty-hint">{ru?"Загружаем торговый дневник…":"Loading trading journal…"}</p>}>
              {member?<div className="vi-workspace" key={member.user.id} data-pcc-private-memory>
                <section className="vi-panel" data-intelligence-library>
                  <small>VETO / INTELLIGENCE LIBRARY</small><h3>{ru?"Ваши исследования и решения":"Your research & decisions"}</h3>
                  <p>{ru?"Серверная память Charts и журнал Paper остаются разными источниками. Диалоги и исследовательские отчёты AI хранятся в отдельном контуре VETO AI; открытие требует собственной проверки доступа.":"Charts server memory and Paper journal remain separate sources. AI conversations and research reports stay in VETO AI under its independent access check."}</p>
                  <div className="vi-actions"><button type="button" className="vi-action" onClick={()=>setTab("watch")}>{ru?"Наблюдения":"Observations"}</button>{decisionAiNavigationAvailable(chartsProductSite,import.meta.env["VITE_CHARTS_REVIEW"])&&<a className="vi-action" href={localizedPublicHref("/veto-ai",member.locale)} referrerPolicy="no-referrer">{ru?"VETO AI · архив диалогов":"VETO AI · saved chats"}</a>}</div>
                </section>
                <VetoChartsProspectiveMemory ownerId={member.user.id} ru={ru}/>
                <VetoChartsPaperJournal key={member.user.id} userId={member.user.id}/>
              </div>:
                <div className="vc111-empty-hint">{ru?"Для личного журнала Paper Bot войдите по email. Сессия Telegram в этом разделе пока не поддерживается.":"Sign in with email to access your private Paper Bot journal. Telegram sessions are not supported here yet."}</div>}
            </Suspense>:tab==="quant"?<Suspense fallback={<p className="vc111-empty-hint">{ru?"Загружаем Quant Lab…":"Loading Quant Lab…"}</p>}>
              <VetoChartsQuantLab/>
            </Suspense>:tab==="exchange"?<Suspense fallback={<p className="vc111-empty-hint">{ru?"Загружаем Exchange Command…":"Loading Exchange Command…"}</p>}>
              {member?<VetoChartsLiveTradingLab key={member.user.id} ru={ru}
                 onOpenPaper={()=>setTab("bots")} onOpenHyperliquid={()=>setLegacyExchangeOpen(true)}/>:
                <div className="vc111-empty-hint">{ru?"Для защищённого подключения API войдите через подтверждённый email в VETO Charts.":"Sign in with a verified email to connect exchange APIs securely."}</div>}
              <details className="vc-ex-legacy-readonly" open={legacyExchangeOpen} onToggle={e=>setLegacyExchangeOpen(e.currentTarget.open)}>
                <summary id="charts-hyperliquid-mainnet">Hyperliquid Mainnet · {ru?"Портфель по адресу":"Address portfolio"} <ChevronRight size={14}/></summary>
                {legacyExchangeOpen&&<VetoChartsExchangeReadOnly/>}
              </details>
            </Suspense>:tab==="cloud"?<div className="vc111-cloud-page" data-v111-cloud-settings>
              <div className="vc111-panel-heading"><span><Cloud size={22}/></span>
                <div><small>{ru?"НАСТРОЙКИ / РЕЗЕРВНАЯ КОПИЯ":"SETTINGS / BACKUP"}</small><h3>{ru?"Синхронизация графика":"Chart sync"}</h3>
                  <p>{ru?"Сохраняйте раскладку графика для переноса на другое устройство. Это не синхронизация сделок, рисунков или торговых ботов.":"Save your chart layout for another device. This does not synchronize trades, drawings or trading bots."}</p></div></div>
              {member?<><VetoChartsCloudPresetPanel userId={member.user.id}/>
                {chartsWorkstationCloudReady&&<VetoChartDrawingBackup key={member.user.id} userId={member.user.id} ru={ru}/>}
              </>:<p className="vc111-empty-hint">{ru?"Для облачной копии войдите по email. Telegram-подключение здесь пока не поддерживает этот тип сохранения.":"Sign in with email to save a cloud copy. Telegram login does not support this backup yet."}</p>}
            </div>:tab==="profile"?<div className="vc73-profile">
              <div className="vc73-member-hero"><ShieldCheck size={20}/>
                <span>{member?(ru?"Подтверждённый email":"Verified email"):(ru?"Подтверждённый Telegram":"Verified Telegram")}</span>
                {member?.user.email&&<bdi className="ve-profile-email">{member.user.email}</bdi>}</div>
              {member?<><label htmlFor="vc73-name">{ru?"ОТОБРАЖАЕМОЕ ИМЯ":"DISPLAY NAME"}</label>
                <div className="vc73-input-wrap"><UserRound size={16}/>
                  <input id="vc73-name" value={name} maxLength={48}
                    onChange={e=>setName(e.target.value)} placeholder={ru?"Ваше имя":"Your name"}/></div>
                <button type="button" className="vc73-secondary" disabled={busy}
                  onClick={()=>void saveName()}>{ru?"Сохранить профиль":"Save profile"}</button>
                <div className="vc73-profile-language">
                  <span>{translate("languagePreference", locale)}</span>
                  <VetoLanguageSwitcher mode="full" disabled={busy} onLocaleChange={next=>void changeLocale(next)} />
                  <p>{translate("languageScopeHelp", locale)}</p>
                </div>
                <p className="vc111-profile-note"><Cloud size={16}/>{ru?"Перенос настроек графика доступен в отдельном разделе «Синхронизация».":"Chart layout transfer is available under Sync."}</p></>:<p>
                  {telegram?.displayName} · Telegram Mini App.
                  {ru?"Платёжные права пока не активированы.":"Payment entitlements are not active yet."}</p>}
            </div>:<div className="vc73-profile">
              <label htmlFor="vc73-symbol">{ru?"ДОБАВИТЬ РЫНОК":"ADD MARKET"}</label>
              <p className="vc75-market-note">{ru?"Проверяем инструмент по актуальному каталогу Hyperliquid перед сохранением. Поддерживаемые форматы — буквы, цифры, точка, дефис и подчёркивание.":"Instruments are verified against the current Hyperliquid catalog before saving. Use letters, numbers, dots, hyphens or underscores."}</p>
              <div className="vc73-market-add">
                <div className="vc73-input-wrap"><Bookmark size={16}/>
                  <input id="vc73-symbol" value={symbol} maxLength={24}
                    onChange={e=>setSymbol(e.target.value.toUpperCase())} placeholder="BTC"/></div>
                <button type="button" aria-label={ru?"Добавить рынок":"Add market"} disabled={busy||!normalizeMarketSymbol(symbol)}
                  onClick={()=>void modifyWatch(symbol,"add")}><Plus size={20}/></button>
              </div>
              <div className="vc73-quick-markets">{SYMBOLS.map(x=><button type="button"
                key={x} disabled={busy||favoriteItems.includes(x)}
                onClick={()=>void modifyWatch(x,"add")}>+ {x}</button>)}</div>
              <div className="vc73-market-list">{favoriteItems.map(x=><div key={x}>
                {chartLinkForSavedMarket(x)
                  ? <a className="vc74-saved-market-link" href={chartLinkForSavedMarket(x)!}
                      aria-label={(ru?"Открыть проверенный график ":"Open verified chart ")+x}>
                      <strong>{x}</strong><ArrowRight size={14}/>
                    </a>
                  : <strong>{x}</strong>}
                <button type="button" aria-label={(ru?"Удалить ":"Remove ")+x}
                  disabled={busy} onClick={()=>void modifyWatch(x,"remove")}>
                  <Trash2 size={15}/></button></div>)}</div>
              {!favoriteItems.length&&<p>{ru?"Добавьте первые рынки для персонального терминала.":"Add your first markets to personalize the terminal."}</p>}
            </div>}
            {tab==="profile"&&<div className="vc73-account-actions">
              <Link to="/veto-charts" className="vc73-primary">{ru?"Открыть VETO Charts":"Open VETO Charts"} <ArrowRight size={17}/></Link>
              <button type="button" className="vc73-link" disabled={busy} onClick={()=>void logout()}>{busy?(ru?"Завершаем сеанс…":"Signing out…"):(ru?"Выйти":"Sign out")}</button>
            </div>}
            </div>
          </div>
        </>}
      </section>
    </div>
    <footer className="vc73-bottom"><span>© VETO CHARTS · MARGARYAN LABS</span>
      <span>{import.meta.env["VITE_VETO_CHARTS_LIVE_TESTNET_UI"]==="true"
        ?"REAL-MONEY TRADING DISABLED · TESTNET LAB":"READ-ONLY RESEARCH · NO TRADE EXECUTION"}</span></footer>
  </main>;
}
