import exactCss from "../../src/components/charts/veto-helix-kinetic-story.css?inline";
const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));

/** QA ONLY: rasterize the actual native React+CSS section. No production imports. */
export async function captureFullHelix(){
 const qp=new URLSearchParams(location.search);
 const stage=Math.max(0,Math.min(4,Number(qp.get("stage")??0)|0));
 const mobile=qp.get("mobile")==="1";
 const section=document.querySelector<HTMLElement>("#inside-helix");
 if(!section)return;
 const selected=section.querySelectorAll<HTMLButtonElement>(".hkg-tabs button");
 selected[stage]?.click();
 if(qp.get("shock")==="1")section.querySelectorAll<HTMLButtonElement>(".hkg-scenarios button")[1]?.click();
 await sleep(120);
 const w=mobile?390:1200,h=mobile?1220:1010;
 const root=document.createElement("div");root.className="vl-flagship";
 root.setAttribute("xmlns","http://www.w3.org/1999/xhtml");
 root.style.cssText="width:"+w+"px;color:#f5f5f6;background:#0a0a0c;padding:0;margin:0;display:block";
 const style=document.createElement("style");style.textContent=exactCss;
 root.append(style);
 const panel=section.cloneNode(true) as HTMLElement;
 panel.style.width="100%";
 panel.style.maxWidth="none";
 root.append(panel);
 const xml=new XMLSerializer().serializeToString(root);
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><foreignObject x="0" y="0" width="'+w+'" height="'+h+'">'+xml+'</foreignObject></svg>';
 const img=new Image();
 img.onload=()=>{
  try{
   const can=document.createElement("canvas");can.width=w;can.height=h;
   const ctx=can.getContext("2d");if(!ctx)throw Error("no canvas");
   ctx.fillStyle="#0a0a0c";ctx.fillRect(0,0,w,h);
   ctx.drawImage(img,0,0,w,h);
   const rendered=new Image();rendered.id="helix-full-visual";
   rendered.src=can.toDataURL("image/png");
   rendered.style.cssText="display:block;width:100px;max-height:110px;object-fit:cover";
   document.body.append(rendered);
  }catch(e){
   const er=document.createElement("pre");er.id="helix-full-error";er.textContent=String(e);document.body.append(er);
  }
 };
 img.onerror=()=>{
  const er=document.createElement("pre");er.id="helix-full-error";er.textContent="foreignObject failed";document.body.append(er)
 };
 img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
}
