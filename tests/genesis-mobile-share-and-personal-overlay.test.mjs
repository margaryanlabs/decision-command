import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { shareGenesisStoryImage } from "../src/components/public/genesis-story-delivery.ts";

const personal=readFileSync(new URL("../src/components/public/genesis-personal-insight.tsx",import.meta.url),"utf8");
const dossier=readFileSync(new URL("../src/components/public/genesis-orb-insight-card.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/public/genesis-orb-reveal.css",import.meta.url),"utf8");
const delivery=readFileSync(new URL("../src/components/public/genesis-story-delivery.ts",import.meta.url),"utf8");

test("user's personal star is a true fixed dialog outside transformed hero",()=>{
  assert.match(personal,/createPortal\(<\>/);
  assert.match(personal,/document\.body\)/);
  assert.match(personal,/vg-your-star-portaled/);
  assert.match(personal,/vg-mind-dossier-scrim/);
  assert.match(personal,/document\.body\.style\.overflow="hidden"/);
  assert.match(personal,/event\.key==="Escape"/);
  assert.match(personal,/event\.key==="Tab"/);
  assert.match(css,/\.vg-your-star-insight\.vg-your-star-portaled/);
  assert.match(css,/bottom:0;left:0;width:100%/);
});

test("story art pre-renders before native sharing and stays local",()=>{
  assert.match(dossier,/exportGenesisQuoteCard\(mind,language\)\.then\(/);
  assert.match(dossier,/readyArtwork\?\.id===mind\.id/);
  assert.match(dossier,/shareGenesisStoryImage\(freshArtwork,filename/);
  assert.match(dossier,/beginGenesisStoryDownload\(blob,filename\)/);
  assert.match(dossier,/shareAvailable&&<button/);
  assert.match(dossier,/downloadThought/);
  assert.match(delivery,/await navigator\.share\(\{title,files:\[file\]\}\)/);
  assert.match(delivery,/navigator\.canShare\(\{files:\[file\]\}\)/);
  assert.match(delivery,/err\.name==="AbortError"/);
  assert.doesNotMatch(delivery,/fetch\(|axios|supabase|XMLHttpRequest/);
  assert.match(css,/vg-mind-native-share/);
});

test("native platform sharing submits a real image file and honors user cancellation", async ()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  const calls=[];
  try{
    Object.defineProperty(globalThis,"navigator",{
      configurable:true,
      value:{
        canShare:({files})=>files.length===1 && files[0].type==="image/png",
        share:async payload=>{calls.push(payload);},
      }
    });
    const png=new Blob([new Uint8Array([137,80,78,71])],{type:"image/png"});
    assert.equal(await shareGenesisStoryImage(png,"genesis.png","VETO Genesis"),"shared");
    assert.equal(calls.length,1);
    assert.equal(calls[0].files[0].name,"genesis.png");
    assert.equal(calls[0].files[0].type,"image/png");
    Object.defineProperty(globalThis,"navigator",{
      configurable:true,
      value:{
        canShare:()=>true,
        share:async()=>{const err=new Error("Dismissed");err.name="AbortError";throw err;},
      }
    });
    assert.equal(await shareGenesisStoryImage(png,"genesis.png","VETO Genesis"),"cancelled");
  }finally{
    if(descriptor)Object.defineProperty(globalThis,"navigator",descriptor);
    else delete globalThis.navigator;
  }
});
