// Mount the actual product components; no parallel chart or analytical implementation.
import { createRoot } from "react-dom/client";
import { I18nProvider } from "../src/lib/i18n";
import { VetoChartsExperience } from "../src/components/charts/veto-charts-experience";

createRoot(document.getElementById("root")!).render(
  <I18nProvider>
    <VetoChartsExperience />
  </I18nProvider>,
);
