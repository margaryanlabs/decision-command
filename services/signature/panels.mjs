// Sandboxed frames have opaque origins. SameSite cookies must never be relaxed
// to make their scripts work. Only inline known, digest-verified R19 dependencies.
const allowed = new Set(["utilities.css","system.css","signature.css","lucide.js","system.js","plan.js","orbit.js"]);
const pattern = /<link rel="stylesheet" href="\/assets\/panels\/([a-z]+\.css)">|<script( defer)? src="\/assets\/panels\/([a-z]+\.js)"><\/script>/g;
const font = "/assets/genesis/manrope-latin.woff2";

export async function embedPanel(html, read) {
  const files = [...new Set(Array.from(html.matchAll(pattern),m=>m[1]||m[3]))];
  if (!files.includes("system.js") || files.some(file=>!allowed.has(file))) throw Error("unrecognized panel");
  const sources = new Map(await Promise.all(files.map(async file=>{
    const resource = await read("/assets/panels/"+file);
    if (!resource.ok) throw Error("panel asset unavailable");
    const text = await resource.text();
    if (!text || /<\/(?:script|style)/i.test(text)) throw Error("invalid panel asset");
    return [file,text];
  })));
  let tail = "";
  let result = html.replace(pattern,(_,css,defer,js)=>{
    if (css) return "<style>"+sources.get(css)+"</style>";
    const tag = "<script>"+sources.get(js)+"\n</script>";
    if (!defer) return tag;
    tail += tag;
    return "";
  });
  if (result.includes(font)) {
    const r = await read(font);
    if (!r.ok) throw Error("missing font");
    const bytes = new Uint8Array(await r.arrayBuffer());
    let binary = "";
    for (let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    result=result.replaceAll(font,"data:font/woff2;base64,"+btoa(binary));
  }
  if (!result.includes("</body>") || result.includes('src="/assets/panels/') ||
      result.includes('href="/assets/panels/')) throw Error("incomplete panel");
  return result.replace("</body>",()=>tail+"</body>");
}
