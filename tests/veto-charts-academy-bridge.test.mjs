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
  assert.ok(experience.includes('data-v74-auto-trade-entry'),"Paper Bot action must remain");
  const nav=read("src/components/public/public-nav.tsx");
  assert.ok(nav.includes('VITE_CHARTS_REVIEW'),"standalone nav requires isolated product links");
  assert.ok(nav.includes('to="/academy/book"'),"book is navigable");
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
