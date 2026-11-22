/**
 * QA-only browser self-test. Runs exclusively when /?selftest=1
 * on the isolated Render visual preview, never inside the VETO product.
 */
type Check = { name: string; pass: boolean; details?: string };
const tick = (ms=25) => new Promise<void>(resolve => window.setTimeout(resolve, ms));

export async function runHelixQaSelfTest() {
  const checks: Check[] = [];
  const check = (name:string, condition:boolean, details="") => {
    checks.push({name,pass:Boolean(condition),...(details?{details}:{})});
  };
  const panel=document.createElement("pre");
  panel.id="vn-qa-selftest";
  panel.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;background:#151a22;color:#e7edf3;padding:22px;margin:18px auto;max-width:1200px;font:12px/1.6 monospace;border:1px solid #76606c";
  panel.textContent=JSON.stringify({verdict:"RUNNING",message:"Browser smoke checks started"});
  document.querySelector("#root")?.append(panel);
    const section=document.querySelector<HTMLElement>("#inside-helix");
  if(!section){
    checks.push({name:"section mounted",pass:false,details:"No #inside-helix DOM node"});
    return publish();
  }
  const click = async (selector:string,index=0)=>{
    const element=section.querySelectorAll<HTMLButtonElement>(selector)[index];
    if(!element)throw new Error("Missing control: "+selector+" ["+index+"]");
    element.click();
    await tick(25);
    return element;
  };
  const frame=section.querySelector<HTMLCanvasElement>(".vn-core-premium");
  const fallback=section.querySelector<SVGSVGElement>(".vn-core-fallback");
  const rootRect=section.getBoundingClientRect();
  const canvasRect=frame?.getBoundingClientRect();
  const layoutClasses=[
    ".vn-intro",".vn-stage-shell",".vn-stage-header",".vn-theatre",
    ".vn-venues",".vn-core-webgl",".vn-core-fallback",".vn-xray-detail",
    ".vn-story-control",".vn-control",".vn-outro"
  ];
  const layoutMetrics=layoutClasses.map(selector=>{
    const node=section.querySelector<HTMLElement>(selector);
    const rect=node?.getBoundingClientRect();
    const style=node?getComputedStyle(node):null;
    return {selector,top:Math.round(rect?.top??0),height:Math.round(rect?.height??0),
      width:Math.round(rect?.width??0),display:style?.display,
      position:style?.position,opacity:style?.opacity};
  });
  check("layout heights measured",true,JSON.stringify(layoutMetrics));
  const header=section.querySelector<HTMLElement>(".vn-stage-header");
  const computedHeader=header?getComputedStyle(header):null;
  const computedCanvas=frame?getComputedStyle(frame):null;
  check("CSS layout styles active",
    computedHeader?.display==="flex" && computedCanvas?.position==="absolute",
    "header="+computedHeader?.display+" canvas="+computedCanvas?.position);
  check("desktop section is not an unstyled multi-thousand-pixel document",
    window.innerWidth<900 || section.getBoundingClientRect().height<2400,
    "height="+Math.round(section.getBoundingClientRect().height));
  check("mounted in viewport",rootRect.width>200 && rootRect.height>300,
    "section "+Math.round(rootRect.width)+"×"+Math.round(rootRect.height));
  check("canvas has dimensions",Boolean(frame&&canvasRect&&canvasRect.width>90&&canvasRect.height>100),
    frame?String(frame.width)+"×"+String(frame.height):"canvas absent");
  const glStatus=frame?.dataset["webgl"]??"unavailable";
  const fallbackOpacity=fallback?parseFloat(getComputedStyle(fallback).opacity):0;
  check("WebGL scene or fallback available",glStatus==="ready"||fallbackOpacity>.08,
    "WebGL="+glStatus+" SVG opacity="+fallbackOpacity);
  check("no horizontal overflow",section.scrollWidth<=section.clientWidth+3,
    "scrollWidth="+section.scrollWidth+" clientWidth="+section.clientWidth);
  check("official source badges",section.querySelectorAll(".vn-venue img").length===4);
  check("five decision stages",section.querySelectorAll(".vn-control-buttons button").length===5);

  try {
    await click(".vn-control-buttons button",2);
    check("Protect state",section.dataset["nexusStage"]==="protect",
      String(section.dataset["nexusStage"]));
    check("Risk Firewall WAIT",Boolean(section.querySelector(".vn-telemetry-right")?.textContent?.includes("WAIT / NO TRADE")));
    await click(".vn-control-buttons button",4);
    check("Remember state",section.dataset["nexusStage"]==="remember",
      String(section.dataset["nexusStage"]));
    await click(".vn-xray-switch");
    check("X-ray opens",section.dataset["nexusXray"]==="open");
    check("four inspectable anatomy levels",section.querySelectorAll(".vn-xray-tabs button").length===4);
    const selected=await click(".vn-xray-tabs button",2);
    check("Risk anatomy selected",selected.getAttribute("aria-pressed")==="true");
    await click(".vn-core-hotspot");
    check("tap core closes X-ray",section.dataset["nexusXray"]==="closed");
    await click(".vn-venue",0);
    check("Binance source focused",section.dataset["nexusSource"]==="0");
    check("venue caption mentions Binance",Boolean(section.querySelector(".vn-source-feedback")?.textContent?.includes("Binance")));
    await click(".vn-venue",0);
    check("source deselection",section.dataset["nexusSource"]==="all");
    const story=await click(".vn-story-toggle");
    check("Scroll Story starts",story.getAttribute("aria-pressed")==="true");
    await click(".vn-story-toggle");
    check("Scroll Story stops",story.getAttribute("aria-pressed")==="false");
    const pause=await click(".vn-play");
    check("GPU pause requested",pause.getAttribute("aria-pressed")==="false");
    await click(".vn-play");
    check("GPU resumes",pause.getAttribute("aria-pressed")==="true");
  }catch(error){
    check("interaction exception",false,String(error));
  }
  check("no overflow after interaction",section.scrollWidth<=section.clientWidth+3);
  publish();

  function publish(){
    const passed=checks.filter(item=>item.pass).length;
    const summary={verdict:passed===checks.length?"PASS":"FAIL",
      date:new Date().toISOString(),viewport:[window.innerWidth,window.innerHeight],
      passed,total:checks.length,checks,
      disclosure:"QA-only DOM self-test; shader appearance, touch hardware and prod SSR are not certified"};
    panel.textContent=JSON.stringify(summary,null,2);
    document.title="HELIX NEXUS QA "+summary.verdict;
    return summary;
  }
}
