#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP = new Set(["node_modules",".git","dist",".next","coverage",".vercel","docs","public",".render"]);
let files = 0;
const results = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir,name);
    let info;
    try { info=statSync(path); } catch { continue; }
    if (info.isDirectory()) {walk(path); continue;}
    if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(name)) continue;
    files++;
    let s;
    try{s=readFileSync(path,"utf8")}catch{continue}
    const matches = [...s.matchAll(/\b(?:from\s*|import\s*\(|require\s*\()\s*['"]zod(?:\/(?:v3|v4|mini|v4-mini))?['"]/g)]
      .map(m=>({line:s.slice(0,m.index).split("\n").length,match:m[0]}));
    if(matches.length) results.push({path:path.slice(root.length+1),matches});
  }
}
walk(root);
console.log("@@VETO_ZOD_SOURCE_MAP "+JSON.stringify({filesScanned:files,imports:results,importFileCount:results.length}));
