import {lazy,Suspense,useCallback,useEffect,useRef,useState} from "react";
import {Link,useNavigate} from "@tanstack/react-router";
import {ArrowLeft,ArrowRight,Bookmark,CheckCircle2,KeyRound,LoaderCircle,LockKeyhole,
  Mail,Plus,ShieldAlert,ShieldCheck,Star,Trash2,BellRing,UserRound,Send,ChartCandlestick,Globe2,Settings2,ChevronRight,LayoutDashboard,Cloud,ExternalLink,Bot,Layers3,BookOpen,FlaskConical,Wallet,Menu,X,Users,CreditCard} from "lucide-react";
import type {User} from "@supabase/supabase-js";
import {isCurrentChartsMember} from "@/domain/veto-charts-v133-owner-guard";
import {VetoChartsFounderWelcome} from "./veto-charts-founder-welcome";
import {VetoChartsAccessJourney} from "./veto-charts-access-journey";
import {VetoChartsBillingDashboard} from "./veto-charts-billing-dashboard";
import {chartsOAuthEnabled,verifiedChartsOAuthRedirect,type ChartsOAuthProvider} from "@/domain/veto-charts-oauth-guard";
import {
  normalizeMarketSymbol,readTelegramInitData,vetoChartsPublishableKey,
  vetoChartsSupabase,vetoChartsTelegramEndpoint,
} from "@/lib/veto-charts-identity";
import "./veto-charts-account.css";
import "./veto-charts-v86-entry.css";
import "./veto-charts-v91-intelligence-brand.css";
import "./veto-charts-v92-access.css";
import "./veto-charts-v110-account.css";
import "./veto-charts-command-center.css";
import "./veto-charts-profile-locale.css";
import {VetoChartsCloudPresetPanel} from "./veto-charts-v76-cloud-preset";
import {captureLocalChartPreset,VETO_CLOUD_WORKSPACE_KEY,VETO_CLOUD_THEME_KEY,
  type VetoCloudChartPreset} from "@/domain/veto-charts-v76-cloud-preset";
import {v86PublicEmailReadiness} from "@/domain/veto-charts-v86-entry";
import {chartLinkForSavedMarket} from "@/domain/veto-charts-v74-market-links";
import {fetchChartMarkets} from "@/data/market/market-intelligence";
import {isVerifiedWatchlistMarket,normalizeVetoMemberEmail,otpRetrySeconds,
  VETO_EMAIL_OTP_RETRY_MS,VETO_EMAIL_OTP_LENGTH,normalizeVetoEmailOtp,isValidVetoEmailOtp,watchlistPrecheck} from "@/domain/veto-charts-v75-account-guard";

const VetoChartsExchangeReadOnly=lazy(()=>import("./veto-charts-v112-trading-lab")
  .then(x=>({default:x.VetoChartsExchangeReadOnly})));
const VetoChartsWatchCenter=lazy(()=>import("./veto-charts-v127-watch-center")
  .then(m=>({default:m.VetoChartsWatchCenter})));
const VetoChartsPaperPulse=lazy(()=>import("./veto-charts-paper-pulse").then(m=>({default:m.VetoChartsPaperPulse})));
const VetoAutoPaperLive=lazy(()=>import("./veto-auto-paper-live").then(m=>({default:m.VetoAutoPaperLive})));
const VetoChartsPaperJournal=lazy(()=>import("./veto-charts-v112-trading-lab")
  .then(x=>({default:x.VetoChartsPaperJournal})));
const VetoChartsQuantLab=lazy(()=>import("./veto-charts-v112-trading-lab")
  .then(x=>({default:x.VetoChartsQuantLab})));
type Mode="register"|"login";
type AccountTab="overview"|"bots"|"watch"|"profile"|"watchlist"|"cloud"|"journal"|"exchange"|"quant";
type Member={user:User;displayName:string;locale:"ru"|"en";favorites:string[];plan:string};
type TelegramMember={telegramId:number;displayName:string;favorites:string[];token:string};
type TelegramResult={ok?:boolean;error?:string;token?:string;
  user?:{id?:number;first_name?:string;username?:string};
  favorites?:string[]};

const client=vetoChartsSupabase();
const SYMBOLS=["BTC","ETH","SOL","XRP","DOGE","BNB"];
const message=(error:unknown):string=>error instanceof Error?error.message:
  (typeof error==="object"&&error!==null&&"message" in error
    ?String(error.message):"Не удалось выполнить запрос.");
function deliveryError(error:unknown):string{
  const original=message(error);
  if(/email address not authorized|not authorized to send|recipient not authorized/i.test(original))
    return "Адрес не разрешён тестовой почтой Supabase. Для регистрации всех пользователей необходимо подключить собственный SMTP.";
  if(/rate.limit|too many requests|429/i.test(original))
    return "Лимит отправки email-кодов достигнут. Повторите попытку позднее.";
  return original;
}
function otpVerificationError(error:unknown):string {
  const raw=message(error);
  if(/token has expired|token.*invalid|expired.*token|otp expired|invalid.*otp|invalid.*token/i.test(raw))
    return "Этот код недействителен, истёк или уже использован. Если вы нажали кнопку в письме, аккаунт мог открыться в другом окне. Иначе запросите новый код.";
  return raw;
}
function telegramError(code:string):string{
  if(code==="TELEGRAM_LOGIN_NOT_CONFIGURED")
    return "Telegram-бот ещё не привязан к VETO Charts. Пока используйте вход по email.";
  if(code==="ORIGIN_NOT_AUTHORIZED")
    return "Авторизация разрешена только на официальном сайте VETO Charts.";
  if(code==="INVALID_TELEGRAM_INIT_DATA")
    return "Не удалось подтвердить Telegram. Откройте приложение заново через бота.";
  if(code==="RETRY_AFTER_10_SECONDS")
    return "Повторите вход через 10 секунд.";
  if(code==="SESSION_EXPIRED")
    return "Telegram-сессия завершилась. Откройте Mini App заново.";
  return code;
}

