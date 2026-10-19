import type { GenesisMind } from "./genesis-orb-minds";

/**
 * Standalone, browser-local vertical PNG for social sharing.
 * The artwork prominently labels the text as an EDITORIAL PARAPHRASE:
 * historical figures are not depicted as VETO users or endorsers.
 */
const WIDTH = 1080;
const HEIGHT = 1920;

export type GenesisQuoteCardLanguage = "ru" | "en";

export type GenesisQuoteCardContext = {
  width: number;
  height: number;
  mind: GenesisMind;
  language: GenesisQuoteCardLanguage;
};

export function wrapEditorialThought(
  ctx: Pick<CanvasRenderingContext2D,"measureText">,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let line = "";
  const pushWord = (word: string) => {
    const candidate = line ? line + " " + word : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = candidate;
  };
  for (const word of text.trim().split(/\s+/)) {
    if (ctx.measureText(word).width <= maxWidth) {
      pushWord(word);
      continue;
    }
    // Preserve long Armenian/Russian/English words safely at all output sizes.
    let segment = "";
    for (const char of Array.from(word)) {
      if (segment && ctx.measureText(segment + char).width > maxWidth) {
        pushWord(segment);
        segment = char;
      } else segment += char;
    }
    if (segment) pushWord(segment);
  }
  if (line) lines.push(line);
  return lines;
}

export function renderGenesisQuoteArt(
  ctx: CanvasRenderingContext2D,
  {width,height,mind,language}: GenesisQuoteCardContext
) {
  const ru = language === "ru";
  const scale = Math.min(width / WIDTH, height / HEIGHT);
  ctx.clearRect(0,0,width,height);
  ctx.save();
  ctx.scale(scale,scale);
  const bg = ctx.createLinearGradient(0,0,WIDTH,HEIGHT);
  bg.addColorStop(0,"#17151a");
  bg.addColorStop(.55,"#0b0f15");
  bg.addColorStop(1,"#1a131a");
  ctx.fillStyle=bg;
  ctx.fillRect(0,0,WIDTH,HEIGHT);

  const atmosphere=ctx.createRadialGradient(540,440,20,540,440,550);
  atmosphere.addColorStop(0,"rgba(236,141,109,.24)");
  atmosphere.addColorStop(.55,"rgba(178,78,75,.045)");
  atmosphere.addColorStop(1,"rgba(178,78,75,0)");
  ctx.fillStyle=atmosphere;ctx.fillRect(0,0,WIDTH,1100);

  // A unique editorial constellation, *not* real people, customers or trade signals.
  for(let i=0;i<155;i++){
    const x=75+((i*317.79)%930);
    const y=115+((i*173.42)%845);
    const depth=((i*23)%19)/18;
    ctx.fillStyle=`rgba(252,212,187,${.14+depth*.43})`;
    ctx.beginPath();ctx.arc(x,y,.6+depth*1.7,0,Math.PI*2);ctx.fill();
  }
  ctx.strokeStyle="rgba(244,174,151,.24)";
  ctx.lineWidth=1.1;
  for(let i=0;i<3;i++){
    ctx.beginPath();
    ctx.ellipse(540,445,310-i*19,197+i*36,-.57+i*.32,0,Math.PI*2);
    ctx.stroke();
  }
  const glow=ctx.createRadialGradient(547,450,0,547,450,170);
  glow.addColorStop(0,"rgba(255,222,189,.74)");
  glow.addColorStop(.13,"rgba(237,156,130,.23)");
  glow.addColorStop(1,"rgba(233,124,101,0)");
  ctx.fillStyle=glow;
  ctx.beginPath();ctx.arc(547,450,170,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#ffe9d6";ctx.beginPath();ctx.arc(547,450,8,0,Math.PI*2);ctx.fill();

  ctx.textAlign="left";
  ctx.textBaseline="top";
  ctx.fillStyle="#f7ebe3";
  ctx.font="800 57px system-ui,Arial,sans-serif";
  ctx.fillText("VETO",80,68);
  ctx.fillStyle="#dfa898";
  ctx.font="700 24px system-ui,Arial,sans-serif";
  ctx.fillText("/ GENESIS",261,84);
  ctx.textAlign="right";
  ctx.fillStyle="#bba5a0";
  ctx.font="700 19px ui-monospace,Consolas,monospace";
  ctx.fillText("THE MINDS ARCHIVE",1000,87);
  ctx.textAlign="left";

  ctx.fillStyle="#e2a796";
  ctx.font="700 23px ui-monospace,Consolas,monospace";
  ctx.fillText(ru ? "МЫСЛЬ, КОТОРАЯ ОСТАЁТСЯ" : "AN IDEA THAT ENDURES",84,1055);
  ctx.fillStyle="#faf0e9";
  ctx.font="600 71px system-ui,Arial,sans-serif";
  const names=wrapEditorialThought(ctx,mind.name,WIDTH-170);
  names.forEach((line,i)=>ctx.fillText(line,80,1133+i*82));

  const principle=mind.principle[language];
  let fontSize=59;
  let lines:string[]=[];
  do {
    ctx.font=`540 ${fontSize}px system-ui,Arial,sans-serif`;
    lines=wrapEditorialThought(ctx,principle,920);
    if(lines.length*fontSize*1.35<=365)break;
    fontSize-=3;
  }while(fontSize>35);
  ctx.fillStyle="#fff2ea";
  const textY=1295+(names.length-1)*77;
  const lineHeight=fontSize*1.35;
  lines.forEach((line,i)=>ctx.fillText(line,80,textY+i*lineHeight));

  ctx.strokeStyle="rgba(240,176,153,.30)";
  ctx.beginPath();ctx.moveTo(80,1773);ctx.lineTo(1000,1773);ctx.stroke();
  ctx.fillStyle="#f3c0b0";
  ctx.font="700 21px ui-monospace,Consolas,monospace";
  ctx.fillText(ru?"VETO · РЕДАКЦИОННЫЙ ПЕРЕСКАЗ":"VETO · EDITORIAL PARAPHRASE",80,1800);
  ctx.fillStyle="#aaa0a5";
  ctx.font="21px system-ui,Arial,sans-serif";
  ctx.fillText(ru?"Не дословная цитата. Не одобрение VETO автором.":"Not a verbatim quote or an endorsement of VETO.",80,1836);
  ctx.fillStyle="#8d848b";
  ctx.font="19px ui-monospace,Consolas,monospace";
  ctx.fillText("GENESIS · PRIVATE EDITORIAL ARCHIVE",80,1880);

  ctx.restore();
}

export async function exportGenesisQuoteCard(
  mind:GenesisMind,
  language:GenesisQuoteCardLanguage,
):Promise<Blob>{
  if(typeof document==="undefined")throw Error("Browser export unavailable");
  const canvas=document.createElement("canvas");
  canvas.width=WIDTH;canvas.height=HEIGHT;
  const context=canvas.getContext("2d");
  if(!context)throw Error("Canvas unavailable");
  renderGenesisQuoteArt(context,{width:WIDTH,height:HEIGHT,mind,language});
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png"));
  if(!blob)throw Error("PNG export unavailable");
  return blob;
}
