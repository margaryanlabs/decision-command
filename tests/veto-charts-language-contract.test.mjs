import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("all 16 offered languages are recognized by provider and selection UI", () => {
  const source = read("src/lib/i18n.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"]) {
    assert.match(source, new RegExp(`code: "${code}"`));
  }
  const control = read("src/components/charts/veto-language-switcher.tsx");
  assert.match(control, /LOCALE_OPTIONS\.map/);
  assert.match(control, /aria-label=\{t\("language"\)\}/);
});

test("URL languages survive route changes, and translated SEO is not falsely advertised", () => {
  const seo = read("src/lib/veto-charts-public-seo.ts");
  const root = read("src/routes/__root.tsx");
  assert.match(seo, /isLocale\(locale\)/);
  assert.match(seo, /locale === "hy" \? publicLocale\(url\.pathname, locale\) : locale/);
  assert.match(seo, /noindex, follow/);
  assert.match(root, /retainSearchParams<\{ lang\?: ChartsUrlLocale \}>/);
  assert.match(root, /if \(locale !== "en"\) search\.set\("lang", locale\)/);
  assert.match(root, /urlLocale === "ar" \? "rtl" : "ltr"/);
});

test("the product header, standalone landing, and account use the shared language selector", () => {
  for (const path of [
    "src/components/charts/veto-charts-global-nav.tsx",
    "src/components/charts/veto-charts-v86-landing.tsx",
    "src/components/charts/veto-charts-account.tsx",
  ]) assert.match(read(path), /<VetoLanguageSwitcher/);
});

test("landing hero and calls to action have explicit copy for every offered language", () => {
  const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"]) {
    assert.match(landing, new RegExp(`^  ${code}: \\{`, "m"));
  }
  assert.match(landing, /const t = translations\[locale\]/);
});

test("account offers localized first-fold copy without dropping legacy backup and membership text", () => {
  const account = read("src/components/charts/veto-charts-account.tsx");
  const shell = read("src/lib/veto-account-shell-copy.ts");
  assert.match(shell, /Your research terminal/);
  assert.match(shell, /Ваш аналитический терминал/);
  assert.match(account, /VETO_ACCOUNT_SHELL\[locale\]/);
  assert.match(account, /shell\.workspaceIntro/);
  assert.match(account, /Chart sync/);
  assert.match(account, /Sign in with email to view your membership/);
  assert.match(account, /ADD MARKET/);
});

test("English is the default without a prior explicit locale, independent of browser language", () => {
  const source = read("src/lib/i18n.tsx");
  assert.match(source, /export const DEFAULT_LOCALE: Locale = "en"/);
  assert.match(source, /isLocale\(stored\) \? stored : DEFAULT_LOCALE/);
  assert.doesNotMatch(source, /inferBrowserLocale/);
  assert.match(source, /if \(!urlLocale && preferred !== DEFAULT_LOCALE\) onLocaleChange\?\.\(preferred\)/);
});

test("language picker shows recognizable flags, native names and keyboard-accessible select", () => {
  const dictionary = read("src/lib/i18n.tsx");
  const picker = read("src/components/charts/veto-language-switcher.tsx");
  for (const flag of ["🇬🇧","🇷🇺","🇪🇸","🇩🇪","🇫🇷","🇵🇹","🇹🇷","🇸🇦","🇨🇳","🇯🇵","🇰🇷","🇺🇦","🇮🇳","🇮🇩","🇮🇹","🇻🇳"]) assert.ok(dictionary.includes(flag));
  assert.match(picker, /selected\?\.flag/);
  assert.match(picker, /option\.flag/);
  assert.match(picker, /<select/);
  assert.match(read("src/components/public/public-nav.tsx"), /item\.flag/);
});

