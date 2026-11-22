import React from "react";
import { createRoot } from "react-dom/client";
import { VetoHelixDecisionTheatre } from "../../src/components/charts/veto-helix-decision-theatre";
const lang = new URLSearchParams(location.search).get("lang")==="ru";
document.documentElement.lang=lang?"ru":"en";
createRoot(document.getElementById("root")!).render(<main className="vl-flagship"><VetoHelixDecisionTheatre ru={lang}/></main>);

if(new URLSearchParams(location.search).get("selftest")==="1"){
 const root=document.getElementById("root")!;
 const obs=new MutationObserver(()=>{
  if(!document.getElementById("inside-helix"))return;
  obs.disconnect();
  void import("./selftest").then(({runHelixNativeQA})=>runHelixNativeQA());
 });
 obs.observe(root,{childList:true,subtree:true});
}
