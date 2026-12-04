import React,{useState} from 'react';
import {INTERESTS,LEVELS,GOALS,emptyPreferences} from './personal-experience.mjs';
const labels={
 crypto:['Crypto','Криптовалюты'],stocks:['Stocks','Акции'],forex:['Forex','Валюты'],commodities:['Commodities','Сырьё'],etfs:['ETFs','ETF'],macro:['Macroeconomics','Макроэкономика'],portfolio:['Portfolio','Портфель'],
 beginner:['Beginner','Начинающий'],intermediate:['Intermediate','Средний'],advanced:['Advanced','Продвинутый'],professional:['Professional','Профессионал'],
 understand:['Understand markets','Понимать рынки'],trading:['Trading research','Торговые исследования'],investment:['Investment research','Инвестиционные исследования'],education:['Financial education','Финансовое образование']
};
export function PersonalExperience({ru,entry,onChange,onExplore}){
 const t=(en,r)=>ru?r:en, label=k=>labels[k]?.[ru?1:0]??k;
 const [editing,setEditing]=useState(!entry),[draft,setDraft]=useState(()=>entry?.profile??emptyPreferences());
 function action(type){if(type==='cancel'){setDraft(entry?.profile??emptyPreferences());setEditing(false);return}onChange(type,draft);setEditing(false);if(type!=='save')setDraft(emptyPreferences())}
 return <section className="mfe-preferences" aria-label={t('Research preferences','Настройки исследований')}>
 <h2>{t('Make VETO yours','Настройте VETO под себя')}</h2>
 <p className="privacy-note">{t('Optional · this session only. No change to AI access.','Необязательно · только на эту сессию. Не влияет на доступ к AI.')}</p>
 {editing?<form onSubmit={e=>{e.preventDefault();action('save')}}>
 <fieldset><legend>{t('Financial interests','Финансовые интересы')}</legend><div className="mfe-interest-grid">{INTERESTS.map(k=><label key={k}><input type="checkbox" checked={draft.interests.includes(k)} onChange={e=>setDraft(v=>({...v,interests:e.target.checked?[...v.interests,k]:v.interests.filter(x=>x!==k)}))}/>{label(k)}</label>)}</div></fieldset>
 <label>{t('Experience level','Уровень опыта')}<select value={draft.level??''} onChange={e=>setDraft(v=>({...v,level:e.target.value||null}))}><option value="">{t('Not selected','Не выбран')}</option>{LEVELS.map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
 <label>{t('Primary objective','Главная цель')}<select value={draft.goal??''} onChange={e=>setDraft(v=>({...v,goal:e.target.value||null}))}><option value="">{t('Not selected','Не выбрана')}</option>{GOALS.map(k=><option key={k} value={k}>{k==='portfolio'?t('Portfolio management','Управление портфелем'):label(k)}</option>)}</select></label>
 <div className="mfe-preference-actions"><button type="submit" className="primary">{t('Save preferences','Сохранить настройки')}</button><button type="button" onClick={()=>action(entry?.profile?'cancel':'skip')}>{entry?.profile?t('Cancel','Отмена'):t('Skip','Пропустить')}</button></div>
 </form>:<><p>{entry?.profile?[...entry.profile.interests.map(label),entry.profile.level&&label(entry.profile.level),entry.profile.goal&&(entry.profile.goal==='portfolio'?t('Portfolio management','Управление портфелем'):label(entry.profile.goal))].filter(Boolean).join(' · ')||t('No preferences selected','Настройки не выбраны'):t('No preferences saved','Настройки не сохранены')}</p><div className="mfe-preference-actions"><button type="button" onClick={()=>{setDraft(entry?.profile??emptyPreferences());setEditing(true)}}>{t('Edit','Изменить')}</button>{entry?.profile&&<button type="button" onClick={()=>action('delete')}>{t('Delete preferences','Удалить настройки')}</button>}</div>{entry?.profile&&<button type="button" onClick={()=>onExplore(entry.profile.interests.some(x=>x!=='crypto')?'markets':'ai')}>{t('Explore available research','Открыть доступные исследования')}</button>}</>}
 </section>
}