test("the terminal no longer forces Russian on the first visit", () => {
  const terminal = read("src/components/charts/veto-charts-experience.tsx");
  assert.doesNotMatch(terminal, /if \(!localStorage\.getItem\("veto-locale"\)\) setLocale\("ru"\)/);
  assert.match(terminal, /<VetoLanguageSwitcher mode="compact" \/>/);
});

test("community and Eye Lite use the same 16-language picker instead of two-way RU/EN toggles", () => {
  for (const path of ["src/components/charts/veto-charts-community.tsx", "src/components/charts/veto-eye-lite.tsx"]) {
    const source = read(path);
    assert.match(source, /<VetoLanguageSwitcher mode="compact" \/>/);
    assert.doesNotMatch(source, /setLocale\(ru\?"en":"ru"\)/);
  }
});

test("explicit language URLs persist for navigation, while Armenian Academy remains scoped", () => {
  const provider = read("src/lib/i18n.tsx");
  assert.match(provider, /if \(!urlLocale \|\| documentLocale === "hy"\) return/);
  assert.match(provider, /localStorage\.setItem\("veto-locale", urlLocale\)/);
});

test("all sixteen languages have complete product-details and evidence sections on the landing", () => {
  const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
  const locales = ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"];
  for (const group of ["detailTranslations", "proofTranslations"]) {
    const start = landing.indexOf("const " + group + ": Record<Locale,");
    const end = landing.indexOf("\n};", start);
    assert.ok(start >= 0 && end > start, group + " must be a typed dictionary");
    const block = landing.slice(start, end);
    for (const locale of locales) {
      assert.match(block, new RegExp("^  " + locale + ": \\{", "m"), group + " is missing " + locale);
    }
  }
  for (const value of [
    "detail.ecosystemTitle", "detail.pricingBody", "detail.renewal", "detail.continueCheckout",
    "proof.marketData", "proof.marketDataBody", "proof.evidenceLab", "proof.riskDisclosure",
  ]) assert.ok(landing.includes(value), "translated UI surface not used: " + value);
});

test("Arabic uses RTL for copy but not for chart axes or native language picker", () => {
  const styles = read("src/components/charts/veto-language-switcher.css");
  assert.match(styles, /html\[dir="rtl"\]\[data-veto-charts-glass="true"\] \.v10-chart-column/);
  assert.match(styles, /direction: ltr/);
  assert.match(styles, /unicode-bidi: isolate/);
});

test("public footer keeps every selected language and uses translated destinations", () => {
  const footer = read("src/components/charts/veto-charts-public-footer.tsx");
  assert.match(footer, /localizedPublicHref\(path, locale\)/);
  assert.match(footer, /<VetoLanguageSwitcher mode="compact" \/>/);
  assert.doesNotMatch(footer, /ru \? "en" : "ru"/);
  assert.match(footer, /\{t\(key\)\}/);
  const provider = read("src/lib/i18n.tsx");
  for (const key of ["chartFooterQuickStart","chartFooterFAQ","chartFooterStatus","chartFooterPrivacy","chartFooterTerms","chartFooterRisk","chartFooterDirectory"])
    assert.ok(provider.includes(key + ": {"));
});

test("account error and notice strings respect document language instead of forcing Russian", () => {
  const account = read("src/components/charts/veto-charts-account.tsx");
  const provider = read("src/lib/i18n.tsx");
  assert.match(account, /translateDocument\("accountAuthFallback"\)/);
  assert.match(account, /translateDocument\("accountWelcome"\)/);
  assert.match(account, /translateDocument\("accountWatchNotFound"\)/);
  assert.match(provider, /export function translateDocument\(key: string\): string/);
  assert.match(provider, /isLocale\(current\) \? current : DEFAULT_LOCALE/);
});

