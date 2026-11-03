import { build } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { mkdir, copyFile } from "node:fs/promises";
await build({
  configFile: false,
  plugins: [react()],
  publicDir: false,
  resolve: { alias: { "@": resolve("src") } },
  build: {
    outDir: "dist/charts-preview",
    emptyOutDir: true,
    rolldownOptions: { input: resolve("charts-preview/index.html") },
  },
});
// Vite preserves the input directory. Publish the same bundle at both existing entry paths.
await copyFile("dist/charts-preview/charts-preview/index.html", "dist/charts-preview/index.html");
await mkdir("dist/charts-preview/veto-charts", { recursive: true });
await copyFile("dist/charts-preview/index.html", "dist/charts-preview/veto-charts/index.html");
await copyFile("public/veto-mark.svg", "dist/charts-preview/veto-mark.svg");
