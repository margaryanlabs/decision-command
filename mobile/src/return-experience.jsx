import React from 'react';
import {BookOpen,Activity,ArrowUpRight} from 'lucide-react';
export function ReturnExperience({summary,ru,online,busy,onHistory,onActivity}){
 const t=(en,r)=>ru?r:en;
 if(!summary)return null;
 return <div className="return-experience" aria-label={t('Continue research','Продолжить исследование')}>
 <button type="button" disabled={!online||busy} onClick={onHistory}><BookOpen size={18} aria-hidden="true"/><span><strong>{t('Saved conversations','Сохранённые диалоги')}</strong><small>{t('Open account history','Открыть историю аккаунта')}</small></span><ArrowUpRight size={14} aria-hidden="true"/></button>
 {summary.researchCount+summary.activityCount>0&&<button type="button" onClick={onActivity}><Activity size={18} aria-hidden="true"/><span><strong>{t('This session','Текущая сессия')}</strong><small>{summary.researchCount} {t('research receipts','записей исследований')} · {summary.activityCount} {t('local events','локальных событий')}</small></span><ArrowUpRight size={14} aria-hidden="true"/></button>}
 </div>
}
