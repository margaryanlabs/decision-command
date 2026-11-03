import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("./", import.meta.url));
const source = fileURLToPath(new URL("../../src", import.meta.url));
export default defineConfig({
  root,
  plugins: [react()],
  publicDir: fileURLToPath(new URL("../../public", import.meta.url)),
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
