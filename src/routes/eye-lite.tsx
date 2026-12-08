import { createFileRoute } from "@tanstack/react-router";
import {continuityAsset} from "@/domain/veto-global-continuity";
import { VetoEyeLitePage } from "@/components/charts/veto-eye-lite";

export const Route = createFileRoute("/eye-lite")({
  validateSearch:search=>({symbol:continuityAsset(search["symbol"])??undefined}),
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "VETO EYE — Global Intelligence & Multi-Asset Research | VETO" },
      { name: "description", content: "VETO EYE connects global economic events, market research and evidence across asset classes. Explore source-backed world intelligence, economic releases and transparent market observations." },
    ],
  }),
  component: AtlasRoute,
});

function AtlasRoute(){const {symbol}=Route.useSearch();return <VetoEyeLitePage key={symbol??"default"} initialAsset={symbol}/>;}
