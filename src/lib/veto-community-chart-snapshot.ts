/**
 * Browser-only chart evidence: rasterize the actual VETO SVG currently on screen.
 * No synthetic candles, no market data fabrication, and no server upload before
 * the member explicitly publishes a research idea.
 *
 * The image is user-submitted and never asserted to be independently verified.
 */
export type CommunityChartDraft={
  dataUrl:string;
  symbol:string;
  timeframe:string;
  capturedAt:string;
  observedCloseAt:string|null;
  sourceType:"charts_capture"|"local_image";
  width:number;
  height:number;
};
const KEY="veto-community-chart-draft-v1";
const MAX_IMAGE_BYTES=2_097_152;
const MAX_DRAFT_AGE_MS=24*60*60*1000;

function assertBrowser():void{
  if(typeof window==="undefined"||typeof document==="undefined")
    throw new Error("CHART_CAPTURE_BROWSER_ONLY");
}
function normalizedSymbol(symbol:string):string{
  const clean=symbol.trim().toUpperCase();
  if(!/^[A-Z0-9._-]{1,24}$/.test(clean))throw new Error("CHART_SYMBOL_INVALID");
  return clean;
}
function toWebp(canvas:HTMLCanvasElement):{dataUrl:string;bytes:number}{
  const dataUrl=canvas.toDataURL("image/webp",0.85);
  if(!dataUrl.startsWith("data:image/webp;base64,"))
    throw new Error("CHART_WEBP_UNSUPPORTED");
  const bytes=Math.floor((dataUrl.length-dataUrl.indexOf(",")-1)*3/4);
  if(bytes>MAX_IMAGE_BYTES)throw new Error("CHART_CAPTURE_TOO_LARGE");
  return {dataUrl,bytes};
}
export function draftImageBytes(draft:CommunityChartDraft):number{
  return Math.floor((draft.dataUrl.length-draft.dataUrl.indexOf(",")-1)*3/4);
}
export function rememberChartDraft(draft:CommunityChartDraft):void{
  assertBrowser();
  if(!draft.dataUrl.startsWith("data:image/webp;base64,")||
    draftImageBytes(draft)<256||draftImageBytes(draft)>MAX_IMAGE_BYTES)
    throw new Error("CHART_CAPTURE_INVALID_IMAGE");
  try{
    window.sessionStorage.setItem(KEY,JSON.stringify(draft));
  }catch{throw new Error("CHART_CAPTURE_STORAGE_FULL");}
}
export function readChartDraft():CommunityChartDraft|null{
  if(typeof window==="undefined")return null;
  try{
    const raw=window.sessionStorage.getItem(KEY);
    if(!raw)return null;
    const draft=JSON.parse(raw) as CommunityChartDraft;
    const age=Date.now()-Date.parse(draft.capturedAt);
    if(!draft.dataUrl?.startsWith("data:image/webp;base64,")||
      !/^[A-Z0-9._-]{1,24}$/.test(draft.symbol)||
      !(age>=-120000&&age<=MAX_DRAFT_AGE_MS)||
      draftImageBytes(draft)<256||draftImageBytes(draft)>MAX_IMAGE_BYTES) {
      clearChartDraft();return null;
    }
    return draft;
  }catch{return null;}
}
export function clearChartDraft():void{
  if(typeof window==="undefined")return;
  try{window.sessionStorage.removeItem(KEY);}catch{}
}
/** Convert any decodable local image to WebP, stripping source metadata. */
export async function captureUploadedImage(file:File,symbol:string,timeframe:string):Promise<CommunityChartDraft>{
  assertBrowser();
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>8_388_608)
    throw new Error("CHART_FILE_UNSUPPORTED");
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    if(image.naturalWidth<200||image.naturalHeight<150)
      throw new Error("CHART_IMAGE_TOO_SMALL");
    const factor=Math.min(1,1400/image.naturalWidth,1100/image.naturalHeight);
    const width=Math.round(image.naturalWidth*factor);
    const height=Math.round(image.naturalHeight*factor);
    const canvas=document.createElement("canvas");
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d",{alpha:false});
    if(!ctx)throw new Error("CHART_CANVAS_UNAVAILABLE");
    ctx.fillStyle="#0b0d10";ctx.fillRect(0,0,width,height);
    ctx.drawImage(image,0,0,width,height);
    const {dataUrl}=toWebp(canvas);
    return {dataUrl,symbol:normalizedSymbol(symbol),timeframe,
      capturedAt:new Date().toISOString(),observedCloseAt:null,
      sourceType:"local_image",width,height};
  }finally{URL.revokeObjectURL(url);}
}
/**
 * Capture only the real SVG rendered by Charts, not an illustrative chart.
 * Replaces CSS variables with computed actual SVG styles before rasterizing.
 */
