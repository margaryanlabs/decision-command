import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const orb = readFileSync(new URL("../src/components/public/genesis-living-orb.tsx", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/routes/genesis.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/components/public/veto-genesis-orb.css", import.meta.url), "utf8");

test("Genesis uses an animated, deterministic orbital globe rather than fake member data", () => {
  assert.match(route, /<GenesisLivingOrb ru=\{ru\} personalStar=\{card\} \/>/);
  assert.doesNotMatch(route, /const DOTS = Array/);
  assert.match(orb, /Deterministic \*illustrative\* lights/);
  assert.match(orb, /not real participants/);
  assert.match(orb, /CONCEPT VISUAL · NO PAID MEMBERS/);
  assert.match(orb, /CONNECTIONS/);
});

test("Globe animation obeys motion and tab visibility settings, and cleans up listeners", () => {
  assert.match(orb, /prefers-reduced-motion: reduce/);
  assert.match(orb, /IntersectionObserver/);
  assert.match(orb, /ResizeObserver/);
  assert.match(orb, /document\.hidden/);
  assert.match(orb, /Math\.min\(window\.devicePixelRatio \|\| 1, 1\.8\)/);
  assert.match(orb, /window\.cancelAnimationFrame\(raf\)/);
  assert.match(orb, /removeEventListener\("visibilitychange", sync\)/);
  assert.match(orb, /removeEventListener\("change", motionChange\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
});

test("Globe remains decorative and does not interfere with mobile touch scrolling", () => {
  assert.match(css, /touch-action:pan-y/);
  assert.match(css, /pointer-events:none/);
  assert.match(orb, /aria-label=/);
  assert.doesNotMatch(orb, /fetch\(|\/api\/|supabase\.|Math\.random\(/);
});
