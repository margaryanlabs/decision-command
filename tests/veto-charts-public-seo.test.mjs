import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const script = path.resolve("scripts/prepare-charts-public-seo.mjs");
const previewHtml = `<!doctype html><html lang="ru"><head><meta name="robots" content="noindex,nofollow"/><meta name="description" content="Review only"/><title>VETO Intelligence | VETO Charts</title></head><body><div id="root"></div></body></html>`;

test("SEO build requires explicit production consent and keeps private routes noindex", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "veto-public-seo-"));
  try {
    for (const route of ["", "veto-charts", "login", "register", "account", "privacy"]) {
      const target = path.join(dir, route);
      await mkdir(target, { recursive: true });
      await writeFile(path.join(target, "index.html"), previewHtml);
    }
    assert.throws(() =>
      execFileSync(process.execPath, [script], {
        stdio: "pipe",
        env: { ...process.env, VETO_CHARTS_DIST_DIR: dir, VETO_PUBLIC_INDEXING: "0" },
      }), /Command failed/);

    execFileSync(process.execPath, [script], {
      stdio: "pipe",
      env: {
        ...process.env,
        VETO_CHARTS_DIST_DIR: dir,
        VETO_PUBLIC_INDEXING: "1",
        VETO_CANONICAL_ORIGIN: "https://vetointelligence.com",
      },
    });
    const home = await readFile(path.join(dir, "index.html"), "utf8");
    const charts = await readFile(path.join(dir, "veto-charts", "index.html"), "utf8");
    const login = await readFile(path.join(dir, "login", "index.html"), "utf8");
    const sitemap = await readFile(path.join(dir, "sitemap.xml"), "utf8");
    const robots = await readFile(path.join(dir, "robots.txt"), "utf8");
    assert.match(home, /name="robots" content="index,follow/);
    assert.match(home, /rel="canonical" href="https:\/\/vetointelligence\.com\/"/);
    assert.match(charts, /rel="canonical" href="https:\/\/vetointelligence\.com\/veto-charts\/"/);
    assert.match(charts, /"@type":"SoftwareApplication"/);
    assert.match(login, /noindex,nofollow/);
    assert.doesNotMatch(sitemap, /login|register|account|privacy/);
    assert.match(sitemap, /https:\/\/vetointelligence\.com\/veto-charts\//);
    assert.match(robots, /Sitemap: https:\/\/vetointelligence\.com\/sitemap.xml/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
