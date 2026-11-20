import { createFileRoute } from "@tanstack/react-router";
import { VetoEyeLitePage } from "@/components/charts/veto-eye-lite";

export const Route = createFileRoute("/eye-lite")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "VETO Eye Lite — Global Market Context | VETO Intelligence" },
      { name: "description", content: "Explore verified global events on the VETO Earth globe. Official NASA/USGS observations and Fed/EU publications, with source links, timelines and market research context." },
    ],
  }),
  component: VetoEyeLitePage,
});
