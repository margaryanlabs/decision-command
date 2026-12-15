import { createFileRoute } from "@tanstack/react-router";
import {useI18n} from "@/lib/i18n";
import {continuityAsset} from "@/domain/veto-global-continuity";
import { VetoEyeLitePage } from "@/components/charts/veto-eye-lite";

export const Route = createFileRoute("/eye-lite")({
  validateSearch:search=>search["symbol"]===undefined?{}:{symbol:continuityAsset(search["symbol"])??"unsupported" as const},
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "VETO EYE — Global Intelligence & Multi-Asset Research | VETO" },
      { name: "description", content: "VETO EYE connects global economic events, market research and evidence across asset classes. Explore source-backed world intelligence, economic releases and transparent market observations." },
    ],
  }),
  component: AtlasRoute,
});

function AtlasRoute(){const {symbol}=Route.useSearch();const {locale}=useI18n();if(symbol==="unsupported")return <main className="veto-client-shell"><p role="status">{locale==="ru"?"Этот актив не поддерживается в публичном переходе ATLAS.":"This asset is unsupported for public ATLAS handoff."}</p><a href="/eye-lite">{locale==="ru"?"Открыть общий обзор без актива":"Open general overview without asset"}</a></main>;if(!symbol)return <VetoEyeLitePage/>;return <VetoEyeLitePage key={symbol??"default"} initialAsset={symbol}/>;}
