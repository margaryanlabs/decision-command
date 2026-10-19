import { useEffect, useRef } from "react";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { relatedGenesisMind, type GenesisPersonalStar } from "./genesis-your-star";

export function GenesisPersonalInsight({star,ru,onClose}:{
  star:GenesisPersonalStar;ru:boolean;onClose:()=>void;
}){
  const ref=useRef<HTMLElement>(null);
  const mind=relatedGenesisMind(star);
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    ref.current?.querySelector<HTMLButtonElement>(".vg-your-star-insight-top button")?.focus();
    function keys(event:KeyboardEvent){
      if(event.key==="Escape"){event.preventDefault();onClose();}
      if(event.key==="Tab"&&ref.current){
        const nodes=Array.from(ref.current.querySelectorAll<HTMLElement>("button,a[href]"));
        if(!nodes.length)return;
        const first=nodes[0]!,last=nodes[nodes.length-1]!;
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    }
    document.addEventListener("keydown",keys);
    return()=>{document.removeEventListener("keydown",keys);previous?.focus();};
  },[onClose]);
  return <>
    <button type="button" className="vg-mind-scrim" tabIndex={-1} aria-label={ru?"Закрыть":"Close"} onClick={onClose}/>
    <aside ref={ref} role="dialog" aria-modal="true" className="vg-your-star-insight" aria-label={ru?"Моя звезда Genesis":"My Genesis star"}>
      <div className="vg-your-star-insight-top"><span><Sparkles size={15}/> YOUR STAR / PERSONAL PREVIEW</span>
        <button type="button" aria-label={ru?"Закрыть карточку":"Close card"} onClick={onClose}><X size={17}/></button>
      </div>
      <h3>{ru?"Ты — часть идеи.":"Your voice matters."}</h3>
      <p>{star.author}</p>
      <blockquote>“{star.message}”</blockquote>
      <div className="vg-your-star-match">
        <span>{ru?"ПРИНЦИП ДЛЯ РАЗМЫШЛЕНИЯ":"A PRINCIPLE TO EXPLORE"}</span>
        <strong>{mind.name}</strong>
        <p>{mind.principle[ru?"ru":"en"]}</p>
      </div>
      <p>{ru?"Связь основана на простом подборе тем в тексте, а не на AI-анализе. Это локальный предпросмотр — никакая звезда не оплачена и не зарегистрирована.":"The related thinker is chosen using a simple on-device theme match, not AI analysis. This is a private preview; no paid or registered star has been created."}</p>
      <a className="vg-button vg-button-primary" href="#genesis-motion" onClick={onClose}>
        {ru?"Создать Motion Card":"Create motion card"} <ArrowRight size={16}/>
      </a>
    </aside>
  </>;
}
