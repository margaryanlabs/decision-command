import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsLegalPage } from "@/components/charts/veto-charts-legal";
import { VetoSupportCenter, type SupportView } from "@/components/charts/support/veto-support-center";

type Search = { view?: SupportView | undefined; article?: string | undefined };

export const Route = createFileRoute("/support")({
  validateSearch: (search): Search => {
    const view = search["view"];
    const article = search["article"];
    return {
      view: view === "faq" || view === "requests" || view === "queue" ? view : undefined,
      article: typeof article === "string" && /^[a-z-]{1,40}$/.test(article) ? article : undefined,
    };
  },
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "VETO Assist — Help & Contact" },
      { name: "description", content: "Documentation, account help and customer support for VETO Charts." },
    ],
  }),
  component: SupportPage,
});

function SupportPage() {
  const { view, article } = Route.useSearch();
  return import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true"
    ? <VetoSupportCenter key={view + ":" + article} view={view} articleId={article}/>
    : <VetoChartsLegalPage kind="support"/>;
}
