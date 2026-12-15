import {ResearchSessionProvider} from "@/components/research/session";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  retainSearchParams,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import appCss from "../styles.css?url";
import clientExperienceCss from "../client-experience.css?url";
import workspaceModesCss from "../portfolio-workspace.css?url";
import opsWorkspacesCss from "../ops-workspaces.css?url";
import finalClientPolishCss from "../final-client-polish.css?url";
import decisionExperienceCss from "../decision-experience.css?url";
import vetoRedThemeCss from "../veto-red-theme.css?url";
import institutionalWorkstationCss from "../institutional-workstation.css?url";
import vetoCommandPolishCss from "../veto-command-polish.css?url";
import vetoDesignSystemCss from "../veto-design-system.css?url";
import researchPremiumCss from "../research-premium-2026.css?url";
import responsiveSafetyCss from "../responsive-safety.css?url";
import researchVisualSystemCss from "../research-visual-system.css?url";
import vetoLightAppearanceCss from "../veto-light-appearance.css?url";
import vetoChartsObsidianGlassCss from "@/components/charts/veto-charts-obsidian-glass.css?url";
import vetoChartsBalancedThemeCss from "@/components/charts/veto-charts-balanced-theme.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { CloudMemoryHydrator } from "@/components/system/cloud-memory-hydrator";
import { FunnelAnalytics } from "@/components/system/funnel-analytics";
import { PublicNav } from "@/components/public/public-nav";
import { I18nProvider, type Locale } from "@/lib/i18n";
import { chartsProductSite, chartsSeoHead, parseChartsLocale, publicLocale, publicPage, type ChartsUrlLocale } from "@/lib/veto-charts-public-seo";
import { VetoChartsPublicFooter } from "@/components/charts/veto-charts-public-footer";
import { ActiveAssetProvider } from "@/lib/active-asset-context";
import { VetoAppearanceToggle } from "@/components/system/veto-appearance-toggle";
import { VetoChartsGlobalNav } from "@/components/charts/veto-charts-global-nav";
import { installLightContrastGuard } from "@/lib/light-contrast-guard";


