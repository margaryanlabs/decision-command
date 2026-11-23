import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LANDING_BTC_ARCHIVE, LANDING_BTC_WAIT_CASE } from "../src/domain/veto-landing-btc-archive.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const explorer = read("src/components/charts/veto-landing-chart-explorer.tsx");
const chart = read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
const css = read("src/components/charts/veto-landing-film.css");

test("landing film uses an authentic, deterministic historical WAIT case", () => {
  assert.ok(LANDING_BTC_ARCHIVE);
  assert.ok(LANDING_BTC_WAIT_CASE);
  assert.equal(LANDING_BTC_ARCHIVE.kind, "archive");
  assert.equal(LANDING_BTC_ARCHIVE.market, "BTC");
  assert.equal(LANDING_BTC_ARCHIVE.frame, "4H");
  assert.equal(LANDING_BTC_ARCHIVE.rows.at(-1).close, 81_579);
  assert.deepEqual(LANDING_BTC_WAIT_CASE.closes.map(row => row.close), [81_303, 80_535, 81_579]);
  assert.match(explorer, /snapshot=\{LANDING_BTC_ARCHIVE\}/);
  assert.match(explorer, /data-landing-chart-source="archive"/);
  assert.doesNotMatch(explorer, /fetchCandles|Date\.now\(|Math\.random\(/);
});

test("no cheap technical mode controls or visible video transport on the landing", () => {
  for (const unwanted of [
    "BTC 4H replay", "Market candles", "Clean / Smart / Pro",
    "vl-toolbar", "vl-market-filters", "Refresh", "Play", "Pause",
  ]) assert.ok(!explorer.includes(unwanted), "unexpected landing control: " + unwanted);
  assert.match(explorer, /landingFilm/);
  assert.match(chart, /\{landingFilm\?<div className="vl-film-summary"/);
  assert.match(chart, /\{!landingFilm&&<button type="button" className="vc93-expand"/);
  assert.match(chart, /\{archiveCase&&!landingFilm&&playing&&activeBar/);
  assert.match(chart, /\{reading&&visibleCount>0&&!landingFilm/);
  assert.match(chart, /\{snapshot&&!landingFilm&&<div className="vl-market-mode-markers"/);
});

test("film autoplay is visibility-aware, loops only in view, and respects reduced motion", () => {
  assert.match(chart, /landingFilm \? \(caseClose >= 0 \? 1250 : 480\)/);
  assert.match(chart, /if\(!landingFilm\|\|reducedMotion\|\|!inView\|\|!pageVisible\|\|visibleCount<total\)return/);
  assert.match(chart, /if\(filmInteracted\)return/);
  assert.match(chart, /window\.setTimeout\(\(\)=>\{/);
  assert.match(chart, /setVisibleCount\(initialArchiveCount\)/);
  assert.match(chart, /window\.clearTimeout\(fade\)/);
  assert.match(chart, /window\.clearTimeout\(rewind\)/);
  assert.match(chart, /IntersectionObserver/);
  assert.match(chart, /document\.visibilityState/);
  assert.match(chart, /media\.matches/);
  assert.match(chart, /visibleCount<27\?"clean":visibleCount<34\?"smart":"pro"/);
});

test("cinematic styles stay scoped to the homepage, responsive and VETO branded", () => {
  assert.match(landing, /import "\.\/veto-landing-film\.css"/);
  assert.match(css, /\.vl-flagship \.vl-chart-explorer\.vl-market-film/);
  assert.match(css, /\.vl-market-film \.vc87-terminal/);
  assert.match(css, /\.vl-film-decision/);
  assert.match(css, /@media \(max-width: 600px\)/);
  assert.match(css, /@media \(max-width: 370px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(css, /purple|#f[0-9a-f]{3,5}|!important\s*\}\s*\/\*/i);
});
