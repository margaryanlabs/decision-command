import React from "react";
import { createRoot } from "react-dom/client";
import { VetoHelixKineticStory } from "../../src/components/charts/veto-helix-kinetic-story";
import exactCss from "../../src/components/charts/veto-helix-kinetic-story.css?inline";
const style=document.createElement("style");style.textContent=exactCss;document.head.appendChild(style);
const qp=new URLSearchParams(location.search),ru=qp.get("lang")==="ru";
document.documentElement.lang=ru?"ru":"en";
createRoot(document.getElementById("root")!).render(<main className="vl-flagship"><VetoHelixKineticStory ru={ru}/></main>);
if(qp.get("selftest")==="1"){
 const obs=new MutationObserver(()=>{const section=document.querySelector("#inside-helix");
 if(!section)return;obs.disconnect();
 void import("./selftest").then(x=>x.runKineticTests());
 });
 obs.observe(document.getElementById("root")!,{subtree:true,childList:true});
}

if(qp.get("capture")==="1"){
 const obs=new MutationObserver(()=>{
  if(!document.querySelector("#inside-helix"))return;
  obs.disconnect();
  void import("./capture").then(x=>x.captureHelixGeometry());
 });
 obs.observe(document.getElementById("root")!,{subtree:true,childList:true});
}

if(qp.get("fullcapture")==="1"){
 const observer=new MutationObserver(()=>{
  if(!document.getElementById("inside-helix"))return;
  observer.disconnect();
  void import("./fullcapture").then(x=>x.captureFullHelix());
 });
 observer.observe(document.getElementById("root")!,{childList:true,subtree:true});
}
