import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  createRootRoute, createRoute, createRouter, Outlet, RouterProvider,
  useRouter, useRouterState, retainSearchParams,
} from "@tanstack/react-router";
import { I18nProvider, isLocale, type Locale } from "@/lib/i18n";
import "./academy-tailwind.css";
import "@/components/charts/veto-charts-obsidian-glass.css";
import {v86LegacyChartDestination} from "@/domain/veto-charts-v86-entry";
// The heavy chart runtime is unnecessary for someone reading Privacy or Terms.
const VetoChartsLanding = lazy(() =>
  import("@/components/charts/veto-charts-v86-landing").then(module => ({
    default: module.VetoChartsLanding,
  })));
const VetoChartsExperience = lazy(() =>
  import("@/components/charts/veto-charts-experience").then(module => ({
    default: module.VetoChartsExperience,
  })));
const EngineComparison = lazy(() => import("./engine-comparison").then(module => ({default: module.EngineComparisonPage})));
const EyeLiteReviewSource = lazy(() =>
  import("@/components/charts/veto-eye-lite").then(m => ({default:m.VetoEyeLitePage})));
// The V207 static artifact cannot serve its own /api/eye-lite-* routes.
// Never masquerade it as the working, server-backed observatory. Only this
// exact isolated QA hostname bridges to the real SSR QA. Production untouched.
function VetoEyeLitePage(){
  const isolatedStaticQA=typeof window!=="undefined"&&
    window.location.hostname==="veto-charts-v207-helix-commercial-qa.onrender.com";
  useEffect(()=>{
    if(isolatedStaticQA)window.location.replace(
      "https://veto-charts-v207-ssr-release-qa.onrender.com/eye-lite"+
      window.location.search+window.location.hash);
  },[isolatedStaticQA]);
  if(isolatedStaticQA)return <main role="status" style={{
    background:"#050608",color:"#eef0f2",minHeight:"100dvh",
    padding:32,fontFamily:"system-ui"}}>
    <h1>VETO Eye Lite</h1>
    <p>Открываем серверную QA-версию с настоящими источниками.</p>
    <a href="https://veto-charts-v207-ssr-release-qa.onrender.com/eye-lite"
       style={{color:"#f3f3f3"}}>Открыть Eye Lite</a>
  </main>;
  return <EyeLiteReviewSource/>;
}
const VetoChartsMembership = lazy(() =>
  import("@/components/charts/veto-charts-membership").then(m => ({default:m.VetoChartsMembership})));
const VetoChartsBillingCheckout = lazy(() =>
  import("@/components/charts/veto-charts-billing-checkout").then(m => ({default:m.VetoChartsBillingCheckout})));
// Keep Community CSS in the static shell to avoid the historical broken
// CSS-preload route on the Render static QA CDN, but defer large Community
// JavaScript until a visitor opens that route. This preserves both outcomes:
// a small bootstrap and styling ready before React mounts the lazy page.
import "@/components/charts/veto-charts-community.css";
import "@/components/charts/veto-community-obsidian.css";
import "@/components/charts/veto-community-resonance.css";
import "@/components/charts/veto-community-mobile-polish.css";
import "@/components/charts/veto-community-neutral-v158.css";
import "@/components/charts/veto-community-moderation.css";
const VetoChartsCommunity = lazy(() =>
  import("@/components/charts/veto-charts-community").then(m => ({
    default:m.VetoChartsCommunity,
  })));
const VetoCommunityModeration = lazy(() =>
  import("@/components/charts/veto-community-moderation").then(m => ({
    default:m.VetoCommunityModeration,
  })));
// Legal prose and optional data-rights tools load only on a legal route,
 // never before the initial market chart is usable.
const VetoChartsAccountPage = lazy(() =>
  import("@/components/charts/veto-charts-account").then(module => ({
    default: module.VetoChartsAccountPage,
  })));
const VetoChartsLegalPage = lazy(() =>
  import("@/components/charts/veto-charts-legal").then(module => ({
    default: module.VetoChartsLegalPage,
  })),
);

// Keep education pages lazy so the first chart paint and public landing remain small.
const AcademyHome = lazy(() => import("@/routes/academy").then(m => ({default:m.Academy})));
const AcademyBook = lazy(() => import("@/routes/academy.book").then(m => ({default:m.BookReader})));
const AcademyFoundation = lazy(() => import("@/routes/academy.foundation").then(m => ({default:m.FoundationPath})));
const AcademyProfessional = lazy(() => import("@/routes/academy.professional").then(m => ({default:m.ProfessionalCasebook})));
const AcademyQuantitative = lazy(() => import("@/routes/academy.quantitative").then(m => ({default:m.QuantitativeResearch})));
// The public risk calculator is a real page, not a dead marketing CTA.
const RiskCheckPage = lazy(() => import("@/routes/risk-check").then(m => ({default:m.RiskCheck})));

