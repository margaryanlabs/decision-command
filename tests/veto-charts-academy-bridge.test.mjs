import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read = p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("Charts standalone mounts real, lazily imported Academy pages",()=>{
  const app=read("review/charts/main.tsx");
  for(const [route,component] of [
    ["/academy","AcademyHome"],["/academy/book","AcademyBook"],
    ["/academy/foundation","AcademyFoundation"],
    ["/academy/professional","AcademyProfessional"],
    ["/academy/quantitative","AcademyQuantitative"],
  ]){
    assert.ok(app.includes('path:"'+route+'"'),"missing "+route);
    assert.ok(app.includes("component:"+component),"missing "+component);
  }
  assert.ok(app.includes('lazy(() => import("@/routes/academy")'),"Academy must not be loaded with the first chart");
  assert.ok(!app.includes('import { Academy } from '),"do not eagerly import education");
});

test("direct refresh paths exist in Render static preview",()=>{
  const prep=read("scripts/prepare-charts-render-preview.mjs");
  for(const p of ["academy","academy/book","academy/foundation","academy/professional","academy/quantitative"])
    assert.ok(prep.includes('"'+p+'"'),"missing static deep-link "+p);
  const vite=read("review/charts/vite.config.ts");
  assert.ok(vite.includes("tailwindcss()"),"Academy utilities must compile in the isolated preview");
  const css=read("review/charts/academy-tailwind.css");
  assert.ok(!css.includes("tailwindcss/preflight"),"do not override the chart's global reset");
});

