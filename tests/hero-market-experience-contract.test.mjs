import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const hero = read("src/components/public/veto-hero-market-experience.tsx");
const styles = read("src/components/public/veto-hero-market-experience.css");
const theatre = read("src/components/public/veto-hero-canvas-theatre.tsx");
const home = read("src/routes/index.tsx");

test("hero replays actual closed contiguous exchange candles and does not invent orders", () => {
  assert.match(hero, /fetchCandles\(symbol,\s*"15m",\s*96\)/);
  assert.match(hero, /observedClosedCandles\(fetched,\s*now\)/);
  assert.match(hero, /verified\.length < MIN_CANDLES/);
  assert.match(hero, /status:\s*"UNAVAILABLE"/);
  assert.match(hero, /not a VETO signal or trade order/);
  assert.match(hero, /movement === null/);
});

test("the homepage retains the original observed decision context as an explicit option", () => {
  assert.match(home, /<VetoHeroMarketExperience \/>/);
  assert.match(home, /heroEvidenceOpen \? <div className="veto-home-hero__legacy"><PublicMarketPulse \/><\/div>/);
  assert.match(home, /aria-expanded=\{heroEvidenceOpen\}/);
});

test("pointer, keyboard and touch interactions can reveal, stop and reset the real replay", () => {
  assert.match(hero, /onPointerDown=/);
  assert.match(hero, /onPointerUp=/);
  assert.match(hero, /onPointerCancel=/);
  assert.match(hero, /onKeyDown=/);
  assert.match(hero, /onKeyUp=/);
  assert.match(hero, /setHolding\(false\)/);
  assert.match(hero, /onClick=\{reset\}/);
  assert.match(hero, /className="veto-hero-experience__chart-surface"/);
  assert.match(hero, /onPointerLeave=/);
  assert.match(hero, /onClick=\{clickStep\}/);
  assert.match(hero, /holdAdvancedRef\.current = true/);
});

test("the frameless layout and responsive mode are scoped to the public hero", () => {
  assert.match(styles, /\.veto-public-home \.veto-home-hero--immersive/);
  assert.match(styles, /#0A0A0C/);
  assert.match(styles, /#681A2B/);
  assert.match(styles, /#F5F5F6/);
  assert.match(styles, /@media \(max-width:700px\)/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
  assert.match(theatre, /narrow \? 30 : 62/);
  assert.match(theatre, /const right = w -/);
  assert.match(styles, /@media \(min-width:1051px\)/);
  assert.match(styles, /touch-action:pan-y/);
  assert.match(styles, /\.veto-hero-experience \.veto-hero-experience__chart-surface:disabled/);
  assert.match(hero, /to="\/markets"/);
});

test("immersive scene uses DPR-aware Canvas, verified OHLC and frame-budgeted animation", () => {
  assert.match(hero, /<VetoHeroCanvasTheatre/);
  assert.doesNotMatch(hero, /<svg className="veto-hero-experience__chart"/);
  assert.match(theatre, /getContext\("2d"/);
  assert.match(theatre, /ResizeObserver/);
  assert.match(theatre, /IntersectionObserver/);
  assert.match(theatre, /document\.hidden/);
  assert.match(theatre, /cancelAnimationFrame/);
  assert.match(theatre, /requestAnimationFrame/);
  assert.match(theatre, /prefers-reduced-motion: reduce/);
  assert.match(theatre, /candle\.high/);
  assert.match(theatre, /candle\.low/);
  assert.match(theatre, /candle\.open/);
  assert.match(theatre, /candle\.close/);
  assert.match(hero, /setZoom/);
  assert.match(styles, /veto-hero-experience__camera/);
});

test("camera jumps to real reset frame and the axis uses verified timestamps", () => {
  assert.match(theatre, /target < previousShownRef\.current/);
  assert.match(theatre, /playheadRef\.current = target/);
  assert.match(theatre, /observation\.completedAt/);
  assert.match(theatre, /getUTCHours/);
  assert.match(theatre, /getUTCMinutes/);
  assert.match(theatre, /contextRef\.current = canvas\.getContext/);
  assert.match(hero, /data-holding=\{holding\}/);
  assert.match(hero, /PRESS & HOLD/);
});

test("history inspection remains available after the sequence has completed", () => {
  assert.match(hero, /aria-disabled=\{complete\}/);
  assert.match(hero, /if \(complete \|\| candles\.length === 0\) return/);
  assert.match(hero, /if \(!complete && !holdAdvancedRef\.current\) step\(\)/);
  assert.match(theatre, /onPointerMove=\{pointerMove\}/);
  assert.match(theatre, /hoverRef\.current/);
});

test("immersive full-window view is reversible without stealing mobile page scroll", () => {
  assert.match(hero, /requestFullscreen\(\)/);
  assert.match(hero, /document\.exitFullscreen\(\)/);
  assert.match(hero, /document\.fullscreenElement === stageRef\.current/);
  assert.match(hero, /fullscreenchange/);
  assert.match(hero, /is-immersive-fallback/);
  assert.match(hero, /document\.body\.style\.overflow = originalOverflow/);
  assert.match(styles, /veto-hero-experience__stage:fullscreen/);
  assert.match(styles, /height: 100dvh/);
  assert.match(styles, /touch-action:none;user-select:none/);
  assert.match(hero, /aria-label=\{isImmersive/);
});

test("cinematic camera uses the same tested coordinates for candles and hover", () => {
  assert.match(theatre, /heroCameraLayout\(w, h, narrow, candleCountRef\.current\)/);
  assert.match(theatre, /heroCandleX\(geometry, index, end\)/);
  assert.match(theatre, /heroCandleAtX\(geometry, hover\.x, end, lastIndex\)/);
  assert.match(theatre, /candleCountRef\.current \+= \(targetCount - candleCountRef\.current\) \* step/);
  assert.match(theatre, /Math\.abs\(windowCount - targetCount\) > \.003/);
});
test("fullscreen remains playable and restartable without exiting the theatre", () => {
  assert.match(hero, /veto-hero-experience__immersive-actions/);
  assert.match(hero, /isImmersive && candles\.length > 0/);
  assert.match(hero, /veto-hero-experience__immersive-hold/);
  assert.match(hero, /veto-hero-experience__immersive-reset/);
  assert.match(styles, /veto-hero-experience__immersive-actions/);
  assert.match(styles, /bottom:113px/);
});

test("fullscreen wheel zoom is bounded and does not capture the landing page wheel", () => {
  assert.match(hero, /onWheel=\{event => \{/);
  assert.match(hero, /if \(!isImmersive\) return/);
  assert.doesNotMatch(hero, /event\.preventDefault\(\)/);
  assert.match(hero, /Math\.min\(2, Math\.max\(\.75/);
});
