type Check={name:string;ok:boolean;note?:string};
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export async function runKineticTests(){
 const tests:Check[]=[];
 const add=(name:string,ok:boolean,note="")=>tests.push({name,ok,...(note?{note}:{})});
 const page=document.querySelector<HTMLElement>("#inside-helix");
 if(!page)return;
 const report=document.createElement("pre");report.id="helix-kinetic-test-report";
 report.style.cssText="background:#141923;color:#d3e5ea;border:1px solid #53616f;border-radius:8px;white-space:pre-wrap;overflow-wrap:anywhere;padding:18px;margin:16px auto;max-width:1100px;font:11px/1.6 monospace";
 report.textContent="RUNNING";document.body.appendChild(report);
 const tabs=[...page.querySelectorAll<HTMLButtonElement>(".hkg-tabs button")];
 const scenarios=[...page.querySelectorAll<HTMLButtonElement>(".hkg-scenarios button")];
 add("Native component mounted",!!page.querySelector(".hkg-theatre"));
 add("Five stage buttons",tabs.length===5);
 add("Original HELIX marks",page.querySelectorAll(".vl-helix-original-mark").length>=2);
 add("Two risk scenarios",scenarios.length===2);
 add("No presentation player",page.querySelectorAll("iframe,video,audio,.hkg-player").length===0);
 add("Production CSS scoped and applied",getComputedStyle(page).backgroundColor==="rgb(10, 10, 12)",
     getComputedStyle(page).backgroundColor);
 for(let i=0;i<5;i++){
   tabs[i]?.click();await delay(35);
   add("Stage "+i+" has unique geometric scene",
      page.querySelector(".hkg-theatre")?.getAttribute("data-stage")===["observe","reason","protect","act","remember"][i] &&
      page.querySelectorAll(".hkg-geometry-desktop .hkg-kinetic-phase > g").length===1);
 }
 scenarios[1]?.click();tabs[2]?.click();await delay(40);
 add("Shock blocks at Risk",page.querySelector(".hkg-geometry-desktop .hkg-kinetic-gate-veto")!==null &&
   page.textContent?.includes("WAIT / NO TRADE")===true);
 tabs[3]?.click();await delay(40);
 add("Veto prevents Paper path",page.querySelector(".hkg-geometry-desktop .hkg-kinetic-paper")===null &&
   page.querySelector(".hkg-geometry-desktop .hkg-kinetic-blocked")!==null);
 scenarios[0]?.click();await delay(40);
 add("Risk PASS restores Paper route",page.querySelector(".hkg-geometry-desktop .hkg-kinetic-paper")!==null);
 tabs[4]?.click();await delay(35);
 add("Memory has four distinct evidence nodes",page.querySelectorAll(".hkg-geometry-desktop .hkg-kinetic-memory-diamond").length===4);
 add("No horizontal overflow in current viewport",document.documentElement.scrollWidth<=document.documentElement.clientWidth+2);
 for(const width of [320,360,390,430,700,820]){
   try {
     const iframe=document.createElement("iframe");
     iframe.src=location.pathname+"?lang=ru&qaFrame=1";
     iframe.style.cssText="position:absolute;left:-5000px;top:0;opacity:0;border:0;pointer-events:none;width:"+width+"px;height:860px";
     document.body.append(iframe);
     await new Promise<void>((done,fail)=>{const time=setTimeout(()=>fail(new Error("load timeout")),11000);
       iframe.onload=()=>{clearTimeout(time);done()};
     });
     await delay(90);
     const win=iframe.contentWindow!,doc=iframe.contentDocument!;
     const client=win.innerWidth,scroll=doc.documentElement.scrollWidth;
     const isMobile=width<=700;
     const m=doc.querySelector(".hkg-geometry-mobile"),d=doc.querySelector(".hkg-geometry-desktop");
     const visible=!!m&&!!d&&win.getComputedStyle(isMobile?m:d).display==="block" &&
       win.getComputedStyle(isMobile?d:m).display==="none";
     const shell=doc.querySelector(".hkg-theatre")?.getBoundingClientRect();
     add(width+"px responsive viewport",client===width&&scroll<=client+2&&visible&&!!shell&&shell.width>0,
       "client="+client+" scroll="+scroll+" stage="+visible);
     iframe.remove();
   }catch(e){add(width+"px responsive viewport",false,String(e))}
 }
 const ok=tests.filter(x=>x.ok).length;
 const result={verdict:ok===tests.length?"PASS":"FAIL",passed:ok,total:tests.length,checks:tests};
 report.textContent=JSON.stringify(result,null,2);
 document.title="HELIX KINETIC QA "+result.verdict;
}
