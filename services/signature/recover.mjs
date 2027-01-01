// Recover the exact published static assets without source maps or credentials.
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
const location = "https://veto-signature-r19-20270101.margaryanlabs.workers.dev";
if (!process.argv[2]) throw Error("Pass a directory for the reference files");
const root = resolve(process.argv[2]);
const lines = (await readFile(new URL("R19.sha256", import.meta.url), "utf8")).trim().split("\n");
async function next() {
  while (lines.length) {
    const [hash, name] = lines.shift().split("  ");
    if (!/^(?:index.html|assets\/[a-zA-Z0-9_./-]+)$/.test(name) || name.includes(".."))
      throw Error("Unsafe path");
    const file = resolve(root, name);
    const matches = (bytes) => createHash("sha256").update(bytes).digest("hex") === hash;
    try {
      if (matches(await readFile(file))) continue;
      throw Error("Local changes in " + name);
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
    const res = await fetch(location + (name === "index.html" ? "/today" : "/" + name), {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!res.ok || !matches(bytes)) throw Error("Reference changed at " + name);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes, { flag: "wx" });
  }
}
await Promise.all(Array.from({ length: 4 }, next));
console.log("R19 reference verified");
