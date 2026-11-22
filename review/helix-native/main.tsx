import React from "react";
import { createRoot } from "react-dom/client";
import { VetoHelixDecisionTheatre } from "../../src/components/charts/veto-helix-decision-theatre";
import exactTheatreCSS from "../../src/components/charts/veto-helix-decision-theatre.css?inline";
// QA-only: browser extractors may deny linked stylesheet requests.
// Duplicate the *same compiled CSS* inline for trustworthy layout checks.
const css=document.createElement("style");css.setAttribute("data-helix-qa-css","native");
css.textContent=exactTheatreCSS;document.head.appendChild(css);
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


/* QA-only visual export: actual React DOM + exactly the production CSS.
   Chrome can render this isolated foreignObject to a JPEG without a screen
   capture provider; not shipped with the production component. */
if(new URLSearchParams(location.search).get("capture")==="1"){
 const tryCapture=async()=>{
  const sec=document.querySelector<HTMLElement>("#inside-helix");
  if(!sec)return false;
  const qp=new URLSearchParams(location.search);
  const select=Number(qp.get("step")??0);
  if(Number.isInteger(select)&&select>=0&&select<=4){
    sec.querySelectorAll<HTMLButtonElement>(".hds-stepnav button")[select]?.click();
  }
  if(qp.get("shock")==="1"){
    sec.querySelectorAll<HTMLButtonElement>(".hds-scenario-control button")[1]?.click();
  }
  await new Promise(resolve=>setTimeout(resolve,250));
  const rect=sec.getBoundingClientRect(),w=Math.ceil(rect.width),h=Math.ceil(rect.height);
  const svgMarkup='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+
   '<foreignObject x="0" y="0" width="'+w+'" height="'+h+'">'+
   '<div xmlns="http://www.w3.org/1999/xhtml" class="vl-flagship" style="width:'+w+'px;background:#0a0a0c">'+
   '<style>'+exactTheatreCSS+'</style>'+sec.outerHTML+'</div></foreignObject></svg>';
  const uri=URL.createObjectURL(new Blob([svgMarkup],{type:"image/svg+xml;charset=utf-8"}));
  const img=new Image();
  img.onload=()=>{
    try{
      const scale=Math.min(1,980/w),can=document.createElement("canvas");
      can.width=Math.round(w*scale);can.height=Math.round(h*scale);
      const ctx=can.getContext("2d");if(!ctx)throw Error("NO_CTX");
      ctx.fillStyle="#0a0a0c";ctx.fillRect(0,0,can.width,can.height);
      ctx.drawImage(img,0,0,can.width,can.height);
      const data=can.toDataURL("image/jpeg",.76);
      const out=document.createElement("img");out.id="hds-visual-capture";
      out.alt="QA capture of rendered HELIX decision scene";
      out.src=data;out.style.cssText="display:block;width:80px;margin:0 auto;opacity:.2";
      document.body.append(out);
    }catch(e){let p=document.createElement("pre");p.id="hds-capture-error";p.textContent=String(e);document.body.append(p)}
    URL.revokeObjectURL(uri);
  };
  img.onerror=()=>{let p=document.createElement("pre");p.id="hds-capture-error";p.textContent="SVG_OBJECT_DRAW_FAILED";document.body.append(p);URL.revokeObjectURL(uri)};
  img.src=uri;return true;
 };
 setTimeout(()=>{void tryCapture()},800);
}
