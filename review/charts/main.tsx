import { createRoot } from "react-dom/client";
import { createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { I18nProvider } from "@/lib/i18n";
import { VetoChartsExperience } from "@/components/charts/veto-charts-experience";
// This entry mounts the EXACT product component. No parallel chart implementation or fake feed.
const root = createRootRoute({
  component: () => (
    <I18nProvider>
      <VetoChartsExperience />
    </I18nProvider>
  ),
});
// In Render's isolated static preview the same exact product component must
// resolve both at / (entry page) and /veto-charts (the VETO brand link).
// This is route plumbing only: NO second chart implementation or fake data.
const index = createRoute({ getParentRoute: () => root, path: "/" });
const charts = createRoute({ getParentRoute: () => root, path: "/veto-charts" });
const router = createRouter({ routeTree: root.addChildren([index, charts]) });
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