export async function captureVisibleVetoChart(args:{
  symbol:string;timeframe:string;observedCloseTime:number|null;
  status:"READY"|"STALE"|"INSUFFICIENT";replay:boolean;
}):Promise<CommunityChartDraft>{
  assertBrowser();
  if(args.status!=="READY"||args.replay)throw new Error("CHART_CAPTURE_NOT_LIVE");
  const original=document.querySelector<SVGSVGElement>(".v17-price-canvas .v10-canvas svg.v10-chart");
  if(!original||Number(original.dataset["bars"])<10)throw new Error("CHART_CAPTURE_NO_OBSERVED_CANDLES");
  const rect=original.viewBox.baseVal;
  if(!(rect.width>200&&rect.height>150))throw new Error("CHART_CAPTURE_INVALID_VIEWPORT");
  const scale=Math.min(1,1320/rect.width,850/rect.height);
  const width=Math.round(rect.width*scale),chartHeight=Math.round(rect.height*scale);
  const height=chartHeight+82;
  const clone=original.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns","http://www.w3.org/2000/svg");
  clone.setAttribute("width",String(rect.width));
  clone.setAttribute("height",String(rect.height));
  const origNodes=[original,...Array.from(original.querySelectorAll("*"))];
  const cloneNodes=[clone,...Array.from(clone.querySelectorAll("*"))];
  const svgProperties=["fill","stroke","stroke-width","stroke-dasharray",
    "stroke-linecap","stroke-linejoin","opacity","fill-opacity","stroke-opacity",
    "font-family","font-size","font-weight","letter-spacing","text-anchor",
    "dominant-baseline","paint-order"];
  for(let i=0;i<origNodes.length;i++){
    const source=origNodes[i],target=cloneNodes[i];
    if(!(source instanceof SVGElement)||!(target instanceof SVGElement))continue;
    const computed=getComputedStyle(source);
    for(const property of svgProperties){
      const val=computed.getPropertyValue(property);
      if(val)target.style.setProperty(property,val);
    }
  }
  const svgBlob=new Blob([new XMLSerializer().serializeToString(clone)],{type:"image/svg+xml;charset=utf-8"});
  const blobUrl=URL.createObjectURL(svgBlob);
  try{
    const img=new Image();
    img.src=blobUrl;
    await img.decode();
    const canvas=document.createElement("canvas");
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d",{alpha:false});
    if(!ctx)throw new Error("CHART_CANVAS_UNAVAILABLE");
    ctx.fillStyle="#080a0d";ctx.fillRect(0,0,width,height);
    ctx.drawImage(img,0,0,width,chartHeight);
    const symbol=normalizedSymbol(args.symbol);
    const capturedAt=new Date().toISOString();
    ctx.fillStyle="#16191d";ctx.fillRect(0,chartHeight,width,82);
    ctx.fillStyle="#e4e8eb";ctx.font="bold 15px system-ui,sans-serif";
    ctx.fillText(`VETO CHARTS  /  ${symbol} · ${args.timeframe.toUpperCase()}`,17,chartHeight+28);
    ctx.fillStyle="#a6aeb8";ctx.font="12px system-ui,sans-serif";
    ctx.fillText(`CAPTURED ${capturedAt.slice(0,19).replace("T"," ")} UTC  ·  OBSERVED CHART, NOT VERIFIED OUTCOME`,17,chartHeight+53);
    const {dataUrl}=toWebp(canvas);
    return {dataUrl,symbol,timeframe:args.timeframe,capturedAt,
      observedCloseAt:args.observedCloseTime==null?null:new Date(args.observedCloseTime).toISOString(),
      sourceType:"charts_capture",width,height};
  }finally{URL.revokeObjectURL(blobUrl);}
}
