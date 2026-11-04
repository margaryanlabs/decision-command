#!/usr/bin/env node
/** Isolated Zod security migration proposal: no change to working repo. */
import { mkdtempSync, copyFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const dir=mkdtempSync(join(tmpdir(),"veto-zod-lock-"));
try{
  for(const f of ["package.json","package-lock.json"])
    copyFileSync(join(root,f),join(dir,f));
  const before=JSON.parse(readFileSync(join(dir,"package-lock.json"),"utf8"));
  const oldPackage=JSON.parse(readFileSync(join(root,"package.json"),"utf8"));
  const c=spawnSync("npm",["install","zod@4.6.7","--save","--save-exact",
    "--package-lock-only","--ignore-scripts","--no-fund","--no-progress",
    "--fetch-retries=1","--fetch-timeout=25000"],
    {cwd:dir,encoding:"utf8",timeout:120_000,maxBuffer:2_000_000});
  console.log("@@ZOD_PROBE_EXIT "+JSON.stringify({
    exit:c.status,error:c.error?.message??null,stderr:c.stderr?.slice(-1800),
    stdout:c.stdout?.slice(-1200)
  }));
  const after=JSON.parse(readFileSync(join(dir,"package-lock.json"),"utf8"));
  const newPackage=JSON.parse(readFileSync(join(dir,"package.json"),"utf8"));
  const changes=[];
  for(const key of new Set([...Object.keys(before.packages),...Object.keys(after.packages)])){
    const was=before.packages[key]??null,now=after.packages[key]??null;
    if(JSON.stringify(was)!==JSON.stringify(now))changes.push({key,after:now});
  }
  const otherRootChanges=Object.keys({...oldPackage.dependencies,...newPackage.dependencies})
    .filter(k=>k!=="zod"&&oldPackage.dependencies?.[k]!==newPackage.dependencies?.[k]);
  console.log("@@ZOD_PROBE_SUMMARY "+JSON.stringify({
    oldZod:oldPackage.dependencies?.zod,newZod:newPackage.dependencies?.zod,
    otherRootChanges,
    changedCount:changes.length,
    oldCount:Object.keys(before.packages).length,
    newCount:Object.keys(after.packages).length
  }));
  const data=JSON.stringify(changes);
  for(let i=0;i<data.length;i+=2400)
    console.log("@@ZOD_PROBE_CHUNK "+JSON.stringify({index:i/2400,value:data.slice(i,i+2400)}));
  console.log("@@ZOD_PROBE_END");
}catch(error){console.log("@@ZOD_PROBE_ERROR "+String(error));}
finally{rmSync(dir,{recursive:true,force:true});}
