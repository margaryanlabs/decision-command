import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Film, Image as ImageIcon, ShieldCheck, Sparkles } from "lucide-react";
import { relatedGenesisMind, type GenesisPersonalStar } from "./genesis-your-star";
import "./genesis-motion-card.css";

const WIDTH = 540;
const HEIGHT = 960;
const DURATION = 6500;
type ExportStatus = "idle" | "recording" | "complete" | "unsupported" | "error";

function roundedText(ctx: CanvasRenderingContext2D, text: string, width: number, fontSize: number) {
  const lines: string[] = [];
  const paragraphs = text.split("\n");
  ctx.font = `600 ${fontSize}px system-ui,-apple-system,Arial,sans-serif`;
  for (const paragraph of paragraphs) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (!word) continue;
      // Split exceptionally long, unbroken words without letting them escape the card.
      const segments: string[] = [];
      let segment = "";
      for (const char of Array.from(word)) {
        if (segment && ctx.measureText(segment + char).width > width) {
          segments.push(segment);
          segment = char;
        } else segment += char;
      }
      if (segment) segments.push(segment);
      for (const piece of segments) {
        const proposal = line ? line + " " + piece : piece;
        if (line && ctx.measureText(proposal).width > width) { lines.push(line); line = piece; }
        else line = proposal;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawMotionCard(
  ctx: CanvasRenderingContext2D,
  timeMs: number,
  star: GenesisPersonalStar,
  mind: ReturnType<typeof relatedGenesisMind>,
  ru: boolean,
) {
  const t = Math.max(0,Math.min(1,timeMs/DURATION));
  ctx.clearRect(0,0,WIDTH,HEIGHT);
  const bg=ctx.createLinearGradient(0,0,WIDTH,HEIGHT);
  bg.addColorStop(0,"#19191e");bg.addColorStop(0.55,"#0c0f15");bg.addColorStop(1,"#17151a");
  ctx.fillStyle=bg;ctx.fillRect(0,0,WIDTH,HEIGHT);

  const glow=ctx.createRadialGradient(295,310,0,270,310,380);
  glow.addColorStop(0,"rgba(218,108,85,0.22)");
  glow.addColorStop(0.65,"rgba(187,68,62,0.05)");
  glow.addColorStop(1,"rgba(187,68,62,0)");
  ctx.fillStyle=glow;ctx.fillRect(0,0,WIDTH,720);

  // Fixed, deterministic particle field: no fake paid participant count.
  for(let i=0;i<100;i++){
    const x=30+((i*97.71)%475);
    const y=55+((i*71.39)%620);
    const depth=0.1+(i%7)/10;
    const alpha=(0.10+depth*0.3)*(0.85+0.15*Math.sin(timeMs*.0015+i));
    ctx.fillStyle=`rgba(251,207,187,${alpha})`;
    ctx.beginPath();ctx.arc(x,y,0.6+depth*1.3,0,Math.PI*2);ctx.fill();
  }
  ctx.strokeStyle="rgba(240,170,149,.20)";ctx.lineWidth=1;
  ctx.beginPath();ctx.ellipse(275,314,185,95,.46,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.ellipse(275,314,177,177,0,0,Math.PI*2);ctx.stroke();
  const rotation=timeMs*.00018;
  for(let i=0;i<55;i++){
    const a=(i*2.39996)+rotation;
    const latitude=Math.acos(1-2*(i+.5)/55);
    const x=275+162*Math.sin(latitude)*Math.cos(a);
    const y=314+162*Math.cos(latitude);
    ctx.beginPath();ctx.arc(x,y,1.4,0,Math.PI*2);
    ctx.fillStyle="rgba(244,182,166,.55)";ctx.fill();
  }
  const rise=Math.min(1,Math.max(0,(t-0.08)/0.4));
  const pulse=1+Math.sin(timeMs*.004)*0.15;
  const starX=275+(1-rise)*-67;
  const starY=314+(1-rise)*46;
  const starGlow=ctx.createRadialGradient(starX,starY,0,starX,starY,90*pulse);
  starGlow.addColorStop(0,`rgba(255,233,213,${.42*rise})`);
  starGlow.addColorStop(.21,`rgba(242,160,138,${.2*rise})`);
  starGlow.addColorStop(1,"rgba(229,121,96,0)");
  ctx.fillStyle=starGlow;ctx.beginPath();ctx.arc(starX,starY,90*pulse,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=`rgba(254,216,200,${.7*rise})`;
  ctx.beginPath();ctx.arc(starX,starY,17*pulse,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle=`rgba(255,237,221,${rise})`;
  ctx.beginPath();ctx.arc(starX,starY,5.8,0,Math.PI*2);ctx.fill();

  ctx.fillStyle="#faeae2";ctx.textBaseline="top";ctx.font="800 27px system-ui,-apple-system,Arial,sans-serif";
  ctx.fillText("VETO",38,35);
  ctx.fillStyle="#d89a8b";ctx.font="700 14px system-ui,-apple-system,Arial,sans-serif";
  ctx.fillText("/ GENESIS",121,43);
  ctx.textAlign="right";ctx.font="11px ui-monospace,monospace";ctx.fillStyle="#ab9796";
  ctx.fillText("YOUR STAR / PREVIEW",WIDTH-38,47);ctx.textAlign="left";

  const reveal=Math.max(0,Math.min(1,(t-.28)/.26));
  ctx.globalAlpha=reveal;
  ctx.fillStyle="#d7a69a";ctx.font="700 13px system-ui,Arial,sans-serif";
  ctx.fillText(ru?"ТВОЯ МЫСЛЬ":"YOUR PRINCIPLE",38,555);
  const length=star.message.length;
  let fontSize=length>210?24:length>140?29:length>75?35:43;
  let lines=roundedText(ctx,star.message,WIDTH-78,fontSize);
  while(lines.length*fontSize*1.28>255 && fontSize>19){
    fontSize-=2;lines=roundedText(ctx,star.message,WIDTH-78,fontSize);
  }
  ctx.fillStyle="#f9f3ef";ctx.font=`600 ${fontSize}px system-ui,-apple-system,Arial,sans-serif`;
  for(let i=0;i<lines.length;i++){
    if (i*fontSize*1.28>250) break;
    ctx.fillText(lines[i]!,38,587+i*fontSize*1.28);
  }
  ctx.globalAlpha=1;
  const footerY=860;
  ctx.beginPath();ctx.moveTo(38,footerY);ctx.lineTo(WIDTH-38,footerY);ctx.strokeStyle="#544447";ctx.stroke();
  ctx.fillStyle="#ede2dc";ctx.font="600 18px system-ui,-apple-system,Arial,sans-serif";
  ctx.fillText(star.author.slice(0,50),38,footerY+23);
  ctx.fillStyle="#bfa4a0";ctx.font="11px system-ui,-apple-system,Arial,sans-serif";
  ctx.fillText((ru?"Идея для размышления: ":"Explore the thinking of: ")+mind.name,38,footerY+53);
  ctx.fillStyle="#8e898d";ctx.font="11px system-ui,-apple-system,Arial,sans-serif";
  ctx.fillText(ru?"ЛИЧНЫЙ ПРЕДПРОСМОТР · НЕ ЗАРЕГИСТРИРОВАНО":"PERSONAL PREVIEW · NOT REGISTERED",38,HEIGHT-26);
}

function downloadBlob(blob: Blob, filename: string) {
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement("a");
  anchor.href=url;anchor.download=filename;
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  // Delay revocation to avoid blank downloads on mobile browsers.
  window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
}

export function GenesisMotionCard({ star, ru }: { star: GenesisPersonalStar; ru: boolean }) {
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const recorderRef=useRef<MediaRecorder|null>(null);
  const stopTimerRef=useRef<number|null>(null);
  const [status,setStatus]=useState<ExportStatus>("idle");
  const [format,setFormat]=useState("");
  const mind=useMemo(()=>relatedGenesisMind(star),[star]);
  const previewStarted=useRef(0);

  useEffect(()=>{
    const canvas=canvasRef.current;
    const ctx=canvas?.getContext("2d");
    if(!canvas||!ctx)return;
    let frame=0;
    let visible=true;
    let reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion=(event:MediaQueryListEvent)=>{reduced=event.matches;drawMotionCard(ctx,reduced?5300:performance.now()-previewStarted.current,star,mind,ru);};
    previewStarted.current=performance.now();
    const observer=typeof IntersectionObserver==="undefined"?null:new IntersectionObserver(([entry])=>{visible=!!entry?.isIntersecting;},{rootMargin:"140px"});
    observer?.observe(canvas);
    let previous=0;
    function tick(now:number){
      if(!ctx)return;
      if(reduced){drawMotionCard(ctx,5300,star,mind,ru);return;}
      if(visible&&now-previous>32){drawMotionCard(ctx,(now-previewStarted.current)%DURATION,star,mind,ru);previous=now;}
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    motion.addEventListener("change",onMotion);
    return ()=>{
      cancelAnimationFrame(frame);
      observer?.disconnect();
      motion.removeEventListener("change",onMotion);
    };
  },[star,mind,ru]);

  useEffect(()=>()=>{if(stopTimerRef.current!==null)clearTimeout(stopTimerRef.current);if(recorderRef.current?.state!=="inactive")recorderRef.current?.stop();},[]);

  function savePng(){
    const canvas=document.createElement("canvas");canvas.width=WIDTH;canvas.height=HEIGHT;
    const ctx=canvas.getContext("2d");if(!ctx)return;
    drawMotionCard(ctx,5500,star,mind,ru);
    canvas.toBlob(blob=>{if(blob)downloadBlob(blob,"veto-genesis-your-star.png");else setStatus("error");},"image/png");
  }

  async function record(){
    if(status==="recording")return;
    const canvas=canvasRef.current;
    if(!canvas||typeof MediaRecorder==="undefined"||!canvas.captureStream){
      setStatus("unsupported");return;
    }
    const mime=["video/mp4;codecs=avc1.42E01E","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"]
      .find(option=>MediaRecorder.isTypeSupported(option));
    if(!mime){setStatus("unsupported");return;}
    try{
      // Export canvas in its natural 9:16 format; never export screenshots of DOM/private records.
      const exportCanvas=document.createElement("canvas");
      exportCanvas.width=WIDTH;exportCanvas.height=HEIGHT;
      const context=exportCanvas.getContext("2d");
      if(!context){setStatus("unsupported");return;}
      const stream=exportCanvas.captureStream(30);
      const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2_400_000});
      recorderRef.current=recorder;
      setStatus("recording");setFormat("");
      const parts:BlobPart[]=[];
      let finished=false;
      let drawingFrame=0;
      const started=performance.now();
      const drawFrame=(now:number)=>{
        drawMotionCard(context,Math.min(now-started,DURATION),star,mind,ru);
        if(!finished)drawingFrame=requestAnimationFrame(drawFrame);
      };
      drawMotionCard(context,0,star,mind,ru);
      recorder.ondataavailable=e=>{if(e.data.size>0)parts.push(e.data);};
      recorder.onerror=()=>{finished=true;cancelAnimationFrame(drawingFrame);setStatus("error");};
      recorder.onstop=()=>{
        finished=true;cancelAnimationFrame(drawingFrame);
        stream.getTracks().forEach(track=>track.stop());
        recorderRef.current=null;
        if(parts.length===0){setStatus("error");return;}
        const actualMime=recorder.mimeType||mime;
        const ext=actualMime.includes("mp4")?"mp4":"webm";
        const blob=new Blob(parts,{type:actualMime});
        downloadBlob(blob,`veto-genesis-your-star.${ext}`);
        setFormat(ext.toUpperCase());setStatus("complete");
      };
      recorder.start(400);
      drawingFrame=requestAnimationFrame(drawFrame);
      stopTimerRef.current=window.setTimeout(()=>{
        stopTimerRef.current=null;
        if(recorder.state!=="inactive")recorder.stop();
      },DURATION);
    }catch{setStatus("error");}
  }

  return <section className="vg-motion-studio" aria-label={ru?"Your Star видеокарточка":"Your Star motion card"}>
    <div className="vg-motion-copy">
      <div className="vg-label">GENESIS / MOTION STUDIO</div>
      <h3>{ru?"Твоя мысль. Твоя звезда. Твой момент.":"Your words. Your star. Your moment."}</h3>
      <p>{ru
        ?"Сфера находит личную точку и связывает её с принципом известного мыслителя. Можно сохранить вертикальную анимацию для Stories — без публикации на сервере."
        :"A private star links your words to an editorial principle. Save a vertical animation for Stories without uploading your message."}</p>
      <div className="vg-motion-match"><Sparkles size={17}/>
        <div><strong>{ru?"Принцип для размышления":"A principle to explore"}</strong><span>{mind.name} · {mind.principle[ru?"ru":"en"]}</span></div>
      </div>
      <div className="vg-motion-actions">
        <button type="button" className="vg-button vg-button-primary" disabled={status==="recording"} onClick={record}>
          <Film size={16}/>{status==="recording"?(ru?"Создаём видео…":"Creating video…"):(ru?"Сохранить видео 9:16":"Save motion video 9:16")}
        </button>
        <button type="button" className="vg-button vg-button-ghost" onClick={savePng}><ImageIcon size={16}/>{ru?"Сохранить PNG":"Save PNG"}</button>
      </div>
      {status==="complete"&&<p role="status" className="vg-motion-feedback">{ru?`Видео сохранено в ${format}. Его можно добавить в Stories.`:`Video downloaded as ${format} for Stories.`}</p>}
      {status==="unsupported"&&<p role="status" className="vg-motion-feedback">{ru?"Этот браузер не поддерживает запись видео из Canvas. PNG доступен.":"Your browser cannot record canvas video. PNG is available."}</p>}
      {status==="error"&&<p role="alert" className="vg-motion-feedback">{ru?"Не удалось сохранить видео. Используй PNG или попробуй другой браузер.":"Couldn't export video. Try PNG or another browser."}</p>}
      <p className="vg-motion-privacy"><ShieldCheck size={14}/>{ru?"Всё создаётся локально. Никакой оплаченной звезды или гарантированного номера Genesis.":"Rendered on your device; this is not a paid or reserved Genesis star."}</p>
    </div>
    <div className="vg-motion-preview">
      <div className="vg-motion-phone"><canvas width={WIDTH} height={HEIGHT} ref={canvasRef} role="img" aria-label={ru?"Анимированный предпросмотр твоей истории":"Animated preview of your story"}/></div>
      <span>9:16 · {ru?"ФОРМАТ STORIES":"STORY FORMAT"}</span>
      <Download size={17}/>
    </div>
  </section>;
}
