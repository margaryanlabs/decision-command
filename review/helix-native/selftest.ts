// QA-only JavaScript browser smoke test. Never bundled into production Charts.
// Runs in the isolated React preview when the user opens ?selftest=1.
const sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
type QA = {name:string;pass:boolean;details?:string};
export async function runHelixNativeQA(){
 const checks:QA[]=[];
 const add=(name:string,pass:boolean,details="")=>checks.push({name,pass,...(details?{details}:{})});
 const mounted=document.querySelector<HTMLElement>("#inside-helix");
 if(!mounted)return showReport([{name:"React stage mounted",pass:false}]);
 const button=(label:string)=>[...mounted.querySelectorAll<HTMLButtonElement>("button")].find(x=>x.textContent?.includes(label));
 const panel=document.createElement("pre");panel.id="helix-native-qa-report";
 panel.style.cssText="max-width:1400px;margin:20px auto;padding:20px;white-space:pre-wrap;overflow-wrap:anywhere;background:#121820;color:#d7e7ef;border:1px solid #647484;font:12px/1.6 monospace";
 panel.textContent=JSON.stringify({verdict:"RUNNING",count:0});document.body.append(panel);
 const nav=mounted.querySelectorAll<HTMLButtonElement>(".hds-stepnav button");
 add("Five real stage controls",nav.length===5);
 add("No legacy embedded player",mounted.querySelectorAll("iframe,video,audio,.hds-player,.subbar").length===0);
 add("Original brand emblem",mounted.querySelectorAll(".vl-helix-original-mark").length>=2);
 add("Risk scenarios",mounted.querySelectorAll(".hds-scenario-control button").length===2);
 add("CSS applied",getComputedStyle(mounted).backgroundColor==="rgb(10, 10, 12)");
 for(let i=0;i<5;i++){
  nav[i]?.click();
  await sleep(25);
  add("Stage "+i+" switches true visual branch",mounted.querySelector(".hds-shell")?.getAttribute("data-step")===(["observe","reason","protect","act","remember"][i])&&mounted.querySelectorAll(".hds-map .hds-phase").length===1);
 }
 const shock=button("Шок волатильности")??button("Volatility shock");
 shock?.click();nav[2]?.click();await sleep(35);
 add("Shock Risk produces WAIT",mounted.querySelector(".hds-verdict")?.textContent?.includes("WAIT / NO TRADE")===true);
 nav[3]?.click();await sleep(35);
 add("Shock Act prevents Paper",mounted.querySelector(".hds-artwork")?.textContent?.includes("PAPER")!==true &&
    mounted.querySelector(".hds-artwork")?.textContent?.includes("WAIT")===true);
 const normal=button("Риск пройден")??button("Risk passed");
 normal?.click();await sleep(35);
 add("Passed Risk allows Paper simulation",mounted.querySelector(".hds-artwork")?.textContent?.includes("PAPER")===true);
 add("Desktop no horizontal overflow",document.documentElement.scrollWidth<=document.documentElement.clientWidth+2,
  "scroll="+document.documentElement.scrollWidth+" client="+document.documentElement.clientWidth);
 add("Readable scene width",Boolean(mounted.querySelector(".hds-theatre")?.getBoundingClientRect().width));
 const frames=[320,390,430,820];
 for(const width of frames){
  try{
   const frame=document.createElement("iframe");
   frame.src=location.pathname+"?lang=ru&qaFrame=1";
   frame.style.cssText="position:absolute;left:-6000px;top:0;border:0;width:"+width+"px;height:900px;opacity:0;pointer-events:none";
   document.body.append(frame);
   await new Promise<void>((resolve,reject)=>{
    let done=false;const timeout=setTimeout(()=>{if(!done){done=true;reject(new Error("timeout"));}},6500);
    frame.onload=()=>{if(!done){done=true;clearTimeout(timeout);resolve();}};
   });
   const doc=frame.contentDocument;
   await sleep(65);
   const widthReal=frame.contentWindow?.innerWidth??-1;
   const overflow=(doc?.documentElement.scrollWidth??9999)>widthReal+2;
   const svgDisplay=doc?.querySelector(".hds-map")?frame.contentWindow!.getComputedStyle(doc.querySelector(".hds-map")!).display:"not found";
   const mobileMap=doc?.querySelector(".hds-mobile-diagram");
   const mobileDisplay=mobileMap?frame.contentWindow!.getComputedStyle(mobileMap).display:"not found";
   const core=doc?.querySelector(".hds-core-emblem")?.getBoundingClientRect();
   const source=doc?.querySelector(".hds-mobile-source")?.getBoundingClientRect();
   const output=doc?.querySelector(".hds-mobile-output")?.getBoundingClientRect();
   const noCollision=width>700||!core||!source||!output||source.right<=core.left+8&&core.right<=output.left+8;
   add("Responsive "+width+"px",widthReal===width&&!overflow&&(width<=700?svgDisplay==="none"&&mobileDisplay==="block"&&noCollision:true),
     "width="+widthReal+" overflow="+overflow+" svg="+svgDisplay+" mobile="+mobileDisplay+" collision="+(!noCollision));
   frame.remove();
  }catch(e){add("Responsive "+width+"px",false,String(e));}
 }
 showReport(checks);
 function showReport(results:QA[]){
  const passed=results.filter(v=>v.pass).length;
  const data={verdict:passed===results.length?"PASS":"FAIL",passed,total:results.length,viewport:[innerWidth,innerHeight],checks:results,scope:"QA only; visually inspect real device separately"};
  panel.textContent=JSON.stringify(data,null,2);document.title="HELIX NATIVE QA "+data.verdict;return data;
 }
}
