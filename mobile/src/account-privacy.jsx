import React,{useEffect,useState} from 'react';
import {ShieldCheck,ExternalLink} from 'lucide-react';
import {deviceSettingsExport} from './account-privacy.mjs';
export function AccountPrivacy({identity,ru,active,device,profile,onResetDevice}){
 const t=(en,r)=>ru?r:en;
 const [includePersonal,setIncludePersonal]=useState(false),[preview,setPreview]=useState(null),[confirm,setConfirm]=useState(false),[copied,setCopied]=useState(false);
 const verified=identity.status.state==='verified',current=verified&&identity.isCurrentSession();
 useEffect(()=>{setPreview(null);setIncludePersonal(false);setConfirm(false);setCopied(false)},[active,identity.sessionEpoch,verified]);
 if(!active)return null;
 const exportValue=()=>deviceSettingsExport({...device,profile,verified,current:identity.isCurrentSession(),includePersonal});
 const visiblePreview=preview&&(!includePersonal||current)&&preview===JSON.stringify(exportValue(),null,2)?preview:null;
 // Generate at explicit user action; never write an export to app storage.
 function prepare(){setPreview(JSON.stringify(exportValue(),null,2));setCopied(false)}
 async function copy(){
  if(!preview||includePersonal&&!identity.isCurrentSession())return;
  const value=JSON.stringify(exportValue(),null,2);
  if(value!==preview){setPreview(null);setCopied(false);return}
  try{await navigator.clipboard.writeText(value);setCopied(true)}catch{setCopied(false)}
 }
 return <section className="account-privacy" aria-label={t('Privacy and security','Конфиденциальность и безопасность')}>
 <div className="privacy-heading"><ShieldCheck size={19}/><strong>{t('Your data, your control','Ваши данные под вашим контролем')}</strong></div>
 <p className="privacy-note">{t('Mobile authentication stays in memory. Restart requires sign-in. Saved server records are separate from local settings.','Мобильная авторизация остаётся в памяти. После перезапуска нужен вход. Серверные записи отделены от локальных настроек.')}</p>
 <div className="privacy-actions"><button type="button" className="eye-watch" onClick={prepare}>{t('View settings export','Открыть экспорт настроек')}</button>{current&&profile&&<label><input type="checkbox" checked={includePersonal} onChange={e=>{setIncludePersonal(e.target.checked);setPreview(null);setCopied(false)}}/>{t('Include research preferences for this session','Включить настройки исследований текущей сессии')}</label>}</div>
 <p className="privacy-note">{t('Export excludes email, tokens, financial history, orders, drafts and account identifiers. It is not a full account export.','Экспорт не содержит email, токены, финансовую историю, ордера, черновики и идентификаторы аккаунта. Это не полный экспорт аккаунта.')}</p>
 {visiblePreview&&<div className="privacy-export"><label>{t('Settings JSON','JSON настроек')}<textarea readOnly rows={7} value={visiblePreview}/></label><button type="button" className="eye-watch" onClick={copy}>{copied?t('Copied','Скопировано'):t('Copy JSON','Копировать JSON')}</button><button type="button" className="eye-watch" onClick={()=>{setPreview(null);setCopied(false)}}>{t('Close export','Закрыть экспорт')}</button></div>}
 <button type="button" className="eye-watch" onClick={()=>setConfirm(v=>!v)}>{t('Reset interface preferences','Сбросить настройки интерфейса')}</button>
 {confirm&&<div className="privacy-confirm"><p>{t('Reset language, theme, split width and public workspace resume? Saved research and account remain unchanged.','Сбросить язык, тему, ширину панелей и восстановление публичного раздела? Сохранённые исследования и аккаунт не изменятся.')}</p><button type="button" className="eye-watch" onClick={()=>{onResetDevice();setConfirm(false);setPreview(null);setCopied(false)}}>{t('Confirm reset','Подтвердить сброс')}</button><button type="button" className="eye-watch" onClick={()=>setConfirm(false)}>{t('Cancel','Отмена')}</button></div>}
 <div className="privacy-links"><a href="https://vetointelligence.com/privacy" target="_blank" rel="noopener noreferrer">{t('Privacy policy','Политика конфиденциальности')} <ExternalLink size={14}/></a><a href="https://vetointelligence.com/support" target="_blank" rel="noopener noreferrer">{t('Contact support','Поддержка')} <ExternalLink size={14}/></a></div>
 <p className="privacy-note">{t('For full account data export or deletion, contact support. Mobile does not submit those requests. Biometric sign-in and cross-device session management are not connected.','Для полного экспорта или удаления аккаунта обратитесь в поддержку. Мобильное приложение не отправляет такие запросы. Биометрический вход и управление сессиями других устройств не подключены.')}</p>
 </section>
}