// Same product chart component and legal text as main application, no fake feeds.
// The root must use Outlet so policies show INSTEAD of a background active chart.
function ReviewLanguageShell() {
  const router=useRouter();
  const queryLocale=useRouterState({select: state=>state.location.search["lang"]});
  const urlLocale=isLocale(queryLocale)?queryLocale:undefined;
  return <I18nProvider urlLocale={urlLocale} onLocaleChange={(next:Locale)=>{
    void router.navigate({search: previous=>({...previous,lang:next==="en"?undefined:next}),replace:true});
  }}><Suspense fallback={
    <main role="status" aria-live="polite"
      style={{minHeight:"100dvh",background:"#07090b",color:"#d6e0e6",
        padding:"48px 22px",fontFamily:"system-ui,sans-serif"}}>
      VETO / Loading page…
    </main>
  }><Outlet /></Suspense></I18nProvider>;
}
const root = createRootRoute({
  validateSearch: search=>{
    const lang=search["lang"];
    return isLocale(lang)?{lang}:{};
  },
  search:{middlewares:[retainSearchParams<{lang?:Locale}>(["lang"])]},
  component: ReviewLanguageShell,
  // Review-only fail-closed error view. Diagnostic text is visible exclusively
  // when the QA operator explicitly adds ?qaError=1 to this isolated preview URL.
  errorComponent: ({error}) => {
    const diagnostic=typeof window!=="undefined" &&
      new URLSearchParams(window.location.search).get("qaError")==="1";
    return <main role="alert" style={{
      minHeight:"100dvh",background:"#0A0A0C",color:"#F5F5F6",
      padding:"clamp(24px,6vw,64px)",fontFamily:"system-ui,sans-serif",
      display:"grid",alignContent:"center",gap:16}}>
      <div style={{width:38,height:3,background:"#681A2B"}}/>
      <h1 style={{fontSize:"clamp(20px,3vw,30px)",margin:0}}>VETO Charts QA — page unavailable</h1>
      <p style={{maxWidth:600,color:"#bcbcc3",margin:0}}>
        The review app could not render this page. No trading actions were sent.
      </p>
      <a href="/veto-charts" style={{color:"#F5F5F6",textDecoration:"underline"}}>Return to chart</a>
      {diagnostic && <pre data-qa-error-details style={{
        maxWidth:800,whiteSpace:"pre-wrap",wordBreak:"break-word",color:"#d1aab3"}}>
        {error instanceof Error ? error.message.slice(0,500) : String(error).slice(0,500)}
      </pre>}
    </main>;
  },
});
function VetoChartsLegacyRedirect({destination}:{destination:string}){
  useEffect(()=>{
    // Same-origin fixed chart path, query never controls the destination host.
    window.location.replace(destination+window.location.hash);
  },[destination]);
  return <main role="status" style={{minHeight:"100dvh",padding:32,
    background:"#090b0e",color:"#dac3b2",fontFamily:"system-ui"}}>
    VETO Charts · открываем график…
  </main>;
}
function VetoChartsHome(){
  const destination=typeof window==="undefined"?null:
    v86LegacyChartDestination(window.location.search);
  return destination?<VetoChartsLegacyRedirect destination={destination}/>:
    <VetoChartsLanding standalone/>;
}
const index = createRoute({getParentRoute:()=>root,path:"/",component:VetoChartsHome});
const charts = createRoute({ getParentRoute: () => root, path: "/veto-charts", component: VetoChartsExperience });
const engineComparison = createRoute({getParentRoute:()=>root,path:"/veto-chart-engine-comparison",component:EngineComparison});
const eye = createRoute({getParentRoute:()=>root,path:"/eye-lite",component:VetoEyeLitePage});
const community = createRoute({getParentRoute:()=>root,path:"/community",component:VetoChartsCommunity});
const moderation = createRoute({getParentRoute:()=>root,path:"/community/moderation",component:VetoCommunityModeration});
const pricing = createRoute({getParentRoute:()=>root,path:"/pricing",component:VetoChartsMembership});
const billing = createRoute({getParentRoute:()=>root,path:"/billing",component:VetoChartsBillingCheckout});
const riskCheck = createRoute({getParentRoute:()=>root,path:"/risk-check",component:RiskCheckPage});
const academy = createRoute({getParentRoute:()=>root,path:"/academy",component:AcademyHome});
const book = createRoute({getParentRoute:()=>root,path:"/academy/book",component:AcademyBook});
const foundation = createRoute({getParentRoute:()=>root,path:"/academy/foundation",component:AcademyFoundation});
const professional = createRoute({getParentRoute:()=>root,path:"/academy/professional",component:AcademyProfessional});
const quantitative = createRoute({getParentRoute:()=>root,path:"/academy/quantitative",component:AcademyQuantitative});
const account = createRoute({getParentRoute:()=>root,path:"/account",component:VetoChartsAccountPage});
const register = createRoute({getParentRoute:()=>root,path:"/register",
  component:()=> <VetoChartsAccountPage initialMode="register"/>});
const login = createRoute({getParentRoute:()=>root,path:"/login",
  component:()=> <VetoChartsAccountPage initialMode="login"/>});
const terms = createRoute({ getParentRoute: () => root, path: "/terms",
  component: () => <VetoChartsLegalPage kind="terms" /> });
const privacy = createRoute({ getParentRoute: () => root, path: "/privacy",
  component: () => <VetoChartsLegalPage kind="privacy" /> });
const risk = createRoute({ getParentRoute: () => root, path: "/risk-disclosure",
  component: () => <VetoChartsLegalPage kind="risk" /> });
const billingPolicy = createRoute({ getParentRoute: () => root, path: "/billing-policy",
  component: () => <VetoChartsLegalPage kind="billing" /> });
const refundPolicy = createRoute({ getParentRoute: () => root, path: "/refund-policy",
  component: () => <VetoChartsLegalPage kind="refund" /> });
const support = createRoute({ getParentRoute: () => root, path: "/support",
  component: () => <VetoChartsLegalPage kind="support" /> });
const router = createRouter({
  routeTree: root.addChildren([index, charts, engineComparison, eye, community, moderation, pricing, billing, riskCheck, academy, book, foundation, professional, quantitative, account, register, login, terms, privacy, risk, billingPolicy, refundPolicy, support]),
});
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
