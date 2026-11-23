import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const routes=read("src/routes/index.tsx");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const film=read("src/components/charts/veto-landing-chart-explorer.tsx");
const motion=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const css=read("src/components/charts/veto-hero-immersive-production.css");

test("real Charts product homepage receives the new immersive hero",()=>{
  assert.match(routes,/VITE_VETO_CHARTS_PRODUCT_SITE/);
  assert.match(routes,/<VetoChartsLanding\/>/);
  assert.match(landing,/vl-hero vl-immersive-hero/);
  assert.match(landing,/veto-hero-immersive-production\.css/);
  assert.match(landing,/<VetoLandingChartExplorer ru=\{ru\}\/>/);
});

test("existing recorded closed-market case remains the only cinematic source",()=>{
  assert.match(film,/LANDING_BTC_ARCHIVE/);
  assert.match(film,/data-landing-chart-source="archive"/);
  assert.match(film,/VetoV87MotionChart/);
  assert.match(motion,/archiveCase = snapshot\?\.kind === "archive"/);
  assert.match(motion,/landingFilm\s*\?\s*visibleCount<27/);
});

test("pointer hold is limited to landing film and does not affect trading controls",()=>{
  assert.match(motion,/if\(!landingFilm\|\|!filmHolding\|\|reducedMotion/);
  assert.match(motion,/setFilmInteracted\(true\)/);
  assert.match(motion,/onPointerDown=\{event=>\{if\(landingFilm/);
  assert.match(motion,/onPointerCancel=\{endFilmTouch\}/);
  assert.match(motion,/onPointerUp=\{endFilmTouch\}/);
  assert.match(motion,/window\.addEventListener\("pointerup",stop\)/);
  assert.match(motion,/landingFilm&&<div className="vl-hero-touch-guide"/);
});

test("frameless typography and market scene keep brand and mobile access",()=>{
  assert.match(css,/\.vl-hero\.vl-immersive-hero/);
  assert.match(css,/\.vl-market-film \.vc87-terminal/);
  assert.match(css,/border:0;/);
  assert.match(css,/#0A0A0C/);
  assert.match(css,/#681A2B/);
  assert.match(css,/#F5F5F6/);
  assert.match(css,/touch-action:pan-y/);
  assert.match(css,/@media \(max-width:700px\)/);
  assert.match(css,/@media \(max-width:360px\)/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