function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <div className="veto-kicker">VETO / 404</div>
        <h1 className="veto-display mt-4 text-6xl font-semibold">Outside the decision boundary.</h1>
        <p className="mt-4 text-sm text-muted-foreground">This route does not exist.</p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          Return to VETO
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-lg rounded-2xl border border-neg/20 bg-surface p-6 text-center">
        <div className="veto-kicker text-neg">VETO / SYSTEM FAULT</div>
        <h1 className="mt-3 text-2xl font-semibold">The decision surface failed safely.</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          No trade action was taken. Retry the interface or return to the command surface.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Retry
          </button>
          <a href="/" className="rounded-lg border border-hairline px-4 py-2 text-sm">
            Home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  validateSearch: (search): { lang?: ChartsUrlLocale } => {
    const lang = chartsProductSite ? parseChartsLocale(search["lang"]) : undefined;
    return lang ? { lang } : {};
  },
  ...(chartsProductSite ? { search: { middlewares: [retainSearchParams<{ lang?: ChartsUrlLocale }>(["lang"])] } } : {}),
  head: ({ matches }) => {
    const current = matches.at(-1);
    const isPage = current && current.routeId !== "__root__" && current.status !== "notFound" && current.status !== "error";
    const seo = chartsProductSite ? chartsSeoHead(isPage ? current.pathname : "", current?.search ?? {}) : undefined;
    const chartsLanding = chartsProductSite && isPage && current.pathname === "/";
    const landingLocale = chartsLanding ? parseChartsLocale(current.search["lang"]) ?? "en" : undefined;
    const genesisFont = landingLocale === "en" ? "latin" : landingLocale === "ru" ? "cyrillic" : undefined;
    return {
      scripts: seo?.scripts ?? [],
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { name: "theme-color", content: "#07090b" },
        { title: chartsProductSite?"VETO Intelligence — Trading Intelligence & Execution":"VETO — Decision Intelligence, Risk & Execution for Digital Assets" },
        {
          name: "description",
          content:
            "VETO combines live market intelligence, regime and portfolio risk, a pre-trade decision firewall, controlled execution, decision memory and outcome learning.",
        },
        { name: "author", content: "VETO" },
        { property: "og:title", content: chartsProductSite?"VETO Intelligence — Trading Intelligence & Execution":"VETO — The Decision Command for Digital Assets" },
        {
          property: "og:description",
          content:
            "See the market, govern capital, execute under control and learn from every measured outcome.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(seo?.meta ?? []),
        ...(import.meta.env["VITE_VETO_GENESIS_PREVIEW"] === "true"
          ? [{ name: "robots", content: "noindex, nofollow" }] : []),
      ],
      links: [
        ...(chartsProductSite ? [{rel:"manifest",href:"/veto.webmanifest"},{rel:"apple-touch-icon",href:"/veto-icons/apple-touch-icon.png"}] : []),
        ...(genesisFont ? [{ rel: "preload", as: "font", type: "font/woff2",
          href: "/assets/genesis/manrope-" + genesisFont + ".woff2", crossOrigin: "anonymous" as const }] : []),
        { rel: "stylesheet", href: appCss },
        // Genesis III supplies its own dark palette, grids and touch rules.
        ...(genesisFont ? [] : [
          ...(chartsLanding ? [] : [
            { rel: "stylesheet", href: clientExperienceCss },
            { rel: "stylesheet", href: workspaceModesCss },
            { rel: "stylesheet", href: opsWorkspacesCss },
            { rel: "stylesheet", href: finalClientPolishCss },
            { rel: "stylesheet", href: decisionExperienceCss },
          ]),
          { rel: "stylesheet", href: vetoRedThemeCss },
          // The Charts homepage uses its own scenes and chart presentation.
          // Terminal, private workspaces and Intelligence keep their CSS order.
          ...(chartsLanding ? [] : [
            { rel: "stylesheet", href: institutionalWorkstationCss },
            { rel: "stylesheet", href: vetoCommandPolishCss },
            { rel: "stylesheet", href: researchVisualSystemCss },
            { rel: "stylesheet", href: researchPremiumCss },
          ]),
          // High-specificity appearance tokens load after legacy skins, while
          // design-system + responsive CSS keep their established final positions.
          { rel: "stylesheet", href: vetoLightAppearanceCss },
          { rel: "stylesheet", href: vetoDesignSystemCss },
          // Scoped product glass; institutional Decision Command never receives this sheet.
          ...(chartsProductSite ? [{ rel: "stylesheet", href: vetoChartsObsidianGlassCss }] : []),
          ...(chartsProductSite ? [{ rel: "stylesheet", href: vetoChartsBalancedThemeCss }] : []),
          // Touch, safe-area and small-screen constraints must remain last.
          { rel: "stylesheet", href: responsiveSafetyCss },
        ]),
        { rel: "icon", href: "/veto-mark.svg", type: "image/svg+xml" },
        { rel: "shortcut icon", href: "/veto-mark.svg", type: "image/svg+xml" },
        ...(seo?.links ?? []),
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function useUrlLocale() {
  return useRouterState({ select: ({ location }) =>
    chartsProductSite && (publicPage(location.pathname) || location.search.lang)
      ? (parseChartsLocale(location.search.lang) === "hy"
          ? publicLocale(location.pathname, "hy") === "hy" ? "hy" : undefined
          : parseChartsLocale(location.search.lang))
      : undefined,
  });
}

function RootShell({ children }: { children: ReactNode }) {
  const urlLocale = useUrlLocale();
  return (
    <html lang={urlLocale ?? "en"} dir={urlLocale === "ar" ? "rtl" : "ltr"} data-veto-charts-glass={chartsProductSite ? "true" : undefined} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try { const pref=localStorage.getItem("veto-intelligence-appearance"); document.documentElement.dataset.vetoAppearance = pref==="light" || (pref==="system" && matchMedia("(prefers-color-scheme: light)").matches) ? "light" : "dark"; } catch { document.documentElement.dataset.vetoAppearance = "dark"; }` }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const urlLocale = useUrlLocale();
  const router = useRouter();
  const publicSurface = chartsProductSite && publicPage(pathname);
  const landing = pathname === "/";
  const genesis = chartsProductSite && landing && (!urlLocale || urlLocale === "ru" || urlLocale === "en");
  const telegramSurface = /^\/telegram\/?$/.test(pathname);
  function changeUrlLocale(locale: Locale) {
    if (!chartsProductSite) return;
    const current = router.history.location;
    const search = new URLSearchParams(current.search);
    if (locale !== "en") search.set("lang", locale);
    else search.delete("lang");
    const query = search.toString();
    const nextHref = current.pathname + (query ? "?" + query : "") + current.hash;
    if (nextHref !== current.href) router.history.replace(nextHref, { ...current.state, vetoPlatformMenu: false });
  }
  useEffect(() => installLightContrastGuard("data-veto-appearance"), []);
  if (telegramSurface) return <Outlet />;
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider urlLocale={urlLocale === "hy" ? "en" : urlLocale} documentLocale={urlLocale}
        onLocaleChange={chartsProductSite ? changeUrlLocale : undefined}>
        <ActiveAssetProvider><ResearchSessionProvider>
        {!chartsProductSite&&pathname!=="/eye"?<CloudMemoryHydrator/>:null}
        {!chartsProductSite&&<FunnelAnalytics />}
        {landing&&!chartsProductSite ? (
          <div className="landing-public-nav-wrap">
            <PublicNav />
          </div>
        ) : null}
        {chartsProductSite && !genesis?<VetoChartsGlobalNav/>:null}
        <Outlet />
        {publicSurface && !genesis && pathname !== "/veto-charts" ? <VetoChartsPublicFooter/> : null}
        {!chartsProductSite?<div className="veto-appearance-fallback"><VetoAppearanceToggle /></div>:null}
        <Toaster position="bottom-right" />
        </ResearchSessionProvider></ActiveAssetProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
