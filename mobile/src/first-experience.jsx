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
export function FirstExperience({stage,onStage,onFinish,lang,onLanguage,light,onTheme,identityState}){
 const dialog=useRef(null),heading=useRef(null);
 const c=copy[lang]??copy.en,access=stage==='access',index=WELCOME_STAGES.indexOf(stage);
 useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close()}},[]);
 useEffect(()=>{heading.current?.focus({preventScroll:true})},[stage]);
 if(index<0)return null;
 return <dialog ref={dialog} className="first-experience" data-first-experience={stage} aria-labelledby="first-experience-title" onCancel={e=>{e.preventDefault();onFinish('guest')}}>
  <div className="mfe-layout">
   <div className="mfe-top"><span>{VETO_BRAND.name.toUpperCase()}</span><div><button type="button" aria-label={c.lang} onClick={onLanguage}>{lang.toUpperCase()}</button><button type="button" aria-label={c.theme} aria-pressed={light} onClick={onTheme}>{light?c.dark:c.light}</button></div></div>
   <div className="mfe-scene" key={stage}><div className="mfe-symbol" aria-hidden="true"><VetoMark/></div><p className="mfe-kicker">{VETO_BRAND.system.toUpperCase()}</p><h1 id="first-experience-title" ref={heading} tabIndex={-1}>{c[stage][0]}</h1><p>{c[stage][1]}</p></div>
   <div className="mfe-bottom">
    {!access?<><div className="mfe-progress" role="progressbar" aria-label={lang==='ru'?'Знакомство':'Introduction'} aria-valuemin={1} aria-valuemax={3} aria-valuenow={index+1}>{WELCOME_STAGES.slice(0,3).map((s,i)=><span key={s} data-current={i===index}/>)}</div><button type="button" className="primary" onClick={()=>onStage(nextWelcome(stage))}>{c.next}</button><button type="button" onClick={()=>onFinish('guest')}>{c.skip}</button></>:<>{identityState==='signed-out'?<><button type="button" className="primary" onClick={()=>onFinish('sign-in')}>{c.login}</button><a href="https://vetointelligence.com/register" target="_blank" rel="noopener noreferrer">{c.create}</a></>:identityState==='disabled'?<p>{c.identityDisabled}</p>:null}<button type="button" className={identityState==='signed-out'?'':'primary'} onClick={()=>onFinish('guest')}>{c.guest}</button></>}
   </div>
  </div>
 </dialog>
}
