import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("./", import.meta.url));
const source = fileURLToPath(new URL("../../src", import.meta.url));
export default defineConfig({
  root,
  plugins: [react(), tailwindcss()],
  // Do not expose production auth navigation in the standalone public review.
  define: { "import.meta.env.VITE_CHARTS_REVIEW": JSON.stringify("true") },
  // Publish only review/charts/public/veto-mark.svg, never the production
  // app's entire public/ tree (bundles, metadata or unrelated media).
  publicDir: fileURLToPath(new URL("./public", import.meta.url)),
  resolve: { alias: { "@": source } },
  server: {
    host: "127.0.0.1",
    port: 4310,
    fs: { allow: [fileURLToPath(new URL("../../", import.meta.url))] },
  },
  build: {
    outDir: fileURLToPath(new URL("../../dist/charts-review", import.meta.url)),
    emptyOutDir: true,
  },
});