test("landing plan summaries and workspace descriptions exist for all offered languages", () => {
  const source = read("src/components/charts/veto-charts-v86-landing.tsx");
  for (const name of ["landingPlanDescriptions", "landingModuleDescriptions"]) {
    const start = source.indexOf("const " + name + ": Record<Locale,");
    const end = source.indexOf("\n};", start);
    assert.ok(start >= 0 && end > start);
    const block = source.slice(start,end);
    for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"])
      assert.match(block, new RegExp("^  " + code + ": \\[" , "m"), name + " missing " + code);
  }
  assert.match(source, /landingPlanDescriptions\[locale\]\[index\]/);
  assert.match(source, /landingModuleDescriptions\[locale\]\[moduleIndex\]/);
  assert.match(source, /tr\("chartFooterPrivacy"\)/);
});

test("all six landing scenes use localized titles and descriptions for every offered language", () => {
  const copy = read("src/lib/veto-landing-scene-copy.ts");
  const scene = read("src/components/charts/veto-landing-product-scenes.tsx");
  for (const locale of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"]) {
    assert.match(copy, new RegExp("^  " + locale + ": \\{", "m"), "missing " + locale + " scene copy");
  }
  for (const key of ["workflowTitle","workflowBody","helixTitle","helixBody","decisionTitle","decisionBody",
    "riskTitle","riskBody","paperTitle","paperBody","eyeTitle","eyeBody"]) {
    assert.match(copy, new RegExp("    " + key + ":"), "missing copy key " + key);
    assert.ok(scene.includes("story." + key), "scene does not render " + key);
  }
  assert.match(scene, /VETO_LANDING_SCENES\[locale\]/);
  assert.match(scene, /new Intl\.NumberFormat\(locale, \{ style: "currency"/);
});

test("landing scene and recorded chart links keep the selected locale", () => {
  const scenes = read("src/components/charts/veto-landing-product-scenes.tsx");
  const chart = read("src/components/charts/veto-landing-chart-explorer.tsx");
  assert.match(scenes, /href=\{localizedPublicHref\(href, locale\)\}/);
  assert.match(chart, /const \{ locale \} = useI18n\(\)/);
  assert.match(chart, /chartLinkForMarketContext\("BTC"/);
  assert.doesNotMatch(chart, /ru \? "ru" : "en"/);
});

test("HELIX kinetic story copy follows all sixteen languages without altering simulation state", () => {
  const dictionary = read("src/lib/veto-landing-scene-copy.ts");
  const view = read("src/components/charts/veto-helix-kinetic-story.tsx");
  const start = dictionary.indexOf("export const VETO_HELIX_MOTION: Record<Locale,");
  assert.ok(start >= 0, "missing typed motion dictionary");
  const part = dictionary.slice(start);
  for (const locale of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"]) {
    assert.match(part, new RegExp("^  " + locale + ": \\{", "m"), "missing HELIX motion copy " + locale);
  }
  for (const key of ["introKicker","introTitle","introBody","diagramLabel","replay","stages",
    "passed","shock","passResult","blockedResult","caveat"]) {
    assert.ok(part.includes(key + ":"));
    assert.ok(view.includes("motionText." + key));
  }
  assert.match(view, /const motionText = VETO_HELIX_MOTION\[locale\]/);
  assert.match(view, /key=\{lang\+"-"\+stage\} lang=\{lang\}/);
  assert.match(view, /const blocked=scenario==="shock"/);
});

test("Eye Lite shell offers 16-language market/map navigation while preserving live-source calculations", () => {
  const dict = read("src/lib/veto-eye-lite-copy.ts");
  const view = read("src/components/charts/veto-eye-lite.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"])
    assert.match(dict, new RegExp("^  " + code + ": \\{", "m"));
  for (const key of ["skip","kicker","description","sources","back","market","impact","news","map",
    "loading","load","mapGuide","mapInfo","openTerminal","account"]) assert.ok(view.includes("eye."+key), key);
  assert.match(view, /useEyeLiteMarketReport\(selectedMarket\)/);
  assert.match(view, /useVetoEyeLiveContext\(\)/);
});

test("Community discovery interface offers 16-language introductions, navigation and preview safety text", () => {
  const dict = read("src/lib/veto-community-shell-copy.ts");
  const view = read("src/components/charts/veto-charts-community.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"])
    assert.match(dict, new RegExp("^  " + code + ": \\{", "m"));
  for (const key of ["intro","preview","previewCompact","previewText","newIdea",
    "search","sidebarTop","yourSpace","saved","profile","feedTitle","feedSub","curated"])
    assert.ok(view.includes("shell."+key), key);
  assert.match(view, /shell\[key\]/);
  assert.match(view, /useChartsCommunity\(language\)/);
});

test("every terminal shell language provides translated active header, Paper Workspace and replay controls", () => {
  const dictionary = read("src/lib/veto-terminal-shell-copy.ts");
  const terminal = read("src/components/charts/veto-charts-experience.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"])
    assert.match(dictionary, new RegExp("^  " + code + ": \\{", "m"));
  for (const key of ["academyTitle","paperWorkspace","quickNav","search","switchLight","switchDark",
    "researchTools","inspector","accessAccount","linkedMarket","linkedMarketFailed","historicalReplay","backToLive"])
    assert.ok(terminal.includes("labels." + key), key);
  assert.match(terminal, /VETO_TERMINAL_SHELL\[locale\]/);
  // The approved Renaissance public freeze removes old community/bots routes, not their stored translations.
  for (const key of ["openCommunity","openBots","shareIdea"]) assert.ok(!terminal.includes("labels."+key), key);
  assert.doesNotMatch(terminal, /(?:to|href)="\/(?:community|charts-bots|invest|portfolio|sculpt)(?:[/?"])/);
  assert.doesNotMatch(terminal, /localizedPublicHref\(`\/community\?compose=/);
  assert.match(terminal, /<summary>\{labels\.paperWorkspace\}<\/summary>/);
  assert.match(terminal, /memberExperienceEnabled && autoTradeOpen && !researchOnlySelected/);
  const shellRows=dictionary.slice(dictionary.indexOf("export const VETO_TERMINAL_SHELL:" )).split("\n};")[0];
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"]) {
    const row=shellRows.split("\n").find(line=>line.startsWith("  "+code+": {"));
    assert.ok(row&&/paperWorkspace: "[^"]+"/.test(row),code+" paperWorkspace");
  }
  assert.match(terminal, /translate\("chartNavAccount"\)/);
});

test("account navigation and email sign-in use all sixteen locales without changing OTP gates", () => {
  const sections = read("src/lib/veto-account-shell-copy.ts");
  const auth = read("src/lib/veto-account-auth-copy.ts");
  const account = read("src/components/charts/veto-charts-account.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"]) {
    assert.match(sections, new RegExp("^  " + code + ": \\{", "m"));
    assert.match(auth, new RegExp("^  " + code + ": \\{", "m"));
  }
  for (const key of ["overview","bots","portfolio","exchange","journal","risk","membership",
    "watch","watchlist","quant","cloud","profile"]) assert.match(sections, new RegExp("    " + key + ": string;"));
  assert.match(account, /VETO_ACCOUNT_SHELL\[locale\]/);
  assert.match(account, /ACCOUNT_AUTH_COPY\[locale\]/);
  assert.match(account, /shell\.sections\[id\]/);
  assert.match(account, /auth\.verifyCode/);
  assert.match(account, /auth\.codeGuide/);
  assert.match(account, /isValidVetoEmailOtp\(code\.trim\(\)\)/);
  assert.match(account, /verifiedChartsOAuthRedirect\(oauthOrigin\)/);
});

test("sign-in and Telegram diagnostic messages are localized for all sixteen languages", () => {
  const dict = read("src/lib/veto-account-auth-copy.ts");
  const account = read("src/components/charts/veto-charts-account.tsx");
  const block = dict.slice(dict.indexOf("const ACCOUNT_AUTH_ERRORS: Record<Locale,"));
  assert.ok(block.startsWith("const ACCOUNT_AUTH_ERRORS"));
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"])
    assert.match(block, new RegExp("^  " + code + ": \\{", "m"));
  for (const key of ["requestFailed","emailRestricted","rateLimited","otpExpired",
    "telegramNotLinked","telegramOrigin","telegramInvalid","telegramRetry","telegramExpired"]) {
    assert.ok(block.includes(key + ": "));
    assert.ok(account.includes('accountAuthError("' + key + '")'));
  }
  assert.match(dict, /const locale: Locale = isLocale\(current\) \? current : "en"/);
  assert.match(account, /client\.auth\.verifyOtp\(/);
  assert.match(account, /verifiedChartsOAuthRedirect\(oauthOrigin\)/);
});

test("chart drawing controls, per-object actions and layers are available in every language", () => {
  const dictionary = read("src/lib/veto-terminal-shell-copy.ts");
  const chart = read("src/components/charts/veto-charts-experience.tsx");
  const marker = dictionary.indexOf("export const VETO_DRAWING_COPY: Record<Locale,");
  assert.ok(marker >= 0);
  const block = dictionary.slice(marker);
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"])
    assert.match(block, new RegExp("^  " + code + ": \\{", "m"));
  for (const key of ["selectPan","manualLevel","manualTrend","moreTools","moreDrawings","snapOhlc","snap",
    "undo","redo","myDrawings","empty","edit","anchors","duplicate","hide","show","lock","unlock","delete","layers","forensic"])
    assert.ok(chart.includes("drawingsText." + key), "missing UI label: " + key);
  assert.match(chart, /VETO_DRAWING_COPY\[locale\]/);
  assert.match(chart, /commitDrawingHistory\(/);
});

test("all nine drawing kinds use the selected locale without mutating their stored kind IDs", () => {
  const labels = read("src/lib/veto-terminal-shell-copy.ts");
  const terminal = read("src/components/charts/veto-charts-experience.tsx");
  const start = labels.indexOf("export const VETO_DRAWING_KIND_LABELS:");
  assert.ok(start >= 0);
  const block = labels.slice(start);
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"]) {
    assert.match(block, new RegExp("^  " + code + ": \\{", "m"));
  }
  for (const kind of ["horizontal","trendline","vertical","horizontal-ray","ray","extended","rectangle","price-range","fibonacci"])
    assert.ok(block.includes('"' + kind + '":'), kind);
  assert.match(terminal, /kindLabels\[kind as DrawingKind\]/);
  assert.match(terminal, /kindLabels\[drawing\.kind\]/);
  assert.match(terminal, /isDrawingKind\(value\)/);
});

test("Account Watch Center is localized while retaining device-only non-live safety statements", () => {
  const dict = read("src/lib/veto-watch-center-copy.ts");
  const view = read("src/components/charts/veto-charts-v127-watch-center.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"])
    assert.match(dict, new RegExp("^  " + code + ": \\{", "m"));
  for (const key of ["title","description","openTerminal","warningLead","warningBody","loading",
    "blocked","blockedDetail","total","watching","confirmed","gaps","emptyTitle","emptyBody",
    "goChart","above","below","statusWatching","statusConfirmed","statusGap","created",
    "confirmations","lastConfirmed","review","unavailable","footnote"])
    assert.ok(view.includes("copy." + key), key);
  assert.match(view, /WATCH_CENTER_COPY\[locale\]/);
  assert.match(view, /readWatchArchive\(window.localStorage/);
  assert.match(view, /localizedPublicHref\(url,locale\)/);
  assert.match(view, /new Intl\.NumberFormat\(locale/);
  assert.match(view, /new Date\(n\)\.toLocaleString\(locale/);
});

test("Decision Surface translates condition and safety labels without changing OHLCV proof or watch controls", () => {
  const dict = read("src/lib/veto-decision-surface-copy.ts");
  const view = read("src/components/charts/veto-charts-v125-decision-surface.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"])
    assert.match(dict, new RegExp("^  " + code + ": \\{", "m"));
  for (const key of ["up","down","range","historical","replay","noBars","above","below","noBoundary",
    "fromClose","invalidation","surface","regime","volumeCheck","unusual","noFlag","wideLow",
    "ohlcvOnly","need21","watchHint","watchButton","disclaimer"])
    assert.ok(view.includes("copy." + key), key);
  assert.match(view, /buildV125DecisionSurface\(context\)/);
  assert.match(view, /onWatch\(nearest\)/);
  assert.match(view, /formatVetoPrice\(scenario\.invalidation\)/);
});

test("Eye Lite priority board translates relevance without changing original sources or event classification", () => {
  const dict = read("src/lib/veto-eye-trader-copy.ts");
  const view = read("src/components/charts/veto-eye-trader-brief.tsx");
  for (const code of ["en","ru","es","de","fr","pt","tr","ar","zh","ja","ko","uk","hi","id","it","vi"])
    assert.match(dict, new RegExp("^  " + code + ": \\{", "m"));
  for (const key of ["region","context","title","intro","disclosure","events","stale","publications",
    "filter","priority","all","focus","watch","other","official","inspect","why","source",
    "fewer","more","noPriority","noEvents","waiting","showAll","tagNote","marketCheck",
    "selectedAsset","markPrice","change24","vol24","needCloses","volume24","openInterest",
    "snapshotRate","compare","perpetual","how","howBody","topics"])
    assert.ok(view.includes("copy." + key), key);
  assert.match(view, /classifyEyePriority\(x,data\.asOf\|\|Date\.now\(\)\)/);
  assert.match(view, /lang=\{article\.language==="Russian"\?"ru":"en"\}/);
  assert.match(view, /localizedPublicHref\(comparisonHref,locale\)/);
  assert.match(view, /clock\(article\.publishedAt,locale\)/);
  assert.match(view, /article\.url\.startsWith\("https:\/\/"\)/);
});

test("isolated VETO Charts QA starts in English and preserves explicit language deep links", () => {
  const html = read("review/charts/index.html");
  const source = read("review/charts/main.tsx");
  assert.match(html, /<html lang="en"/);
  assert.doesNotMatch(html, /<html lang="ru"/);
  assert.match(source, /const urlLocale=isLocale\(queryLocale\)\?queryLocale:undefined/);
  assert.match(source, /retainSearchParams<\{lang\?:Locale\}>/);
  assert.match(source, /urlLocale=\{urlLocale\}/);
  assert.match(source, /router\.navigate\(\{search: previous=>/);
  assert.doesNotMatch(source, /navigator\.language\.startsWith\("ru"\)/);
});

test("independent Watch, Decision and Eye previews retain the EN or RU fallback without a root provider", () => {
  const provider = read("src/lib/i18n.tsx");
  assert.match(provider, /export function useOptionalI18n\(\)/);
  const watch = read("src/components/charts/veto-charts-v127-watch-center.tsx");
  const decision = read("src/components/charts/veto-charts-v125-decision-surface.tsx");
  const eye = read("src/components/charts/veto-eye-trader-brief.tsx");
  assert.match(watch, /useOptionalI18n\(\)\?\.locale\?\?"en"/);
  for (const panel of [decision, eye])
    assert.match(panel, /useOptionalI18n\(\)\?\.locale\?\?\(ru\?"ru":"en"\)/);
});

test("account deep-link tab and bot-mode changes retain the selected URL language", () => {
  const source = read("src/components/charts/veto-charts-account.tsx");
  assert.match(source, /localizedPublicHref\(accountHref\(next,null,next==="bots"\?botMode:"paper"\),locale\)/);
  assert.match(source, /localizedPublicHref\(accountHref\("bots",null,next\),locale\)/);
  assert.match(source, /window\.addEventListener\("popstate",onPop\)/);
});
