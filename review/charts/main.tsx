import { createRoot } from "react-dom/client";
import {
  createRootRoute, createRoute, createRouter, Outlet, RouterProvider,
} from "@tanstack/react-router";
import { I18nProvider } from "@/lib/i18n";
import { VetoChartsExperience } from "@/components/charts/veto-charts-experience";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";

// Same product chart component and legal text as main application, no fake feeds.
// The root must use Outlet so policies show INSTEAD of a background active chart.
const root = createRootRoute({
  component: () => <I18nProvider><Outlet /></I18nProvider>,
});
const index = createRoute({ getParentRoute: () => root, path: "/", component: VetoChartsExperience });
const charts = createRoute({ getParentRoute: () => root, path: "/veto-charts", component: VetoChartsExperience });
const terms = createRoute({ getParentRoute: () => root, path: "/terms",
  component: () => <VetoChartsLegalPage kind="terms" /> });
const privacy = createRoute({ getParentRoute: () => root, path: "/privacy",
  component: () => <VetoChartsLegalPage kind="privacy" /> });
const risk = createRoute({ getParentRoute: () => root, path: "/risk-disclosure",
  component: () => <VetoChartsLegalPage kind="risk" /> });
const support = createRoute({ getParentRoute: () => root, path: "/support",
  component: () => <VetoChartsLegalPage kind="support" /> });
const router = createRouter({
  routeTree: root.addChildren([index, charts, terms, privacy, risk, support]),
});
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
