// Optional read-only visual capture for QA. Not part of production.
export async function captureHelixGeometry() {
 const qp=new URLSearchParams(location.search);
 const stage=Math.max(0,Math.min(4,Number(qp.get("stage")??0)|0));
 const root=document.querySelector<HTMLElement>("#inside-helix");
 if(!root) return;
 root.querySelectorAll<HTMLButtonElement>(".hkg-tabs button")[stage]?.click();
 if(qp.get("shock")==="1")root.querySelectorAll<HTMLButtonElement>(".hkg-scenarios button")[1]?.click();
 await new Promise<void>(r=>setTimeout(r,140));
 const mobile=qp.get("mobile")==="1";
 const src=root.querySelector<SVGSVGElement>(mobile?".hkg-geometry-mobile":".hkg-geometry-desktop");
 if(!src)return;
 const clone=src.cloneNode(true) as SVGSVGElement;
 clone.setAttribute("xmlns","http://www.w3.org/2000/svg");
 clone.removeAttribute("class");
 clone.style.display="block";
 clone.style.background="#0b0d13";
 clone.querySelectorAll("animateMotion").forEach(x=>x.remove());
 const originals=[src,...src.querySelectorAll("*")],copies=[clone,...clone.querySelectorAll("*")];
 const props=["fill","stroke","stroke-width","stroke-opacity","fill-opacity","opacity","color","font-family","font-size","font-weight","letter-spacing","stroke-dasharray","stroke-dashoffset","stroke-linecap","stroke-linejoin","transform","filter","display","paint-order"];
 originals.forEach((original,i)=>{
  const el=copies[i] as SVGElement | undefined;
  if(!el)return;
  const cs=getComputedStyle(original);
  for(const prop of props) {
    let value=cs.getPropertyValue(prop);
    if(value) el.style.setProperty(prop,value);
  }
  el.style.removeProperty("animation");
  if(el.classList.contains("hkg-kinetic-trace")) el.style.setProperty("stroke-dashoffset","0");
 });
 const raw=new XMLSerializer().serializeToString(clone);
 const url="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(raw);
 const svgImage=new Image();
 svgImage.onload=()=>{
  try{
   const canvas=document.createElement("canvas");
   canvas.width=mobile?1120:1500;
   canvas.height=mobile?680:578;
   const ctx=canvas.getContext("2d");if(!ctx)throw Error("NO_CANVAS");
   ctx.fillStyle="#0b0d13";ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(svgImage,0,0,canvas.width,canvas.height);
   const png=new Image();png.id="helix-kinetic-visual-capture";png.src=canvas.toDataURL("image/png");
   png.style.cssText="display:block;width:84px;margin:auto";
   document.body.append(png);
  }catch(e){const p=document.createElement("pre");p.id="helix-kinetic-capture-error";p.textContent=String(e);document.body.append(p)}
 };
 svgImage.onerror=()=>{
  const p=document.createElement("pre");p.id="helix-kinetic-capture-error";p.textContent="SVG_IMAGE_LOAD_FAILED";document.body.append(p)
 };
 svgImage.src=url;
}
