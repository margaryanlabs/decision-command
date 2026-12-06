import React,{useEffect,useRef} from 'react';
import {VetoMark} from './signature-core.jsx';
import {VETO_BRAND} from './mobile-brand.mjs';
import {WELCOME_STAGES,nextWelcome} from './first-experience.mjs';
const copy={
 en:{
  intelligence:['Intelligence, reimagined.','VETO brings financial research into one workspace. AI access depends on your account and available research sources.'],
  markets:['See beyond the chart.','Explore market workspaces and charts. Live data depends on source availability.'],
  continuity:['Your intelligence evolves.','Explore the available research tools. Personal research requires a verified VETO ID and enabled access.'],
  access:['Your VETO experience.','Explore the interface as a guest, or sign in to your existing VETO account.'],
  next:'Continue',skip:'Skip',guest:'Explore as guest',login:'Sign in or create account',create:'Create VETO ID on website',lang:'Language',theme:'Appearance',light:'Light',dark:'Dark',identityDisabled:'Account access is not enabled in this build.'
 },
 ru:{
  intelligence:['Интеллект по-новому.','VETO объединяет финансовые исследования в одном пространстве. Доступ к AI зависит от аккаунта и доступных источников.'],
  markets:['Смотрите за пределы графика.','Изучайте рынки и графики. Актуальность данных зависит от доступности источников.'],
  continuity:['Ваш интеллект развивается.','Изучайте доступные инструменты исследований. Для персональных исследований нужны подтверждённый VETO ID и активный доступ.'],
  access:['Ваше пространство VETO.','Познакомьтесь с интерфейсом как гость или войдите в существующий аккаунт VETO.'],
  next:'Продолжить',skip:'Пропустить',guest:'Войти как гость',login:'Войти или создать аккаунт',create:'Создать VETO ID на сайте',lang:'Язык',theme:'Оформление',light:'Светлая',dark:'Тёмная',identityDisabled:'В этой сборке вход в аккаунт не активирован.'
 }
};
// Decorative conceptual illustrations only: no market quotes, live activity or saved research.
function WelcomeScene({stage}){
 if(stage==='markets')return <div className="mfe-art" data-welcome-art="markets" aria-hidden="true"><svg viewBox="0 0 240 132" fill="none"><rect x="19" y="13" width="202" height="106" rx="12" className="mfe-art-frame"/><path d="M32 40H208M32 66H208M32 92H208" className="mfe-art-grid"/><g className="mfe-art-neutral"><path d="M48 74V103M76 49V89M104 58V98M132 30V75M160 46V86M188 24V60"/><rect x="42" y="82" width="12" height="12" rx="2"/><rect x="70" y="58" width="12" height="20" rx="2"/><rect x="98" y="72" width="12" height="14" rx="2"/><rect x="126" y="40" width="12" height="22" rx="2"/><rect x="154" y="57" width="12" height="17" rx="2"/><rect x="182" y="32" width="12" height="17" rx="2"/></g><path d="M36 96L76 76L104 83L132 55L160 68L201 36" className="mfe-art-accent"/></svg></div>;
 if(stage==='continuity')return <div className="mfe-art" data-welcome-art="continuity" aria-hidden="true"><svg viewBox="0 0 240 132" fill="none"><path d="M54 66H186M120 34V100" className="mfe-art-grid"/><rect x="23" y="45" width="50" height="42" rx="8" className="mfe-art-frame"/><rect x="167" y="45" width="50" height="42" rx="8" className="mfe-art-frame"/><path d="M34 58H61M34 68H55M178 58H205M178 68H197" className="mfe-art-neutral"/><circle cx="120" cy="66" r="31" className="mfe-art-frame"/><circle cx="120" cy="66" r="21" className="mfe-art-accent"/><path d="M110 66L117 73L131 58" className="mfe-art-accent"/><circle cx="120" cy="24" r="4" className="mfe-art-neutral"/><circle cx="120" cy="108" r="4" className="mfe-art-neutral"/></svg></div>;
 return <div className="mfe-art" data-welcome-art={stage} aria-hidden="true"><div className="mfe-symbol"><VetoMark/></div></div>;
}
export function FirstExperience({stage,onStage,onFinish,lang,onLanguage,light,onTheme,identityState}){
 const dialog=useRef(null),heading=useRef(null);
 const c=copy[lang]??copy.en,access=stage==='access',index=WELCOME_STAGES.indexOf(stage);
 useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close()}},[]);
 useEffect(()=>{heading.current?.focus({preventScroll:true})},[stage]);
 if(index<0)return null;
 return <dialog ref={dialog} className="first-experience" data-first-experience={stage} aria-labelledby="first-experience-title" onCancel={e=>{e.preventDefault();onFinish('guest')}}>
  <div className="mfe-layout">
   <div className="mfe-top"><span>{VETO_BRAND.name.toUpperCase()}</span><div><button type="button" aria-label={c.lang} onClick={onLanguage}>{lang.toUpperCase()}</button><button type="button" aria-label={c.theme} aria-pressed={light} onClick={onTheme}>{light?c.dark:c.light}</button></div></div>
   <div className="mfe-scene" key={stage}><WelcomeScene stage={stage}/><p className="mfe-kicker">{VETO_BRAND.system.toUpperCase()}</p><h1 id="first-experience-title" ref={heading} tabIndex={-1}>{c[stage][0]}</h1><p>{c[stage][1]}</p></div>
   <div className="mfe-bottom">
    {!access?<><div className="mfe-progress" role="progressbar" aria-label={lang==='ru'?'Знакомство':'Introduction'} aria-valuemin={1} aria-valuemax={3} aria-valuenow={index+1}>{WELCOME_STAGES.slice(0,3).map((s,i)=><span key={s} data-current={i===index}/>)}</div><button type="button" className="primary" onClick={()=>onStage(nextWelcome(stage))}>{c.next}</button><button type="button" onClick={()=>onFinish('guest')}>{c.skip}</button></>:<>{identityState==='signed-out'?<><button type="button" className="primary" onClick={()=>onFinish('sign-in')}>{c.login}</button><a href="https://vetointelligence.com/register" target="_blank" rel="noopener noreferrer">{c.create}</a></>:identityState==='disabled'?<p>{c.identityDisabled}</p>:null}<button type="button" className={identityState==='signed-out'?'':'primary'} onClick={()=>onFinish('guest')}>{c.guest}</button></>}
   </div>
  </div>
 </dialog>
}
