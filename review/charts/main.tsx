import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  createRootRoute, createRoute, createRouter, Outlet, RouterProvider,
} from "@tanstack/react-router";
import { I18nProvider } from "@/lib/i18n";
// The heavy chart runtime is unnecessary for someone reading Privacy or Terms.
const VetoChartsExperience = lazy(() =>
  import("@/components/charts/veto-charts-experience").then(module => ({
    default: module.VetoChartsExperience,
  })));
// Private V74 product exploration; loaded only after choosing Auto Trade.
const VetoAutoTradeExperience = lazy(() =>
  import("@/components/charts/veto-autotrade-experience").then(module => ({
    default: module.VetoAutoTradeExperience,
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

// Same product chart component and legal text as main application, no fake feeds.
// The root must use Outlet so policies show INSTEAD of a background active chart.
const root = createRootRoute({
  component: () => <I18nProvider><Suspense fallback={
    <main role="status" aria-live="polite"
      style={{minHeight:"100dvh",background:"#07090b",color:"#d6e0e6",
        padding:"48px 22px",fontFamily:"system-ui,sans-serif"}}>
      VETO / {typeof navigator !== "undefined" && navigator.language.startsWith("ru")
        ? "Загружаем страницу…" : "Loading page…"}
    </main>
  }><Outlet /></Suspense></I18nProvider>,
});
const index = createRoute({ getParentRoute: () => root, path: "/", component: VetoChartsExperience });
const charts = createRoute({ getParentRoute: () => root, path: "/veto-charts", component: VetoChartsExperience });
const autoTrade = createRoute({getParentRoute:()=>root,path:"/veto-auto-trade",component:VetoAutoTradeExperience});
const account = createRoute({getParentRoute:()=>root,path:"/account",component:VetoChartsAccountPage});
const terms = createRoute({ getParentRoute: () => root, path: "/terms",
  component: () => <VetoChartsLegalPage kind="terms" /> });
const privacy = createRoute({ getParentRoute: () => root, path: "/privacy",
  component: () => <VetoChartsLegalPage kind="privacy" /> });
const risk = createRoute({ getParentRoute: () => root, path: "/risk-disclosure",
  component: () => <VetoChartsLegalPage kind="risk" /> });
const support = createRoute({ getParentRoute: () => root, path: "/support",
  component: () => <VetoChartsLegalPage kind="support" /> });
const router = createRouter({
  routeTree: root.addChildren([index, charts, autoTrade, account, terms, privacy, risk, support]),
});
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
