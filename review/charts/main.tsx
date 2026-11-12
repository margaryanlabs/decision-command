import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  createRootRoute, createRoute, createRouter, Outlet, RouterProvider,
} from "@tanstack/react-router";
import { I18nProvider } from "@/lib/i18n";
import "./academy-tailwind.css";
// Shared Charts-only presentation, higher specificity than lazy legacy skins.
import "@/components/charts/veto-charts-obsidian-glass.css";
import {v86LegacyChartDestination} from "@/domain/veto-charts-v86-entry";
// The heavy chart runtime is unnecessary for someone reading Privacy or Terms.
const VetoChartsLanding = lazy(() =>
  import("@/components/charts/veto-charts-v86-landing").then(module => ({
    default: module.VetoChartsLanding,
  })));
const VetoChartsMembership = lazy(() =>
  import("@/components/charts/veto-charts-membership").then(module => ({
    default: module.VetoChartsMembership,
  })));
const VetoChartsExperience = lazy(() =>
  import("@/components/charts/veto-charts-experience").then(module => ({
    default: module.VetoChartsExperience,
  })));
// Eagerly load Community in the isolated review shell to avoid flaky
// dynamic CSS preload on Render CDN; production TanStack routes stay separate.
import {VetoChartsCommunity} from "@/components/charts/veto-charts-community";
// The immersive globe is route-lazy so the chart and landing are not slowed.
const VetoEyeLitePage = lazy(() =>
  import("@/components/charts/veto-eye-lite").then(module => ({
    default: module.VetoEyeLitePage,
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

// Same product chart component and legal text as main application, no fake feeds.
// The root must use Outlet so policies show INSTEAD of a background active chart.
const root = createRootRoute({
  // Review site only: surface the actual error cause instead of TanStack's
  // generic "Something went wrong" so a failed QA artifact cannot look ready.
  errorComponent: ({error}) => <main role="alert" style={{
    minHeight:"100dvh",background:"#07090b",color:"#f1dce5",
    padding:"48px 24px",fontFamily:"system-ui,sans-serif",
  }}><h1>VETO Community · REVIEW ERROR</h1>
    <p>{error instanceof Error?error.message.slice(0,500):"Unknown route error"}</p>
  </main>,
  component: () => <I18nProvider><Suspense fallback={
    <main role="status" aria-live="polite"
      style={{minHeight:"100dvh",background:"#07090b",color:"#d6e0e6",
        padding:"48px 22px",fontFamily:"system-ui,sans-serif"}}>
      VETO / {typeof navigator !== "undefined" && navigator.language.startsWith("ru")
        ? "Загружаем страницу…" : "Loading page…"}
    </main>
  }><Outlet /></Suspense></I18nProvider>,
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
    <VetoChartsLanding/>;
}
const index = createRoute({getParentRoute:()=>root,path:"/",component:VetoChartsHome});
const charts = createRoute({ getParentRoute: () => root, path: "/veto-charts", component: VetoChartsExperience });
const eyeLite = createRoute({ getParentRoute: () => root, path: "/eye-lite", component: VetoEyeLitePage });
const community = createRoute({ getParentRoute: () => root, path: "/community", component: VetoChartsCommunity });
const pricing = createRoute({getParentRoute:()=>root,path:"/pricing",component:VetoChartsMembership});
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
const support = createRoute({ getParentRoute: () => root, path: "/support",
  component: () => <VetoChartsLegalPage kind="support" /> });
const router = createRouter({
  routeTree: root.addChildren([index, charts, eyeLite, community, pricing, academy, book, foundation, professional, quantitative, account, register, login, terms, privacy, risk, support]),
});
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
