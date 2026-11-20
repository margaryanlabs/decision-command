import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

const gitSha =
  process.env["VITE_GIT_SHA"] ??
  process.env["VERCEL_GIT_COMMIT_SHA"] ??
  process.env["GITHUB_SHA"] ??
  "";
const deployEnv =
  process.env["VITE_DEPLOY_ENV"] ??
  process.env["VERCEL_ENV"] ??
  (process.env["NODE_ENV"] === "production" ? "production" : "development");
const release = process.env["VITE_VETO_RELEASE"] ?? "";
const buildAt = process.env["VITE_BUILD_AT"] ?? new Date().toISOString();

const chartsProductSite = process.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true";
const crawlerRouteRules = chartsProductSite ? {
  "/research/**": { headers: { "X-Robots-Tag": "noindex, nofollow" } },
  "/intelligence/**": { headers: { "X-Robots-Tag": "noindex, nofollow" } },
} : {};

export default defineConfig({
  plugins: [
    tanstackStart(),
    nitro({ routeRules: crawlerRouteRules, plugins: [
      "./plugins/charts-paper-research.ts",
      "./src/lib/telegram/plugin.ts",
    ] }),
    viteReact(), tailwindcss(), tsConfigPaths(),
  ],
  define: {
    "import.meta.env.VITE_VETO_RELEASE": JSON.stringify(release),
    "import.meta.env.VITE_GIT_SHA": JSON.stringify(gitSha),
    "import.meta.env.VITE_DEPLOY_ENV": JSON.stringify(deployEnv),
    "import.meta.env.VITE_BUILD_AT": JSON.stringify(buildAt),
  },
});
