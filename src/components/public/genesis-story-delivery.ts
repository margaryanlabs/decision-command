/**
 * Story delivery is a direct user action. Calling navigator.share with a
 * pre-rendered PNG avoids losing the transient user gesture while awaiting Canvas.
 */
export type GenesisStoryDelivery = "shared" | "downloaded" | "cancelled";

export function beginGenesisStoryDownload(blob: Blob, filename: string): void {
  if(typeof document==="undefined")throw new Error("Browser download unavailable");
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement("a");
  anchor.href=url;
  anchor.download=filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
}

export async function shareGenesisStoryImage(
  blob: Blob,
  filename: string,
  title: string,
): Promise<GenesisStoryDelivery> {
  if(typeof navigator === "undefined")throw new Error("Browser sharing unavailable");
  const file=new File([blob],filename,{type:"image/png"});
  const supportsNative = typeof navigator.share==="function" &&
    (typeof navigator.canShare!=="function" || navigator.canShare({files:[file]}));
  if(supportsNative){
    try{
      // No await before this call: mobile browser activation must still be alive.
      await navigator.share({title,files:[file]});
      return "shared";
    }catch(err){
      if(err instanceof Error && err.name==="AbortError")return "cancelled";
      // A failed native file share is not a dead end. Download the exact PNG.
    }
  }
  beginGenesisStoryDownload(blob,filename);
  return "downloaded";
}