export function VetoChartsAccountPage({initialMode="register"}:{initialMode?:Mode}={}){
  const navigate=useNavigate();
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
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [member,setMember]=useState<Member|null>(null);
  const [telegram,setTelegram]=useState<TelegramMember|null>(null);
  const [name,setName]=useState("");
  const [symbol,setSymbol]=useState("");
  const [telegramReady,setTelegramReady]=useState(false);
  const [tab,setTab]=useState<AccountTab>(()=>{
    // Direct navigation from a Paper bot opens the exact section, not a second app.
    if(typeof window==="undefined")return "overview";
    const params=new URLSearchParams(window.location.search);
    if(params.getAll("view").length!==1)return "overview";
    const tab=params.get("view");
    return tab==="bots"||tab==="watch"?tab:"overview";
  });
  const [selectedBotRunId,setSelectedBotRunId]=useState<string|null>(()=>{
    // Untrusted run query is merely a selection request: the existing
    // Paper dashboard can only select runs it returns for this owner.
    if(typeof window==="undefined")return null;
    const params=new URLSearchParams(window.location.search);
    const ids=params.getAll("run"),id=ids[0]??"";
    return params.getAll("view").length===1&&params.get("view")==="bots"&&
      ids.length===1&&/^[A-Za-z0-9_-]{1,128}$/.test(id)?id:null;
  });
  const [mobileMore,setMobileMore]=useState(false);
  const [recentChart,setRecentChart]=useState<VetoCloudChartPreset|null>(null);
  const otpSeconds=otpRetrySeconds(otpRetryAt,otpClock);

  useEffect(()=>{
    const load=()=>{
      try{
        setRecentChart(captureLocalChartPreset(
          window.localStorage.getItem(VETO_CLOUD_WORKSPACE_KEY),
          window.localStorage.getItem(VETO_CLOUD_THEME_KEY),
        ));
      }catch{setRecentChart(null);}
    };
    load();
    window.addEventListener("focus",load);
    window.addEventListener("storage",load);
    return()=>{window.removeEventListener("focus",load);window.removeEventListener("storage",load);};
  },[member?.user.id]);
  useEffect(()=>{
    if(otpSeconds===0)return;
    const timer=window.setTimeout(()=>setOtpClock(Date.now()),1_000);
    return()=>window.clearTimeout(timer);
  },[otpSeconds]);

  const loadMember=useCallback(async(user:User)=>{
    if(!client)return;
    const generation=authGenerationRef.current;
    // No trusted tier or telegram id is taken from editable user_metadata.
    const {error:upsertError}=await client.from("vc_profiles")
      .upsert({user_id:user.id},{onConflict:"user_id",ignoreDuplicates:true});
    if(upsertError)throw upsertError;
    const [profile,watchlist,entitlement,billing]=await Promise.all([
      client.from("vc_profiles").select("display_name,locale").eq("user_id",user.id).single(),
      client.from("vc_watchlist").select("symbol").eq("user_id",user.id).order("created_at",{ascending:false}),
      client.from("vc_entitlements").select("tier,active_until").eq("user_id",user.id).maybeSingle(),
      // Billing schema is optional until reviewed; missing tables never break
      // the existing real Charts account. RLS still scopes to this user.
      client.from("vc_billing_memberships")
        .select("plan_code,status,active_until")
        .eq("user_id",user.id).maybeSingle(),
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
    setMember({
      user,displayName,locale:preferences?.locale==="en"?"en":"ru",
      favorites:(watchlist.data??[]).map(entry=>entry.symbol),
      plan:billing.data&&billing.data.status!=="revoked"&&
        Date.parse(billing.data.active_until)>Date.now()
        ?billing.data.plan_code
        :entitlement.data?.tier==="PRO"&&!!entitlement.data?.active_until&&
          Date.parse(entitlement.data.active_until)>Date.now()?"PRO":"FREE",
    });
    setName(displayName);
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
      // Reset the prior owner's details synchronously on logout or A/B switch.
      setMember(previous=>previous?.user.id===session?.user?.id?previous:null);
      if(!session?.user){
        setName("");
        setSelectedBotRunId(null);
        return;
      }
      // Never await Supabase Auth reads under the Auth callback's lock.
      if(pending!==null)window.clearTimeout(pending);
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
      if(!emailValue)throw Error("Укажите корректный email.");
      if(otpRetrySeconds(otpRetryAt,Date.now())>0)
        throw Error("Повторная отправка пока недоступна. Дождитесь окончания таймера.");
      const params=new URLSearchParams(window.location.search);
      const view=params.get("view");
      const destination=view==="idea"?"/community?compose=1&resume=1":
        view==="bots"||view==="watch"?"/account?view="+view:"/account";
      const {error:authError}=await client.auth.signInWithOtp({
        email:emailValue,options:{
          shouldCreateUser:!existingUserOnly&&mode==="register",
          emailRedirectTo:new URL(destination,window.location.origin).toString(),
        },
      });
      if(authError)throw authError;
      setEmail(emailValue);setCode("");setCodeSent(true);
      setOtpRetryAt(Date.now()+VETO_EMAIL_OTP_RETRY_MS);
      setOtpClock(Date.now());
      setNotice("Письмо отправлено. Введите все цифры кода (6 или 8) из письма. После подтверждения по ссылке код может стать недействительным.");
    }catch(e){setError(deliveryError(e));}
    finally{otpInFlight.current=false;setBusy(false);}
  };
  const verifyOtp=async()=>{
    if(!client||busy||otpInFlight.current)return;
    otpInFlight.current=true;
    setBusy(true);setError("");setNotice("");
    try{
      if(!isValidVetoEmailOtp(code.trim()))throw Error("Введите полный код из письма — 6 или 8 цифр.");
      const {data,error:authError}=await client.auth.verifyOtp({
        email,token:code.trim(),type:"email",
      });
      if(authError)throw authError;
      if(!data.user)throw Error("Не удалось подтвердить пользователя.");
      await loadMember(data.user);
      const view=new URLSearchParams(window.location.search).get("view");
      setCode("");
      setNotice("Email подтверждён. Добро пожаловать в личный кабинет VETO.");
      if(view==="idea"){
        window.location.assign("/community?compose=1&resume=1");
        return;
      }
      if(view==="bots"||view==="watch"){
        if(window.location.pathname.startsWith("/account"))setTab(view);
        else window.location.assign("/account?view="+view);
        return;
      }
      setTab("overview");
      await navigate({to:"/account"});
    }catch(e){setError(otpVerificationError(e));}
    finally{otpInFlight.current=false;setBusy(false);}
  };
  const saveName=async()=>{
    if(!client||!member)return;
    setBusy(true);setError("");setNotice("");
    try{
      const displayName=name.trim();
      if(displayName.length>48)throw Error("Максимум 48 символов.");
      const {error:e}=await client.from("vc_profiles").update({
        display_name:displayName,
      }).eq("user_id",member.user.id);
      if(e)throw e;
      setMember({...member,displayName});
      setNotice("Профиль сохранён.");
    }catch(e){setError(message(e));}
    finally{setBusy(false);}
  };
  const changeLocale=async(locale:"ru"|"en")=>{
    if(!client||!member||busy||member.locale===locale)return;
    setBusy(true);setError("");setNotice("");
    try{
      // Only the verified Charts user can change their own profile under RLS.
      const {error:e}=await client.from("vc_profiles").update({locale})
        .eq("user_id",member.user.id);
      if(e)throw e;
      setMember(current=>current?.user.id===member.user.id?{...current,locale}:current);
      try{window.localStorage.setItem("veto.charts.locale",locale);}catch{}
      setNotice(locale==="ru"?"Язык VETO Charts сохранён.":"VETO Charts language preference saved.");
    }catch(e){setError(message(e));}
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
    setTelegram(previous=>previous?{...previous,favorites:result.favorites??[]}:null);
  };
  const modifyWatch=async(value:string,op:"add"|"remove")=>{
    const next=normalizeMarketSymbol(value);
    if(!next||(!member&&!telegram))return;
    setBusy(true);setError("");setNotice("");
    try{
      if(telegram&&!member){await mutateTelegramWatch(next,op);}
      else if(member&&client){
        if(op==="add"){
          const check=watchlistPrecheck(next,member.favorites);
          if(check==="UNSUPPORTED_SYMBOL")
            throw Error("Этот формат рынка пока не поддерживается в персональном кабинете.");
          if(check==="ALREADY_SAVED"){
            setNotice("Рынок уже добавлен в избранное.");
            return;
          }
          if(check==="LIMIT_REACHED")
            throw Error("Для одного аккаунта доступно до 30 избранных рынков.");
          // Verify the actual exchange market listing before persisting a ticker.
          // A user-provided symbol is not evidence that a market exists.
          const controller=new AbortController();
          const timeout=window.setTimeout(()=>controller.abort(),12_000);
          try{
            let catalog;
            try{catalog=await fetchChartMarkets(controller.signal);}
            catch{throw Error("Не удалось проверить каталог биржи. Повторите попытку при восстановлении соединения.");}
            if(!isVerifiedWatchlistMarket(next,catalog.markets,catalog.perpOk,catalog.spotOk))
              throw Error("Инструмент не подтверждён текущим каталогом Hyperliquid. Выберите доступный рынок.");
          }finally{window.clearTimeout(timeout);}
          // The member role intentionally has INSERT/SELECT/DELETE, not UPDATE.
          // An upsert would require UPDATE and fail on the real Supabase RLS setup.
          const {error:e}=await client.from("vc_watchlist").insert({
            user_id:member.user.id,symbol:next,
          });
          // Re-adding an already saved market should be an idempotent action.
          if(e&&e.code!=="23505")throw e;
          setMember({...member,favorites:[next,...member.favorites.filter(s=>s!==next)]});
        }else{
          const {error:e}=await client.from("vc_watchlist").delete()
            .eq("user_id",member.user.id).eq("symbol",next);
          if(e)throw e;
          setMember({...member,favorites:member.favorites.filter(s=>s!==next)});
        }
      }
      setSymbol("");
    }catch(e){setError(message(e));}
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
        setMember(null);
        setName("");
        setSelectedBotRunId(null);
        const {error:e}=await client.auth.signOut();
        if(e)throw e;
      }
      setNotice("Вы вышли из аккаунта. Сессия завершена.");
    }catch(e){setError(message(e));}
    finally{setBusy(false);}
  };
  const authenticated=!!member||!!telegram;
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
      <div className="vc73-story">
        <div className="vc73-overline"><span className="vc73-signal"/> VETO / PRIVATE TERMINAL</div>
        <div className="vc73-symbol" aria-hidden="true">V<span>Λ</span></div>
        <h1>ТВОЙ РЫНОК.<br/><em>ТВОЙ АНАЛИЗ.</em></h1>
        <p>Ваш аналитический терминал: проверяемые рыночные данные, персональные рынки и история наблюдений — в одном пространстве.</p>
        <div className="vc73-story-metrics">
          <span><ShieldCheck size={16}/> Проверяемые источники</span>
          <span><LockKeyhole size={16}/> Приватные данные</span>
          <span><Star size={16}/> Бесплатный старт</span>
        </div>
        <div className="vc73-footnote">Evidence first. Execution never implied.</div>
      </div>
      <section className="vc73-card" aria-label="VETO Charts account">
        <div className="vc92-access-crest">
          <div className="vc92-access-emblem" aria-hidden="true"><img src="/veto-mark.svg" width={43} height={43} alt=""/></div>
          <div className="vc92-access-crest-copy"><strong>VETO ACCESS</strong><span>PRIVATE RESEARCH WORKSPACE</span></div>
          <span className="vc92-access-index">{authenticated?"ACTIVE":"EMAIL OTP"}</span>
        </div>
        <div className="vc73-card-top"><span>MEMBER ACCESS</span>
          <span className="vc73-folio">01 / VC</span></div>
        <div className="vc73-card-title">
          <div className="vc73-avatar"><UserRound size={21}/></div>
          <div><h2>{authenticated?"Личный кабинет":mode==="register"?"Создать пространство":"Вход в VETO"}</h2>
            <p>{authenticated?"Ваши рынки, настройки и статус доступа":"Личный исследовательский терминал · Без пароля"}</p></div>
        </div>
        {error&&<div className="vc73-alert" role="alert">{error}</div>}
        {notice&&<div className="vc73-notice" role="status"><CheckCircle2 size={16}/>{notice}</div>}
        {import.meta.env["VITE_VETO_CHARTS_SYNTHETIC_QA"]==="true"&&
          <div className="vc125-qa-banner" role="status">
            <ShieldAlert size={17}/>
            <span><strong>RENDER QA · ISOLATED</strong> Тестовая сборка без реального ключа регистрации.
              Личные аккаунты и серверные Paper-команды здесь недоступны.
              Это не production VETO Charts.</span>
          </div>}
        {existingUserQa&&<div className="vc125-qa-banner" data-v132-real-auth-qa role="status">
          <ShieldAlert size={17}/>
          <span><strong>RENDER QA / REAL CHARTS AUTH · NOT PRODUCTION</strong>
            Тестовая среда подключена к настоящей авторизации Charts Supabase.
            Здесь разрешён вход только в уже существующий аккаунт; создание
            нового аккаунта через этот интерфейс отключено.
            Для проверки используйте код из письма. Перенаправление по ссылке
            пока не сертифицировано для данного Render-адреса.
            Никогда не вводите одноразовый код или токены в чат.
          </span>
        </div>}
        {existingUserOnly&&!existingUserQa&&
          <div className="vc125-qa-banner" data-v134-controlled-access role="status">
            <ShieldAlert size={17}/>
            <span><strong>VETO CHARTS · РАННИЙ ДОСТУП</strong>
              Графики и открытые исследования доступны без регистрации.
              Вход пока открыт только для существующих аккаунтов.
              Новая регистрация и приватная Memory будут включены
              после проверки email-доставки и изоляции двух владельцев.
              Виртуальные Paper-боты не выполняют реальные ордера.
            </span>
          </div>}
        {!client&&<div className="vc73-alert" role="alert">
          Публичная конфигурация VETO Charts Supabase отсутствует. Регистрация отключена до настройки HTTPS-хостинга.
        </div>}
        {!authenticated?<div className="vc73-authflow">
          {(googleOauthReady||appleOauthReady)&&<div className="mb-5 grid gap-2" role="group" aria-label="Social sign-in">
            {googleOauthReady&&<button type="button" disabled={oauthBusy||busy}
              onClick={()=>void startOAuth("google")} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#6c5660] bg-[#241b24] text-sm font-semibold text-[#f1e6eb] hover:bg-[#382631]">
              <Globe2 size={17}/>{mode==="register"?"Создать аккаунт через Google":"Войти через Google"}
            </button>}
            {appleOauthReady&&<button type="button" disabled={oauthBusy||busy}
              onClick={()=>void startOAuth("apple")} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#6c5660] bg-[#241b24] text-sm font-semibold text-[#f1e6eb] hover:bg-[#382631]">
              <LockKeyhole size={17}/>{mode==="register"?"Создать аккаунт через Apple":"Войти через Apple"}
            </button>}
            <p className="text-center text-[11px] text-[#ae9baa]">или используйте одноразовый код из письма</p>
          </div>}
          {telegramReady&&<div className="vc73-telegram-note"><Send size={16}/> Проверяем Telegram-подпись на сервере…</div>}
          <div className="vc73-modes" role="group" aria-label="Способ доступа">
            {!existingUserOnly&&<button type="button" aria-pressed={mode==="register"}
              onClick={()=>{setMode("register");setCodeSent(false);setError("");setNotice("");}}>
              Регистрация</button>}
            <button type="button" aria-pressed={mode==="login"}
              onClick={()=>{setMode("login");setCodeSent(false);setError("");setNotice("");}}>
              Вход</button>
          </div>
          <div className="vc73-auth-hint">
            {codeSent
              ?"Проверка почты · 6 или 8 цифр, без пароля"
              :mode==="register"?"Создать бесплатный аккаунт":"Войти в существующий аккаунт"}
          </div>
          {!codeSent?<>
            <label htmlFor="vc73-email">EMAIL</label>
            <div className="vc73-input-wrap"><Mail size={17}/>
              <input id="vc73-email" type="email" autoComplete="email"
                placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)}
                onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(!busy&&otpSeconds===0&&normalizeVetoMemberEmail(email))void sendOtp();}}}/></div>
            <button type="button" className="vc73-primary" disabled={busy||!client||otpSeconds>0||!normalizeVetoMemberEmail(email)}
              onClick={()=>void sendOtp()}>
              {busy?<LoaderCircle className="vc73-spin" size={18}/>:<span>Продолжить с email</span>}
              <ArrowRight size={17}/>
            </button>
          </>:<>
            <label htmlFor="vc73-code">КОД ПОДТВЕРЖДЕНИЯ</label>
            <div className="vc73-input-wrap"><KeyRound size={17}/>
              <input id="vc73-code" type="text" inputMode="numeric"
                pattern="[0-9]*" maxLength={VETO_EMAIL_OTP_LENGTH} autoComplete="one-time-code"
                value={code} placeholder="6 или 8 цифр" aria-describedby="vc110-code-help"
                onChange={e=>setCode(normalizeVetoEmailOtp(e.target.value))}
                onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(!busy&&isValidVetoEmailOtp(code.trim()))void verifyOtp();}}}/></div>
            <p className="vc110-code-help" id="vc110-code-help">Введите ровно тот код, который пришёл в письме: 6 или 8 цифр. После подтверждения по ссылке код может стать недействительным.</p>
            <button type="button" className="vc73-primary" disabled={busy||!client||!isValidVetoEmailOtp(code)}
              onClick={()=>void verifyOtp()}><span>Подтвердить email</span><ArrowRight size={17}/></button>
            <div className="vc75-otp-actions">
              <button type="button" className="vc73-link" disabled={busy||otpSeconds>0}
                onClick={()=>void sendOtp()}>
                {otpSeconds>0? "Повторный код через "+otpSeconds+" сек.":"Отправить код повторно"}
              </button>
              <button type="button" className="vc73-link" disabled={busy}
                onClick={()=>{setCodeSent(false);setCode("");setError("");setNotice("");}}>
                Изменить email
              </button>
            </div>
          </>}
          {!emailPublicReady&&<div className="vc86-email-beta-note" role="status">
            <LockKeyhole size={17}/>
            <span>{codeSent
              ?"Если письма нет, проверьте папку «Спам» и запросите новый код после таймера."
              :"Вход по одноразовому коду. Графики доступны сразу."}</span>
            <Link to="/veto-charts">Смотреть графики <ArrowRight size={13}/></Link>
          </div>}
          {emailPublicReady&&<p className="vc73-auth-trust"><LockKeyhole size={13}/>
            Подтверждение email по одноразовому коду.</p>}
          <p className="vc73-policy">Продолжая, вы принимаете <Link to="/terms">условия</Link> и <Link to="/privacy">политику конфиденциальности</Link>.</p>
        </div>:<>
          <div className="vc73-member vc111-shell" data-v111-member-shell>
            <aside className="vc111-sidebar" aria-label="Личное пространство VETO">
              <Link to="/" className="vc111-side-brand">
                <img src="/veto-mark.svg" alt="" width={38} height={38}/>
                <span><strong>VETO</strong><small>PERSONAL TERMINAL</small></span>
              </Link>
              <div className="vc111-side-caption">РАБОЧЕЕ ПРОСТРАНСТВО</div>
              <nav className="vc111-side-nav" aria-label="Разделы личного кабинета">
                <button type="button" data-active={tab==="overview"} aria-pressed={tab==="overview"} onClick={()=>setTab("overview")}><LayoutDashboard size={18}/>Обзор</button>
                <button type="button" data-active={tab==="bots"} aria-pressed={tab==="bots"} onClick={()=>setTab("bots")}><Bot size={18}/>Paper Bots</button>
                <button type="button" data-active={tab==="watch"} aria-pressed={tab==="watch"} onClick={()=>setTab("watch")}><BellRing size={18}/>Watch Center</button>
                <button type="button" data-active={tab==="watchlist"} aria-pressed={tab==="watchlist"} onClick={()=>setTab("watchlist")}><Bookmark size={18}/>Мои рынки <span>{favoriteItems.length}</span></button>
                <button type="button" data-active={tab==="journal"} aria-pressed={tab==="journal"} onClick={()=>setTab("journal")}><BookOpen size={18}/>Дневник Paper</button>
                <button type="button" data-active={tab==="quant"} aria-pressed={tab==="quant"} onClick={()=>setTab("quant")}><FlaskConical size={18}/>Strategy Lab</button>
                <button type="button" data-active={tab==="exchange"} aria-pressed={tab==="exchange"} onClick={()=>setTab("exchange")}><Wallet size={18}/>Мои биржи</button>
                <Link to="/veto-charts"><ChartCandlestick size={18}/>Терминал <ExternalLink size={13}/></Link>
                <Link to="/eye-lite"><Globe2 size={18}/>VETO Eye Lite <ExternalLink size={13}/></Link>
                <Link to="/academy"><BookOpen size={18}/>Академия <ExternalLink size={13}/></Link>
                <Link to="/community"><Users size={18}/>Сообщество <ExternalLink size={13}/></Link>
                <Link to="/pricing"><CreditCard size={18}/>Тарифы <ExternalLink size={13}/></Link>
                <button type="button" data-active={tab==="cloud"} aria-pressed={tab==="cloud"} onClick={()=>setTab("cloud")}><Cloud size={18}/>Синхронизация</button>
                <button type="button" data-active={tab==="profile"} aria-pressed={tab==="profile"} onClick={()=>setTab("profile")}><Settings2 size={18}/>Аккаунт</button>
              </nav>
              <div className="vc111-side-foot">
                <span className="vc111-plan-label">ТЕКУЩИЙ ПЛАН</span>
                <strong>{member?.plan??"FREE"}</strong>
                <p>{member?.plan==="PRO"?"Оплаченные функции активны":"Бесплатные исследовательские функции"}</p>
              </div>
            </aside>
            <div className="vc111-content">
            <nav className="vc111-mobile-nav" aria-label="Разделы кабинета">
              <button type="button" aria-pressed={tab==="overview"} onClick={()=>{setTab("overview");setMobileMore(false);}}><LayoutDashboard size={20}/><span>Обзор</span></button>
              <Link to="/veto-charts"><ChartCandlestick size={20}/><span>Графики</span></Link>
              <button type="button" aria-pressed={tab==="bots"} onClick={()=>{setTab("bots");setMobileMore(false);}}><Bot size={20}/><span>Боты</span></button>
              <button type="button" aria-pressed={tab==="journal"} onClick={()=>{setTab("journal");setMobileMore(false);}}><BookOpen size={20}/><span>Дневник</span></button>
              <button type="button" aria-expanded={mobileMore} aria-controls="vc112-mobile-more" onClick={()=>setMobileMore(x=>!x)}>
                {mobileMore?<X size={20}/>:<Menu size={20}/>}<span>Ещё</span></button>
            </nav>
            {mobileMore&&<div className="vc112-mobile-more" id="vc112-mobile-more" role="group" aria-label="Дополнительные инструменты">
              <div><strong>ИНСТРУМЕНТЫ VETO</strong><button type="button" onClick={()=>setMobileMore(false)} aria-label="Закрыть меню"><X size={18}/></button></div>
              <button type="button" onClick={()=>{setTab("watch");setMobileMore(false);}}><BellRing size={18}/>Watch Center · на устройстве</button>
              <button type="button" onClick={()=>{setTab("quant");setMobileMore(false);}}><FlaskConical size={18}/>Strategy Lab</button>
              <Link to="/eye-lite"><Globe2 size={18}/>VETO Eye Lite</Link>
               <Link to="/academy"><BookOpen size={18}/>Академия</Link>
              <Link to="/community"><Users size={18}/>Сообщество</Link>
              <Link to="/pricing"><CreditCard size={18}/>Тарифы</Link>
              <button type="button" onClick={()=>{setTab("watchlist");setMobileMore(false);}}><Bookmark size={18}/>Мои рынки</button>
              <button type="button" onClick={()=>{setTab("exchange");setMobileMore(false);}}><Wallet size={18}/>Подключение биржи</button>
              <button type="button" onClick={()=>{setTab("cloud");setMobileMore(false);}}><Cloud size={18}/>Синхронизация</button>
              <button type="button" onClick={()=>{setTab("profile");setMobileMore(false);}}><Settings2 size={18}/>Аккаунт</button>
            </div>}
            <div className="vc73-member-line"><div><small>ACCOUNT</small><strong>
              {member?.user.email??("Telegram · "+telegram?.telegramId)}</strong></div>
              <span className="vc73-tier">{member?.plan??"FREE"}</span>
            </div>
            <div className="vc111-page-kicker">VETO INTELLIGENCE <span/> PERSONAL WORKSPACE</div>
            {tab==="overview"?<div className="vc110-overview" data-v110-member-dashboard>
              <div className="vc110-welcome">
                <span>ПЕРСОНАЛЬНЫЙ ТЕРМИНАЛ / VETO CHARTS</span>
                <h3>{member?.displayName?"С возвращением, "+member.displayName:"VETO Command Center"}</h3>
                <p>Ваш командный центр: наблюдения, Paper-боты, проверяемые решения и рынки в одном пространстве.</p>
              </div>
              {member&&<VetoChartsFounderWelcome key={member.user.id} userId={member.user.id}
                createdAt={member.user.created_at} locale={member.locale} displayName={member.displayName}
                onOpenPaper={()=>setTab("bots")}/>}
              <section className="vc111-resume" aria-label="Продолжить работу">
                <div className="vc111-resume-copy">
                  <span className="vc111-eyebrow">ПРОДОЛЖИТЬ ИССЛЕДОВАНИЕ</span>
                  <h4>{recentChart?recentChart.symbol+" / "+recentChart.interval.toUpperCase():"Откройте свой первый график"}</h4>
                  <p>{recentChart
                    ?(recentChart.theme==="dark"?"Тёмная":"Светлая")+" тема · "+recentChart.layers.length+" аналитических слоёв · сохранено на этом устройстве"
                    :"Последний выбранный рынок появится здесь, когда вы настроите терминал."}</p>
                </div>
                <Link className="vc111-resume-cta"
                  to={recentChart&&chartLinkForSavedMarket(recentChart.symbol)?chartLinkForSavedMarket(recentChart.symbol)!:"/veto-charts"}>
                  Открыть график <ArrowRight size={17}/>
                </Link>
              </section>
              {member?<Suspense fallback={<section className="vc125-pulse">Проверяем серверный Paper Ledger…</section>}>
                <VetoChartsPaperPulse key={member.user.id} userId={member.user.id}
                  onOpenBots={()=>setTab("bots")}
                  onOpenBot={runId=>{setSelectedBotRunId(runId);setTab("bots");}}/>
              </Suspense>:<p className="vc111-empty-hint">Личный Paper Bot доступен после входа по email.</p>}
              <div className="vc110-stats">
                <div><Bookmark size={19}/><small>Избранные рынки</small>
                  <strong>{favoriteItems.length}</strong><span>Сохранены в вашем аккаунте</span></div>
                <div><ShieldCheck size={19}/><small>Статус аккаунта</small>
                  <strong>{member?"Verified":"Telegram"}</strong><span>Вход защищён</span></div>
                <div><Star size={19}/><small>План доступа</small>
                  <strong>{member?.plan??"FREE"}</strong><span>{member?.plan==="PRO"?"Активный доступ":"Базовый доступ"}</span></div>
              </div>
              <div className="vc110-section-head"><strong>Быстрый доступ</strong><span>Ваши инструменты</span></div>
              <div className="vc110-shortcuts">
                <Link to="/veto-charts" className="vc110-shortcut">
                  <ChartCandlestick size={22}/><strong>Торговый терминал</strong>
                  <span>Hyperliquid, AutoCharts, сценарии и объяснения</span><ChevronRight size={17}/></Link>
                <button type="button" className="vc110-shortcut" onClick={()=>setTab("bots")}>
                  <Bot size={22}/><strong>Paper Trading</strong>
                  <span>Личные боты, позиции, решения и журнал</span><ChevronRight size={17}/></button>
                <button type="button" className="vc110-shortcut" onClick={()=>setTab("watch")}>
                  <BellRing size={22}/><strong>Watch Center</strong>
                  <span>Локальные условия, подтверждения и ошибки источника</span><ChevronRight size={17}/></button>
                <button type="button" className="vc110-shortcut" onClick={()=>setTab("watchlist")}>
                  <Bookmark size={22}/><strong>Мои рынки</strong>
                  <span>{favoriteItems.length?"Открыть избранное":"Добавить рынки для наблюдения"}</span><ChevronRight size={17}/></button>
                <button type="button" className="vc110-shortcut" onClick={()=>setTab("journal")}>
                  <BookOpen size={22}/><strong>Дневник торговли</strong>
                  <span>Серверный журнал виртуальных исполнений</span><ChevronRight size={17}/></button>
                <button type="button" className="vc110-shortcut" onClick={()=>setTab("quant")}>
                  <FlaskConical size={22}/><strong>Quant Strategy Lab</strong>
                  <span>Гипотезы и наблюдаемая эффективность</span><ChevronRight size={17}/></button>
                <button type="button" className="vc110-shortcut" onClick={()=>setTab("exchange")}>
                  <Wallet size={22}/><strong>Подключить биржу</strong>
                  <span>Hyperliquid · только чтение по адресу</span><ChevronRight size={17}/></button>
              </div>
              {favoriteItems.length>0&&<div className="vc111-favorites-preview">
                <div className="vc111-section-label"><strong>ВАШИ РЫНКИ</strong><button type="button" onClick={()=>setTab("watchlist")}>Все рынки <ArrowRight size={13}/></button></div>
                <div>{favoriteItems.slice(0,5).map(m=><a key={m} href={chartLinkForSavedMarket(m)??"/veto-charts"}>
                  <span>{m}</span><ArrowRight size={14}/></a>)}</div>
              </div>}
              <div className="vc111-research-note"><Layers3 size={19}/>
                <p><strong>Исследования остаются в терминале.</strong> VETO показывает проверяемые данные и сценарии. До завершения облачного журнала здесь не отображаются выдуманные сделки, доходности или сигналы.</p>
              </div>
              {member?<VetoChartsAccessJourney plan={member.plan} locale={member.locale}/>: 
                <div className="vc110-plan"><div><small>MEMBERSHIP</small><strong>FREE</strong><p>Для тарифов и личного доступа войдите через email.</p><Link to="/pricing">Тарифы VETO Charts <ArrowRight size={13}/></Link></div></div>}
              {member?<VetoChartsBillingDashboard key={member.user.id} userId={member.user.id} locale={member.locale}/>:null}
              {member?.user.created_at&&<div className="vc110-created">
                Пространство создано {new Date(member.user.created_at).toLocaleDateString("ru-RU")}
              </div>}
            </div>:tab==="bots"?<section className="vc125-bots" aria-label="Paper Bot Command Center">
              <header className="vc125-bots-head">
                <div><small>VETO / AUTONOMOUS RESEARCH</small><h3>Paper Bots</h3>
                <p>Управление виртуальными стратегиями на основе подлинных серверных наблюдений. Реальных ордеров нет.</p></div>
                <span><LockKeyhole size={15}/> Real trading закрыт</span>
              </header>
              {member?<Suspense fallback={<p className="vc111-empty-hint">Загружаем Paper Bot…</p>}>
                <VetoAutoPaperLive key={member.user.id} ru={member.locale!=="en"} embedded
                  initialRunId={selectedBotRunId} onClose={()=>setTab("overview")} membershipPlan={member.plan}/>
              </Suspense>:<p className="vc111-empty-hint">Для личных серверных ботов нужен подтверждённый email-аккаунт. Telegram-вход не предоставляет право управления Paper Ledger.</p>}
            </section>:tab==="watch"?<Suspense fallback={<p className="vc111-empty-hint">Читаем локальные наблюдения…</p>}>
              <VetoChartsWatchCenter/>
            </Suspense>:tab==="journal"?<Suspense fallback={<p className="vc111-empty-hint">Загружаем торговый дневник…</p>}>
              {member?<VetoChartsPaperJournal userId={member.user.id}/>:
                <div className="vc111-empty-hint">Для личного журнала Paper Bot войдите по email. Сессия Telegram в этом разделе пока не поддерживается.</div>}
            </Suspense>:tab==="quant"?<Suspense fallback={<p className="vc111-empty-hint">Загружаем Quant Lab…</p>}>
              <VetoChartsQuantLab/>
            </Suspense>:tab==="exchange"?<Suspense fallback={<p className="vc111-empty-hint">Загружаем подключение биржи…</p>}>
              <VetoChartsExchangeReadOnly/>
            </Suspense>:tab==="cloud"?<div className="vc111-cloud-page" data-v111-cloud-settings>
              <div className="vc111-panel-heading"><span><Cloud size={22}/></span>
                <div><small>НАСТРОЙКИ / РЕЗЕРВНАЯ КОПИЯ</small><h3>Синхронизация графика</h3>
                  <p>Сохраняйте раскладку графика для переноса на другое устройство. Это не синхронизация сделок, рисунков или торговых ботов.</p></div></div>
              {member?<VetoChartsCloudPresetPanel userId={member.user.id}/>:<p className="vc111-empty-hint">Для облачной копии войдите по email. Telegram-подключение здесь пока не поддерживает этот тип сохранения.</p>}
            </div>:tab==="profile"?<div className="vc73-profile">
              <div className="vc73-member-hero"><ShieldCheck size={20}/>
                <span>{member?"Подтверждённый email":"Подтверждённый Telegram"}</span></div>
              {member?<><label htmlFor="vc73-name">ОТОБРАЖАЕМОЕ ИМЯ</label>
                <div className="vc73-input-wrap"><UserRound size={16}/>
                  <input id="vc73-name" value={name} maxLength={48}
                    onChange={e=>setName(e.target.value)} placeholder="Ваше имя"/></div>
                <button type="button" className="vc73-secondary" disabled={busy}
                  onClick={()=>void saveName()}>Сохранить профиль</button>
                <div className="vc73-profile-language">
                  <span>{member.locale==="en"?"LANGUAGE PREFERENCE":"ЯЗЫК ИНТЕРФЕЙСА"}</span>
                  <div role="group" aria-label="VETO Charts / language">
                    <button type="button" aria-pressed={member.locale==="ru"} disabled={busy}
                      onClick={()=>void changeLocale("ru")}>Русский</button>
                    <button type="button" aria-pressed={member.locale==="en"} disabled={busy}
                      onClick={()=>void changeLocale("en")}>English</button>
                  </div>
                  <p>{member.locale==="en"
                    ?"Language is saved to your Charts profile. Founder messages and membership content will use this preference."
                    :"Язык сохраняется в профиле Charts и применяется к приветствию основателя и коммерческому разделу."}</p>
                </div>
                <p className="vc111-profile-note"><Cloud size={16}/>Перенос настроек графика доступен в отдельном разделе «Синхронизация».</p></>:<p>
                  {telegram?.displayName} · Telegram Mini App.
                  Платёжные права пока не активированы.</p>}
            </div>:<div className="vc73-profile">
              <label htmlFor="vc73-symbol">ДОБАВИТЬ РЫНОК</label>
              <p className="vc75-market-note">Проверяем инструмент по актуальному каталогу Hyperliquid перед сохранением. Поддерживаемые форматы — буквы, цифры, точка, дефис и подчёркивание.</p>
              <div className="vc73-market-add">
                <div className="vc73-input-wrap"><Bookmark size={16}/>
                  <input id="vc73-symbol" value={symbol} maxLength={24}
                    onChange={e=>setSymbol(e.target.value.toUpperCase())} placeholder="BTC"/></div>
                <button type="button" aria-label="Добавить рынок" disabled={busy||!normalizeMarketSymbol(symbol)}
                  onClick={()=>void modifyWatch(symbol,"add")}><Plus size={20}/></button>
              </div>
              <div className="vc73-quick-markets">{SYMBOLS.map(x=><button type="button"
                key={x} disabled={busy||favoriteItems.includes(x)}
                onClick={()=>void modifyWatch(x,"add")}>+ {x}</button>)}</div>
              <div className="vc73-market-list">{favoriteItems.map(x=><div key={x}>
                {chartLinkForSavedMarket(x)
                  ? <a className="vc74-saved-market-link" href={chartLinkForSavedMarket(x)!}
                      aria-label={"Открыть проверенный график "+x}>
                      <strong>{x}</strong><ArrowRight size={14}/>
                    </a>
                  : <strong>{x}</strong>}
                <button type="button" aria-label={"Удалить "+x}
                  disabled={busy} onClick={()=>void modifyWatch(x,"remove")}>
                  <Trash2 size={15}/></button></div>)}</div>
              {!favoriteItems.length&&<p>Добавьте первые рынки для персонального терминала.</p>}
            </div>}
            <div className="vc73-account-actions">
              <Link to="/veto-charts" className="vc73-primary">Открыть VETO Charts <ArrowRight size={17}/></Link>
              <button type="button" className="vc73-link" disabled={busy} onClick={()=>void logout()}>{busy?"Завершаем сеанс…":"Выйти"}</button>
            </div>
            </div>
          </div>
        </>}
      </section>
    </div>
    <footer className="vc73-bottom"><span>© VETO CHARTS · MARGARYAN LABS</span>
      <span>READ-ONLY RESEARCH · NO TRADE EXECUTION</span></footer>
  </main>;
}
