import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LANDING_BTC_ARCHIVE, LANDING_BTC_WAIT_CASE } from "../src/domain/veto-landing-btc-archive.ts";
import { projectLandingSnapshot } from "../src/domain/veto-landing-market.ts";
import { v89ConfirmedDemoPivots } from "../src/domain/veto-charts-v89-hero-scene.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const film = read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const frame = read("src/components/charts/veto-landing-chart-explorer.tsx");
const style = read("src/components/charts/veto-landing-film-v2.css");
const home = read("src/components/charts/veto-charts-v86-landing.tsx");

test("V2 cinematic film preserves recorded-source provenance and never projects future candles", () => {
  assert.ok(LANDING_BTC_WAIT_CASE);
  assert.equal(LANDING_BTC_ARCHIVE.kind, "archive");
  assert.match(frame, /snapshot=\{LANDING_BTC_ARCHIVE\}/);
  const candles = projectLandingSnapshot(LANDING_BTC_ARCHIVE).candles;
  for (let count = 1; count <= candles.length; count++) {
    const pivots = v89ConfirmedDemoPivots(candles, count);
    assert.ok(pivots.every(pivot => pivot.confirmedAt < count));
    const past = candles.slice(0, count);
    assert.ok(pivots.every(pivot => pivot.index < past.length));
  }
  assert.match(film, /pivot\.confirmedAt<visibleCount/);
  assert.match(film, /caseClose>=0 \? \[archiveCase\.support,archiveCase\.resistance\] : filmKnownZones/);
  assert.doesNotMatch(frame, /fetchCandles|Math\.random\(/);
});

test("V2 uses the original brand mark and consolidates historical detail without terminal duplication", () => {
  assert.match(film, /<img src="\/veto-mark\.svg"/);
  assert.match(film, /className="vl-film-compact-market"/);
  assert.match(film, /className="vl-film-main"/);
  assert.match(film, /className="vl-film-source"/);
  assert.match(film, /<details className="vl-film-method">/);
  assert.match(film, /Hyperliquid · BTC perpetual · 4H · 28 Oct 2026/);
  assert.match(film, /not a forecast or trading signal/);
  assert.match(film, /No confirmed entry/);
  assert.doesNotMatch(frame, /BTC 4H replay|Market candles|Refresh/);
  assert.match(home, /veto-landing-film-v2\.css/);
});

test("V2 rewinds with a fade and keeps off-screen/visibility/reduced-motion safeguards", () => {
  assert.match(film, /data-film-rewinding=\{landingFilm\?filmRewinding:undefined\}/);
  assert.match(film, /setFilmRewinding\(true\)/);
  assert.match(film, /setVisibleCount\(initialArchiveCount\)/);
  assert.match(film, /setFilmRewinding\(false\)/);
  assert.match(film, /window\.clearTimeout\(fade\)/);
  assert.match(film, /window\.clearTimeout\(rewind\)/);
  assert.match(film, /!inView\|\|!pageVisible\|\|reducedMotion/);
  assert.match(film, /IntersectionObserver/);
  assert.match(style, /data-film-rewinding="true"/);
  assert.match(style, /prefers-reduced-motion: reduce/);
});

test("V2 uses scoped responsive CSS and does not change terminal chart controls", () => {
  assert.match(style, /\.vl-flagship \.vl-market-film/);
  assert.match(style, /@media \(max-width: 700px\)/);
  assert.match(style, /@media \(max-width: 390px\)/);
  assert.match(style, /@media \(min-width: 701px\) and \(max-width: 1024px\)/);
  assert.match(style, /\.vl-film-track/);
  assert.match(style, /\.vl-film-verdict/);
  assert.match(film, /\{!landingFilm&&<button type="button" className="vc93-expand"/);
  assert.match(film, /\{snapshot&&!landingFilm&&<div className="vl-market-mode-markers"/);
  assert.doesNotMatch(style, /\.v10-workspace|\.v18-terminal|\.vc87-terminal\s*\{/);
});
