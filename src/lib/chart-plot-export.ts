const svgStyles = [
  "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin",
  "opacity", "fill-opacity", "stroke-opacity", "font-family", "font-size", "font-weight",
  "letter-spacing", "text-anchor", "dominant-baseline", "paint-order",
];

export function serializeChartPlot(original: SVGSVGElement, label?: string): Blob {
  const clone = original.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(original.viewBox.baseVal.width));
  clone.setAttribute("height", String(original.viewBox.baseVal.height));
  const sources = [original, ...original.querySelectorAll("svg *")];
  const targets = [clone, ...clone.querySelectorAll("svg *")];
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i];
    const target = targets[i];
    if (!(source instanceof SVGElement) || !(target instanceof SVGElement)) continue;
    const computed = getComputedStyle(source);
    for (const property of svgStyles) {
      const value = computed.getPropertyValue(property);
      if (value && !value.includes("url(")) target.style.setProperty(property, value);
    }
    for (const attribute of [...target.attributes]) {
      if (/^on/i.test(attribute.name) || (/(?:^|:)href$/.test(attribute.name) && !attribute.value.startsWith("#")))
        target.removeAttribute(attribute.name);
    }
  }
  clone.querySelectorAll("script, foreignObject, image, a, style, animate, set").forEach(el => el.remove());
  if (label) {
    const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
    title.textContent = label;
    clone.prepend(title);
  }
  return new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" });
}

export async function downloadChartPlot(original: SVGSVGElement, options: {
  format: "png" | "svg"; market: string; timeframe: string; closedAt: number; source: string; background: string;
}) {
  const label = options.market + " · " + options.timeframe + " · " + options.source +
    " · " + new Date(options.closedAt).toISOString();
  const svg = serializeChartPlot(original, label);
  const source = URL.createObjectURL(svg);
  let download = source;
  try {
    if (options.format === "png") {
      const img = new Image();
      img.src = source;
      await img.decode();
      const { width, height } = original.viewBox.baseVal;
      const scale = Math.min(2, 2400 / Math.max(width, height));
      if (!(width > 0 && height > 0 && scale > 0)) throw new Error("PLOT_UNAVAILABLE");
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale) + 36;
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("PLOT_UNAVAILABLE");
      context.fillStyle = options.background;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(img, 0, 0, canvas.width, canvas.height - 36);
      context.fillStyle = options.background === "#fff" ? "#14181d" : "#eee";
      context.font = "12px system-ui";
      context.fillText(label, 12, canvas.height - 13, canvas.width - 24);
      const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error("PLOT_UNAVAILABLE")), "image/png",
      ));
      download = URL.createObjectURL(png);
    }
    const anchor = document.createElement("a");
    anchor.href = download;
    anchor.download = "veto-" + options.market.replace(/[^\w.-]/g,"-") + "-" + options.timeframe + "." + options.format;
    anchor.click();
  } finally {
    setTimeout(() => {
      URL.revokeObjectURL(source);
      if (download !== source) URL.revokeObjectURL(download);
    }, 10_000);
  }
}

/** Export actual native Canvas pixels, not a recreated price series. */
export async function downloadNativeChartPlot(bitmap:HTMLCanvasElement,options:{
  market:string;timeframe:string;closedAt:number;source:string;background:string;
}){
  if(!Number.isSafeInteger(options.closedAt)||bitmap.width<1||bitmap.height<1)throw new Error("PLOT_UNAVAILABLE");
  const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale)+36;
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw new Error("PLOT_UNAVAILABLE");
  ctx.fillStyle=options.background;ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height-36);
  ctx.fillStyle=options.background==="#fff"?"#14181d":"#eee";
  ctx.font="12px system-ui";
  const label=options.market+" · "+options.timeframe+" · "+options.source+" · "+new Date(options.closedAt).toISOString();
  ctx.fillText(label,12,canvas.height-13,canvas.width-24);
  const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PLOT_UNAVAILABLE")),"image/png"));
  const url=URL.createObjectURL(png);
  try{
    const anchor=document.createElement("a");anchor.href=url;
    anchor.download="veto-"+options.market.replace(/[^\w.-]/g,"-")+"-"+options.timeframe+"-canvas.png";
    anchor.click();
  }finally{setTimeout(()=>URL.revokeObjectURL(url),10000);}
}
