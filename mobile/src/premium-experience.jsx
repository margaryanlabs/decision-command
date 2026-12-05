import React,{useState} from 'react';
import {Layers,ShieldCheck} from 'lucide-react';
import {premiumPresentation} from './premium-experience.mjs';
export function PremiumExperience({identity,ru,active}){
 const t=(en,r)=>ru?r:en;
 const view=premiumPresentation({enabled:import.meta.env.VITE_MOBILE_UHI_COMMERCIAL_PREVIEW_ENABLED==='true',identity,active});
 const [selected,setSelected]=useState('PRO');
 if(!view)return null;
 const plan=view.plans.find(p=>p.tier===selected);
 return <details className="premium-experience"><summary>{t('AI plans · comparison preview','Тарифы AI · предварительное сравнение')}</summary>
 <div className="premium-inner"><div className="premium-heading"><Layers size={22}/><div><strong>VETO Intelligence</strong><small>{t('Proposed terms · not available for purchase','Проект условий · покупка недоступна')}</small></div></div>
 <p className="privacy-note">{t('AI subscription is separate from Charts membership. No active AI plan is inferred.','Подписка AI отделена от Charts. Активный тариф AI не определяется по подписке Charts.')}</p>
 <div className="premium-plan-grid" role="group" aria-label={t('Compare proposed plans','Сравнение проектов тарифов')}>{view.plans.map(p=><button type="button" key={p.tier} aria-pressed={p.tier===selected} onClick={()=>setSelected(p.tier)}><strong>{p.tier}</strong><span>${p.usd}<small> / {t('mo','мес.')}</small></span><small>{p.monthlyCredits.toLocaleString(ru?'ru':'en')} {t('planned monthly credits','плановых кредитов в месяц')}</small>{p.tier==='RESEARCH'&&<small>{t('Not admitted','Не допущен')}</small>}</button>)}</div>
 <div className="premium-selected" aria-live="polite"><ShieldCheck size={17}/><p>{plan.tier} · {t('Comparison only. No subscription or credits activated.','Только сравнение. Подписка и кредиты не активированы.')}</p></div>
 <div className="premium-welcome"><strong>{t('Proposed welcome offer','Проект приветственного предложения')}</strong><p>{view.welcome.days} {t('days','дней')} · {view.welcome.credits} {t('credits','кредитов')} · {t('no card','без карты')}</p><small>{t('Eligibility, expiry and transition to FREE require server approval. No automatic payment.','Право участия, срок и переход на FREE требуют решения сервера. Без автоматической оплаты.')}</small></div>
 <p className="privacy-note">{t('Usage percentage, renewal, credit packs and checkout are not enabled. You can still read admitted research history.','Процент расхода, продление, пакеты кредитов и оплата не активированы. Допущенная история исследований остаётся доступной.')}</p></div></details>
}