test("Charts navigation opens Academy without touching bot or Intelligence authority",()=>{
  const experience=read("src/components/charts/veto-charts-experience.tsx");
  assert.ok(experience.includes('to="/academy" className="v18-academy-entry"'));
  assert.ok(experience.includes('<span>ACADEMY</span>'));
  const academyEntry=experience.match(/<Link to="\/academy" className="v18-academy-entry"[\s\S]*?<\/Link>/)?.[0];
  assert.ok(academyEntry,"Academy route must remain a navigation link");
  assert.doesNotMatch(academyEntry,/onClick|setAutoTradeOpen|setPaperReview|SynapseEntry|mode=live/);
  assert.match(experience,/\{designActive&&<details className="vcd-paper-workspace"[\s\S]*?\{memberExperienceEnabled&&<button type="button" className="vcd-section-action" onClick=\{\(\)=>\{setPaperReview\(null\);setFocusedPaperRunId\(null\);setAutoTradeOpen\(true\);\}\}>Paper Bot/,"Paper Bot action must remain in its separate member workspace");
  assert.match(experience,/\{memberExperienceEnabled && autoTradeOpen && !researchOnlySelected && <div id="v74-auto-trade-native" data-v74-native-host>[\s\S]*?<VetoPrivateAutoTrade/,"Paper Bot native host retains its separate guard");
  const nav=read("src/components/public/public-nav.tsx");
  assert.ok(nav.includes('VITE_CHARTS_REVIEW'),"standalone nav requires isolated product links");
  assert.ok(nav.includes('to="/academy/book"'),"book is navigable");
  assert.ok(nav.includes('href="/account?view=bots"'),"Academy nav retains separate account Paper Bot route");
});

test("Academy preserves original source and new editorial manuscript ownership",()=>{
  const library=read("src/lib/academy-manuscripts.ts");
  const reader=read("src/routes/academy.book.tsx");
  const progress=read("src/lib/academy-reading-progress.ts");
  for(const id of ["00","34","35"]) assert.ok(library.includes('id:"'+id+'"'));
  assert.ok(reader.includes('useState<ChapterId>("00")'),"new readers start at prologue");
  assert.ok(reader.includes("part11:"));
  assert.ok(progress.includes("3[0-3]"),"old chapter IDs remain");
  assert.ok(progress.includes("3[45]"),"new chapter IDs are persisted");
  const academy=read("src/routes/academy.tsx");
  assert.ok(academy.includes("!standalone"),"do not expose Intelligence-only lab links on Charts");
});

test("V141 Academy learning path and reader settings remain isolated from Charts execution",()=>{
  const academy=read("src/routes/academy.tsx");
  const desk=read("src/components/academy/academy-learning-desk.tsx");
  const reader=read("src/routes/academy.book.tsx");
  const css=read("src/components/academy/academy-reader-premium.css");
  assert.ok(academy.includes("<AcademyLearningDesk language={language} completedLabs={completedLabs} />"),"Academy desk visible");
  for(const marker of ["veto-academy-last-chapter","getFoundationMilestones","getCompletedChapters","getReaderProgress"])
    assert.ok(desk.includes(marker),"missing source-grounded progress: "+marker);
  for(const marker of ["toggleBookmark","data-reading-theme","data-reading-scale","matchingChapters","veto-reader-rule","veto-reader-paragraph","veto-reader-control"])
    assert.ok(reader.includes(marker),"missing reader UX: "+marker);
  assert.ok(css.includes('data-reading-theme="paper"'),"reader paper mode is scoped");
  assert.ok(!desk.includes("fetch(")&&!desk.includes("supabase"),"reader desk does not access remote accounts");
  assert.ok(!reader.includes("dangerouslySetInnerHTML"),"manuscripts must not execute HTML");
});

test("V141 bookmarks and preferences validate input and fail closed on broken browser storage",async()=>{
  const { getReadingPreferences, saveReadingPreferences, getBookmarkedChapters, toggleBookmarkedChapter,
    READER_PREFERENCES_KEY, READER_BOOKMARKS_KEY } = await import("../src/lib/academy-reader-preferences.ts");
  const memory=new Map();
  const storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)};
  assert.deepEqual(getReadingPreferences(storage),{theme:"night",scale:"regular",measure:"focused"});
  saveReadingPreferences(storage,{theme:"paper",scale:"extra",measure:"wide"});
  assert.deepEqual(getReadingPreferences(storage),{theme:"paper",scale:"extra",measure:"wide"});
  memory.set(READER_PREFERENCES_KEY,'{not-json');
  assert.deepEqual(getReadingPreferences(storage),{theme:"night",scale:"regular",measure:"focused"});
  assert.deepEqual(toggleBookmarkedChapter(storage,"34"),["34"]);
  assert.deepEqual(toggleBookmarkedChapter(storage,"00"),["00","34"]);
  assert.deepEqual(toggleBookmarkedChapter(storage,"34"),["00"]);
  assert.deepEqual(toggleBookmarkedChapter(storage,"99"),["00"],"invalid chapter cannot be saved");
  memory.set(READER_BOOKMARKS_KEY,JSON.stringify(["00","01","99","00",null,{}]));
  assert.deepEqual(getBookmarkedChapters(storage),["00","01"]);
  const broken={getItem:()=>{throw Error("blocked");},setItem:()=>{throw Error("blocked");}};
  assert.deepEqual(getBookmarkedChapters(broken),[]);
  assert.deepEqual(getReadingPreferences(broken),{theme:"night",scale:"regular",measure:"focused"});
});

test("V142 mobile Academy shows one lab at a time while desktop retains all nine",()=>{
  const page=read("src/routes/academy.tsx");
  const css=read("src/components/academy/academy-mobile-labs.css");
  for(const id of ["reality-lab","money-lab","bond-lab","crypto-lab","execution-lab","strategy-lab","monte-carlo-lab","behavior-lab","research-lab"]){
    assert.ok(page.includes('activeMobileLab==="'+id+'"'),"mobile lab selector missing "+id);
  }
  assert.ok(page.includes('window.addEventListener("hashchange",syncFromHash)'),"deep linked labs must be selectable");
  assert.ok(page.includes('document.getElementById(activeMobileLab)?.scrollIntoView'),"hash navigation must scroll visible lab");
  assert.ok(page.includes('"hidden md:block"'),"unselected labs must remain visible on desktop");
  assert.ok(page.includes('aria-current={activeMobileLab===id?"location":undefined}'),"selected lab is accessible");
  assert.ok(css.includes(".veto-academy-theme-page .veto-charts-academy-nav__inner"),"mobile nav scoped to Academy");
  assert.ok(css.includes(".veto-academy-lab-nav"),"lab tab styling must be scoped");
  assert.ok(!css.includes("body{"),"must not change Charts terminal global CSS");
});

test("V142 Academy learning labs use restrained burgundy, not bright historic orange-red",()=>{
  for(const lab of ["risk","money","bond","crypto","execution","strategy","monte-carlo","behavior","research"]){
    const src=read("src/components/academy/"+lab+"-lab.tsx");
    assert.ok(!src.includes("#ff553d")&&!src.includes("#ff6652")&&!src.includes("#ff6753")&&!src.includes("#ff7764"),"bright accent still present in "+lab);
    assert.ok(src.includes("#a95270")||src.includes("#d58fa5"),"new accent not applied to "+lab);
  }
  const research=read("src/components/academy/research-lab.tsx");
  assert.ok(research.includes("min-[480px]:grid-cols-3"),"fold metrics must be readable on narrow phones");
  assert.ok(research.includes("bg-[#cb92a5]"),"primary education fetch action needs accessible, restrained contrast");
});

test("V143 Academy replaces walls of text with concise accessible lab explanations",()=>{
  const guide=read("src/components/academy/academy-lab-guide.tsx");
  const css=read("src/components/academy/academy-lab-guide.css");
  for(const lab of ["risk","money","bond","crypto","execution","strategy","monte","behavior","research"]){
    assert.ok(guide.includes(lab+':{'),"missing multilingual guide for "+lab);
    const filename=lab==="monte"?"monte-carlo":lab;
    const src=read("src/components/academy/"+filename+"-lab.tsx");
    assert.ok(src.includes('lab="'+lab+'" language={language}'),"not rendering plain language guide: "+filename);
    assert.ok(src.includes("<AcademyLabMore"),"extended methods and limitations must remain accessible: "+filename);
  }
  for(const lang of ["ru","en","hy"])assert.ok(guide.includes(lang+':{'),"missing "+lang+" guide");
  assert.ok(guide.includes("Educational model · not a trading signal"),"model must not imply verified trade signals");
  assert.ok(guide.includes("<details"),"technical context requires explicit disclosure");
  assert.ok(guide.includes("text>{")===false,"do not inject unescaped HTML");
  assert.ok(css.includes("veto-academy-theme-page"),"no global chart styling");
  assert.ok(!css.includes("body{"),"no global style reset");
});

test("V143 Research Lab keeps source caveats and research receipts but collapses fold cards",()=>{
  const research=read("src/components/academy/research-lab.tsx");
  assert.ok(research.includes("veto-academy-research-folds"),"detailed folds accessible on demand");
  assert.ok(research.includes("<summary>"),"native keyboard-accessible disclosure");
  for(const source of ["t.marketDisclaimer","t.capsuleWarning","t.reason","t.caveat"])
    assert.ok(research.includes("text={"+source+"}"),"cannot lose essential research context: "+source);
  for(const action of ["fetchBinanceAcademyHistory","fetchAcademyPublicHistory","createResearchCapsule","validateResearchCapsule","r.folds.map"])
    assert.ok(research.includes(action),"must retain source provenance and verifiable math "+action);
});

test("V144 guided practice connects all nine labs without touching Charts engine",()=>{
  const page=read("src/routes/academy.tsx");
  const checkpoint=read("src/components/academy/academy-lab-checkpoint.tsx");
  const desk=read("src/components/academy/academy-learning-desk.tsx");
  for(const id of ["reality-lab","money-lab","bond-lab","crypto-lab","execution-lab","strategy-lab","monte-carlo-lab","behavior-lab","research-lab"]){
    assert.ok(page.includes('labId="'+id+'"'),"missing lab checkpoint "+id);
    assert.ok(page.includes('completedLabs.includes("'+id+'")'),"milestones must follow lab IDs");
  }
  assert.ok(page.includes("getAcademyLabMilestones"),"must restore persisted practice state");
  assert.ok(page.includes("saveAcademyLabMilestones"),"must save device-local practice state");
  assert.ok(page.includes('onNavigate={setActiveMobileLab}'),"next-lab link must select hidden mobile lab");
  assert.ok(checkpoint.includes('aria-pressed={completed}'),"milestone must expose pressed state");
  assert.ok(checkpoint.includes('href={"#"+nextLabId}'),"preserve deep link navigation");
  assert.ok(checkpoint.includes("not proof of competence"),"no implied accreditation");
  assert.ok(desk.includes("nextUnexploredAcademyLab(completedLabs)"),"desk must resume the next unvisited lab");
  assert.ok(desk.includes("aria-valuenow={completedLabs.length}"),"progress must reflect explored count");
});

test("V148 lab milestones unify languages, migrate old per-language data and survive blocked storage",async()=>{
  const {ACADEMY_LAB_IDS,ACADEMY_LAB_MILESTONES_PREFIX,ACADEMY_LAB_UNIFIED_KEY,getAcademyLabMilestones,
    saveAcademyLabMilestones,toggleAcademyLabMilestone,nextUnexploredAcademyLab} =
    await import("../src/lib/academy-lab-milestones.ts");
  assert.equal(ACADEMY_LAB_IDS.length,9);
  const values=new Map();
  const store={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  assert.deepEqual(getAcademyLabMilestones(store,"ru"),[]);
  assert.equal(nextUnexploredAcademyLab([]),"reality-lab");
  assert.deepEqual(toggleAcademyLabMilestone([],"reality-lab"),["reality-lab"]);
  assert.deepEqual(toggleAcademyLabMilestone(["reality-lab"],"reality-lab"),[]);
  assert.deepEqual(toggleAcademyLabMilestone([],"fake-lab"),[]);
  values.set(ACADEMY_LAB_MILESTONES_PREFIX+"ru",JSON.stringify(["reality-lab","invalid"]));
  values.set(ACADEMY_LAB_MILESTONES_PREFIX+"en",JSON.stringify(["research-lab"]));
  values.set(ACADEMY_LAB_MILESTONES_PREFIX+"hy","{broken");
  assert.deepEqual(getAcademyLabMilestones(store,"hy"),["reality-lab","research-lab"],"merge valid legacy data across languages");
  assert.deepEqual(saveAcademyLabMilestones(store,"ru",["research-lab","fake-lab","research-lab","reality-lab"]),["reality-lab","research-lab"]);
  assert.deepEqual(getAcademyLabMilestones(store,"ru"),["reality-lab","research-lab"]);
  assert.deepEqual(getAcademyLabMilestones(store,"en"),["reality-lab","research-lab"],"same practice across translations");
  assert.equal(nextUnexploredAcademyLab(["reality-lab"]),"money-lab");
  assert.equal(nextUnexploredAcademyLab(ACADEMY_LAB_IDS),null);
  saveAcademyLabMilestones(store,"en",[]);
  assert.deepEqual(getAcademyLabMilestones(store,"ru"),[],"explicit unmark-all cannot resurrect legacy data");
  values.set(ACADEMY_LAB_UNIFIED_KEY,"{broken");
  assert.deepEqual(getAcademyLabMilestones(store,"ru"),[],"broken canonical data fails closed");
  const blocked={getItem:()=>{throw Error("blocked");},setItem:()=>{throw Error("blocked");}};
  assert.deepEqual(getAcademyLabMilestones(blocked,"ru"),[]);
  assert.deepEqual(saveAcademyLabMilestones(blocked,"ru",["reality-lab"]),["reality-lab"]);
});

test("V144 risk and research interpretations use real computed values and preserve safety bounds",()=>{
  const meaning=read("src/components/academy/academy-result-meaning.tsx");
  const risk=read("src/components/academy/risk-lab.tsx");
  const research=read("src/components/academy/research-lab.tsx");
  assert.ok(risk.includes("AcademyRiskMeaning"));
  assert.ok(risk.includes("remainingCapital={result.illustrativeEquityAfter}"));
  assert.ok(risk.includes("requiredMonthlyReturnPct={result.requiredMonthlyReturnPct}"));
  assert.ok(research.includes("AcademyResearchMeaning"));
  assert.ok(research.includes("netReturnPct={r.linkedOosReturnPct}"));
  assert.ok(research.includes("benchmarkReturnPct={r.linkedBenchmarkReturnPct}"));
  assert.ok(research.includes('series.kind==="synthetic"'),"must tell users when data are synthetic");
  assert.ok(meaning.includes("not executed trades")||meaning.includes("not executed"),"should mention no live execution");
  assert.ok(meaning.includes("not a forecast")||meaning.includes("Not a forecast"));
  assert.ok(meaning.includes("unverified"),"never authenticate uploaded CSV without evidence");
  assert.ok(!meaning.includes("dangerouslySetInnerHTML"),"copy must be escaped");
});

test("V148 final Academy mobile/readability release details stay within education routes",()=>{
  const page=read("src/routes/academy.tsx");
  const desk=read("src/components/academy/academy-learning-desk.tsx");
  const css=read("src/components/academy/academy-mobile-labs.css");
  assert.ok(!page.includes("rgba(255,85,61"),"Academy cover must use muted burgundy, never bright orange");
  assert.ok(desk.includes("allLabsExplored?t.labsCompletedCta:t.labsCta"),"9/9 must suggest review, not falsely claim a new lab");
  assert.ok(desk.includes('??"reality-lab"'),"review starts from the first lab");
  assert.ok(css.includes('scroll-margin-top:160px'),"mobile deep-linked lab must clear both sticky navs");
  assert.ok(!css.includes("body{"),"education CSS must not override trading terminal styles");
});
