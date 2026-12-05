import React from "react";
export function VetoMark(){return <svg viewBox="0 0 40 40" data-veto-mark="true" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="11" data-mark-part="tile" fill="var(--veto-mark-tile,#0A0A0C)" stroke="var(--veto-mark-border,#303036)"/><path d="M8.5 11.5 19.7 29 15 29 6.8 16.1Z" data-mark-part="left" fill="var(--veto-mark-ink,#F5F5F6)"/><path d="M31.5 11.5 20.3 29H25l8.2-12.9Z" data-mark-part="right" fill="var(--veto-mark-brand,#681A2B)" stroke="var(--veto-mark-outline,#F5F5F6)" strokeWidth=".65" strokeLinejoin="round"/><path d="M18.25 22.3h3.5" data-mark-part="bridge" stroke="var(--veto-mark-tile,#0A0A0C)" strokeWidth="1.4" strokeLinecap="round"/></svg>}
export function SignatureCore({state="idle",ru,compact=false,home=false}){
 const copy={
 idle:["Ready","Готов к запросу", "Ask a research question","Задайте исследовательский вопрос"],
 waiting:["Waiting for server","Ожидание ответа сервера","Research request submitted; no progress estimate","Запрос отправлен; этап обработки неизвестен"],
 planning:["Waiting for research plan","Ожидание плана исследования","Planning request submitted; no evidence acquired yet","Запрос плана отправлен; доказательства ещё не получены"],
 working:["Working with history","Работа с историей","Reading or updating dialogue records","Работа с записями диалога"],
 completed:["Response received","Ответ получен","Review evidence and limitations","Изучите доказательства и ограничения"],
 restricted:["Access not enabled","Доступ не активирован","No request submitted","Запрос не отправлен"],
 offline:["Offline","Нет сети","New requests unavailable","Новые запросы недоступны"],
 stopped:["Waiting stopped","Ожидание остановлено","Server completion is unknown","Завершение на сервере неизвестно"],
 error:["Response not verified","Ответ не подтверждён","Check the request status","Проверьте состояние запроса"]
 };
 const safeState=Object.hasOwn(copy,state)?state:"error",label=copy[safeState];
 return <div className="signature-status" data-signature-state={safeState} data-signature-compact={compact?"true":undefined} data-signature-home={home?"true":undefined} role="status" aria-live="polite" aria-atomic="true"><span className="signature-core" data-state={safeState} aria-hidden="true"><VetoMark/></span><span className="signature-status-copy"><strong>{label[ru?1:0]}</strong><small>{label[ru?3:2]}</small></span></div>;
}
