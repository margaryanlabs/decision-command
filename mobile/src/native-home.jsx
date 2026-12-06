import React,{useEffect,useRef,useState} from 'react';
import {X,ArrowUpRight} from 'lucide-react';
import {SignatureCore} from './signature-core.jsx';
import {nativeHomeSuggestions,independentNativeInput,nativeHomeResult} from './native-home.mjs';
export function NativeHome({identity,ru,online,onClose,renderAnswer}){
 const t=(en,r)=>ru?r:en;
 const [question,setQuestion]=useState(''),[busy,setBusy]=useState(false),[result,setResult]=useState(null),[asked,setAsked]=useState('');
 const dialog=useRef(null),controller=useRef(null),mounted=useRef(false),focus=useRef(null);
 useEffect(()=>{mounted.current=true;const el=dialog.current;el?.showModal();focus.current?.focus({preventScroll:true});return()=>{mounted.current=false;controller.current?.abort();if(el?.open)el.close()}},[]);
 function stop(){controller.current?.abort()}
 async function submit(e){
  e.preventDefault();const input=independentNativeInput(question,ru?'ru':'en');
  if(!online||controller.current||!input||!identity.isCurrentSession())return;
  const c=new AbortController();controller.current=c;setBusy(true);setResult(null);setAsked(input.question);
  try{
   const response=await identity.unifiedRequest(input,c.signal);
   if(!mounted.current||controller.current!==c||!identity.isCurrentSession())return;
   setResult(nativeHomeResult(c.signal.aborted?{state:'cancelled'}:response));
  }catch{if(mounted.current&&controller.current===c&&identity.isCurrentSession())setResult(nativeHomeResult({state:c.signal.aborted?'cancelled':'unavailable'}))}
  finally{if(controller.current===c){controller.current=null;if(mounted.current)setBusy(false)}}
 }
 const reasons={
 GENERAL_ENGINE_REQUIRED:t('General conversation is not available on this route.','Общий диалог на этом маршруте недоступен.'),
 FINANCIAL_ENGINE_REQUIRED:t('This research needs a financial engine not enabled here.','Для этого исследования нужен ещё не подключённый финансовый движок.'),
 NEEDS_INTENT:t('Use one of the supported instrument commands or return to standard research.','Используйте поддерживаемую команду или вернитесь к обычному исследованию.'),
 NEEDS_INSTRUMENT:t('Specify an exact supported instrument.','Укажите точный поддерживаемый инструмент.'),
 SCOPE_CONFLICT:t('Instrument scope conflicts.','Контекст инструмента противоречив.'),
 CONTEXT_REQUIRED:t('This independent request has no previous conversation.','У независимого запроса нет предыдущего диалога.'),
 'unified-closed':t('Native route is not enabled on the server.','Маршрут Native ещё не активирован на сервере.'),
 cancelled:t('Stopped waiting; server completion is unknown.','Ожидание остановлено; завершение на сервере неизвестно.'),
 'invalid-receipt':t('Response could not be validated.','Не удалось проверить ответ.'),
 limited:t('Request limit reached.','Достигнут лимит запросов.'),
 restricted:t('AI access not authorized.','Доступ к AI не разрешён.'),
 'signed-out':t('Sign in again.','Войдите снова.')
 };
 return <dialog ref={dialog} className="native-home" aria-labelledby="native-home-title" onCancel={e=>{e.preventDefault();onClose()}}>
 <header><div><small>VETO AI · NATIVE FIRST</small><h2 id="native-home-title">{t('Independent research','Независимое исследование')}</h2></div><button type="button" className="icon-button" aria-label={t('Close','Закрыть')} onClick={onClose}><X size={20}/></button></header>
 <div className="native-home-body">
 <p className="privacy-note">{t('Limited native route · BTCUSDT, ETHUSDT, SOLUSDT. No archive, previous dialogue, chart context or external models.','Ограниченный Native-маршрут · BTCUSDT, ETHUSDT, SOLUSDT. Без архива, прошлого диалога, контекста графика и внешних моделей.')}</p>
 {!result&&!busy&&<><SignatureCore state="idle" ru={ru} home/><div className="research-suggestions">{nativeHomeSuggestions(ru).map(q=><button type="button" key={q} onClick={()=>{setQuestion(q);focus.current?.focus({preventScroll:true})}}>{q}<ArrowUpRight size={14}/></button>)}</div></>}
 {busy&&<SignatureCore state="waiting" ru={ru} compact/>}
 {result&&<article key={asked}><p className="native-home-question">{asked}</p>{result.state==='native'?<><p role="status">{result.coverage==='partial'?t('Partial research coverage','Частичный охват исследования'):t('Research data unavailable','Данные исследования недоступны')}</p>{renderAnswer({id:'native-independent',asset:result.symbol,locale:ru?'ru':'en',reply:result.reply})}</>:<p role="status">{reasons[result.reason]??t('No validated result. Return to standard research or try again.','Проверенного результата нет. Вернитесь к обычному исследованию или повторите запрос.')}</p>}</article>}
 {!online&&<p role="status">{t('Connection unavailable','Нет подключения')}</p>}
 </div>
 <form onSubmit={submit}><label>{t('Your question','Ваш вопрос')}<textarea ref={focus} rows={2} maxLength={1600} value={question} disabled={busy} onChange={e=>setQuestion(e.target.value)}/></label><div>{busy?<button type="button" onClick={stop}>{t('Stop waiting','Остановить ожидание')}</button>:<button type="submit" className="primary" disabled={!online||!independentNativeInput(question,ru?'ru':'en')}>{t('Ask VETO','Спросить VETO')}</button>}<button type="button" onClick={onClose}>{t('Standard research','Обычное исследование')}</button></div></form>
 </dialog>
}
