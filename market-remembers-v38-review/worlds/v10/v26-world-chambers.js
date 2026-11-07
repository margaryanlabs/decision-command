/* MARKET REMEMBERS V26 — FOUR FUNCTIONAL WORLDS
 * Browser-local interactive labs; do not claim that guilds, discussion
 * participants, or market trades exist on a remote community/backend.
 */
(()=>{
'use strict';
const app=document.getElementById('app'),hub=document.getElementById('v23Cosmos');
if(!app||!hub||document.getElementById('v26Chamber'))return;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const configs={
 decisions:{name:'DECISIONS',number:'03',tag:'ЛАБОРАТОРИЯ РЕШЕНИЙ',
  summary:'Запиши гипотезу до результата, сроки, условия отмены и уверенность. Так решения становятся исследуемыми, а не переписанными задним числом.'},
 agora:{name:'AGORA',number:'04',tag:'КОМНАТА АРГУМЕНТОВ',
  summary:'Идеи проверяются встречными аргументами. Выбери финансовый вопрос, изучи две позиции и сформулируй собственное возражение.'},
 mirror:{name:'MIRROR',number:'05',tag:'ЛАБОРАТОРИЯ РЕФЛЕКСИИ',
  summary:'Тренируй способность замечать когнитивные ошибки. Сохраняй собственные наблюдения, сравнивай их с ранее записанными гипотезами.'},
 guilds:{name:'GUILDS',number:'06',tag:'ЛАБОРАТОРИЯ ИССЛЕДОВАНИЙ',
  summary:'Выбирай направления финансового исследования и выполняй небольшие задания. Это личная лаборатория, а не вымышленное сообщество.'}
};
const debates=[
 ['Что важнее при кризисе: наличная ликвидность или качество активов?',
  'Ликвидность дает возможность пережить принудительные продажи и выполнить обязательства.',
  'При долгом горизонте и отсутствии риска маржин-колла качество активов может иметь более высокое значение.'],
 ['Можно ли по прошлым кризисам предсказать следующий?',
  'Исторические механизмы помогают замечать уязвимости и строить стресс-сценарии.',
  'Идентичные комбинации причин не повторяются; избыточная уверенность в аналогиях опасна.'],
 ['Должна ли финансовая гипотеза фиксироваться до сделки?',
  'Запись до результата уменьшает эффект ретроспективного знания и облегчает проверку решений.',
  'Слишком жесткие правила могут мешать адаптации к новой информации; гипотеза должна обновляться прозрачно.']
];
const tracks=[
 ['RISK ENGINEERING','Составь собственную карту рисков',
  ['Назови три независимых источника риска','Опиши сценарий потери ликвидности','Сформулируй условия остановки']],
 ['MARKET HISTORY','Исследуй механизмы прошлых кризисов',
  ['Сравни причинные факторы 1907 и 2008','Отдели факты от интерпретаций','Запиши один риск ошибочной аналогии']],
 ['BEHAVIORAL FINANCE','Проверь качество собственного мышления',
  ['Вспомни решение с эффектом FOMO','Найди независимый контраргумент','Запиши, что изменило бы твое мнение']]
];
const store={
 read(key){try{const v=JSON.parse(localStorage.getItem('mr-v26-'+key)||'[]');return Array.isArray(v)?v.slice(0,24):[];}catch{return[]}},
 write(key,arr){try{localStorage.setItem('mr-v26-'+key,JSON.stringify(arr.slice(0,24)));return true;}catch{return false}}
};
const chamber=document.createElement('section');
chamber.id='v26Chamber';chamber.className='v26-chamber';chamber.hidden=true;
chamber.setAttribute('aria-label','Лаборатория финансового мира');
chamber.innerHTML=[
 '<header class="v26-chamber-header"><div class="v26-chamber-brand"><img class="v27-veto-mark" src="v10/v27-veto-mark.svg" alt="" width="32" height="32"><span><strong>VETO</strong><small>MARKET REMEMBERS / FINANCIAL UNIVERSE</small></span></div><button type="button" class="v26-close" id="v26Back" aria-label="Вернуться к солнечной системе">← ВО ВСЕЛЕННУЮ</button></header>',
 '<div class="v26-chamber-content"><span class="v26-chamber-eyebrow" id="v26Tag"></span><h2 id="v26Title"></h2><p class="v26-chamber-description" id="v26Description"></p>',
 '<div class="v26-sheet" id="v26Tools"></div><p class="v26-note">Личный эксперимент: данные остаются только в этом браузере. Общих аккаунтов и публичных обсуждений пока нет.</p><p id="v26Status" class="v26-status" role="status" aria-live="polite"></p></div>'
].join('');
app.append(chamber);
// The four real local labs form one navigable world, not four dead-end pages.
const roomNav=document.createElement('nav');
roomNav.className='v29-room-nav';
roomNav.setAttribute('aria-label','Переключить лабораторию');
// Keep all six destinations in one context: four local labs plus the two authentic 3D archives.
const destinations=[['people','PEOPLE'],['events','EVENT CORE'],
 ...Object.entries(configs).map(([id,config])=>[id,config.name])];
for(const [id,name] of destinations){
 const button=document.createElement('button');
 button.type='button';button.dataset.v29World=id;button.textContent=name;
 button.setAttribute('aria-label',id==='people'?'Открыть исходный мир PEOPLE':
  id==='events'?'Открыть исторический мир EVENT CORE':'Открыть лабораторию '+name);
 roomNav.append(button);
}
chamber.querySelector('.v26-chamber-header').after(roomNav);
const el=id=>document.getElementById(id);
let current='',opening=false,timer=0,lastFocus=null,roomHistoryActive=false,returnWorld='',pendingNative='';
let cameraTicket=null,cameraTimer=0;
function stopCamera(){
 if(cameraTimer){clearTimeout(cameraTimer);cameraTimer=0;}
 if(cameraTicket)window.MarketCameraDirector?.abort(cameraTicket);
 cameraTicket=null;
}
function startCamera(id,origin){
 stopCamera();
 cameraTicket=window.MarketCameraDirector?.begin(id,origin)||null;
}
function commitCamera(){
 if(!cameraTicket)return;
 const ticket=cameraTicket;
 window.MarketCameraDirector?.commit(ticket);
 cameraTimer=setTimeout(()=>{
  if(cameraTicket===ticket){
   window.MarketCameraDirector?.finish(ticket);cameraTicket=null;
  }
  cameraTimer=0;
 },reduced?0:240);
}
const roomStateKey='mrV29Room';
// A reloaded page must never inherit a stale room-history marker.
if(history.state?.[roomStateKey]){
 try{const state={...history.state};delete state[roomStateKey];history.replaceState(state,'',location.href);}catch{}
}
function recordRoom(replaceExisting=false){
 try{
  const state={...(history.state||{}),[roomStateKey]:current};
  history[replaceExisting?'replaceState':'pushState'](state,'',location.href);
  roomHistoryActive=true;
 }catch{roomHistoryActive=false;}
}

function nodes(key){return store.read(key)}
function safe(tag,text,className){
 const e=document.createElement(tag);e.textContent=text;if(className)e.className=className;return e;
}
function showRecords(key,container,format){
 if(!container)return;
 container.replaceChildren();
 const records=nodes(key);
 if(!records.length){container.append(safe('p','Здесь пока нет личных записей.','v26-note'));return;}
 for(const record of records.slice(0,6))container.append(safe('div',format(record),'v26-record'));
}
function showDecisionPassports(){
 const target=el('v26DecisionRecords');
 if(!target)return;
 target.replaceChildren();
 const records=nodes('decisions');
 if(!records.length){
  target.append(safe('p','Паспорта решений появятся здесь после сохранения.','v26-note'));
  return;
 }
 target.append(safe('h4','СОХРАНЁННЫЕ ПАСПОРТА · '+records.length,'v29-records-heading'));
 // Never inject user-entered text into innerHTML: all details use textContent.
 for(const record of records){
  if(!record||typeof record!=='object')continue;
  const card=document.createElement('details');card.className='v29-passport';
  const heading=safe('summary',String(record.title||'Гипотеза без названия'));
  const meta=safe('small',String(record.horizon||'')+' · '+String(record.confidence??'?')+
    '% · '+String(record.at||'').slice(0,10),'v29-passport-meta');
  card.append(heading,meta,
   safe('p','ОБОСНОВАНИЕ: '+String(record.thesis||'')),
   safe('p','УСЛОВИЕ ОПРОВЕРЖЕНИЯ: '+String(record.invalidation||'')));
  const reflect=safe('button','РАЗОБРАТЬ В MIRROR ↗','v30-reflect-link');
  reflect.type='button';
  reflect.setAttribute('aria-label','Разобрать решение в MIRROR: '+String(record.title||''));
  reflect.addEventListener('click',()=>reflectDecision(record));
  card.append(reflect);
  target.append(card);
 }
}
function saveRecord(key,record){
 const previous=nodes(key);previous.unshift({...record,at:new Date().toISOString()});
 const ok=store.write(key,previous);
 el('v26Status').textContent=ok?'Сохранено только на этом устройстве.':'Локальное хранилище недоступно. Попробуй сохранить текст вручную.';
 return ok;
}
function decisionLab(container){
 container.innerHTML=[
 '<h3>DECISION PASSPORT</h3><p>Заполни паспорт гипотезы до того, как узнаешь результат. Это журнал мышления, не торговый сигнал.</p>',
 '<form class="v26-form" id="v26DecisionForm">',
 '<label>Название гипотезы<input name="title" maxlength="120" required placeholder="Что именно я предполагаю?"></label>',
 '<div class="v26-grid-two"><label>Горизонт<select name="horizon"><option>7 дней</option><option>30 дней</option><option>90 дней</option><option>1 год</option></select></label>',
 '<label>Уверенность, %<input name="confidence" type="number" min="1" max="99" value="55" required></label></div>',
 '<label>На чём основано мнение?<textarea name="thesis" maxlength="700" required placeholder="Факты, допущения, неизвестное"></textarea></label>',
 '<label>Что опровергнет гипотезу?<textarea name="invalidation" maxlength="500" required placeholder="Условие пересмотра или выхода"></textarea></label>',
 '<button class="v26-action" type="submit">ЗАФИКСИРОВАТЬ РЕШЕНИЕ ↗</button></form>',
 '<div class="v26-records" id="v26DecisionRecords"></div>'
 ].join('');
 const form=el('v26DecisionForm');
 form.addEventListener('submit',e=>{
  e.preventDefault();const f=new FormData(form),title=String(f.get('title')||'').trim(),thesis=String(f.get('thesis')||'').trim(),invalidation=String(f.get('invalidation')||'').trim();
  if(!title||!thesis||!invalidation)return;
  const record={title:title.slice(0,120),thesis:thesis.slice(0,700),invalidation:invalidation.slice(0,500),horizon:String(f.get('horizon')||''),confidence:Number(f.get('confidence'))};
  if(saveRecord('decisions',record)){form.reset();showDecisionPassports();}
 });
 showDecisionPassports();
}
function debateLab(container){
 container.innerHTML=[
 '<h3>КОМНАТА АРГУМЕНТОВ</h3><p>Выбери дискуссионный вопрос. Здесь нет вымышленных собеседников: обе позиции представлены как исследовательские аргументы.</p>',
 '<div class="v26-choice" id="v26Topics"></div>',
 '<div class="v26-record" id="v26Arguments"></div>',
 '<form class="v26-form" id="v26DebateForm"><label>Твой аргумент или возражение<textarea name="response" maxlength="600" required placeholder="Какой факт убедил бы тебя изменить позицию?"></textarea></label>',
 '<button class="v26-action" type="submit">СОХРАНИТЬ МОЮ ПОЗИЦИЮ ↗</button></form>',
 '<div class="v26-records" id="v26DebateRecords"></div>'
 ].join('');
 let chosen=0;
 const buttons=el('v26Topics'),box=el('v26Arguments');
 function select(index){
  chosen=index;
  buttons.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.topic)===index)));
  box.replaceChildren();
  box.append(safe('strong',debates[index][0]));
  box.append(safe('p','Тезис: '+debates[index][1]));
  box.append(safe('p','Контраргумент: '+debates[index][2]));
 }
 for(let i=0;i<debates.length;i++){
  const button=safe('button','ВОПРОС '+String(i+1).padStart(2,'0'));button.type='button';button.dataset.topic=String(i);
  button.addEventListener('click',()=>select(i));buttons.append(button);
 }
 select(0);
 el('v26DebateForm').addEventListener('submit',e=>{
  e.preventDefault();const field=e.currentTarget.elements.response,text=field.value.trim();if(!text)return;
  if(saveRecord('debates',{topic:debates[chosen][0],response:text.slice(0,600)})){field.value='';showRecords('debates',el('v26DebateRecords'),r=>r.topic+' — '+r.response);}
 });
 showRecords('debates',el('v26DebateRecords'),r=>r.topic+' — '+r.response);
}
function mirrorLab(container){
 container.innerHTML=[
 '<h3>THE COGNITIVE MIRROR</h3><p id="v26PastDecisions"></p>',
 '<form class="v26-form" id="v26MirrorForm">',
 '<label>Связать с записанным решением<select name="decisionLink" id="v29DecisionLink"><option value="">Без привязки к решению</option></select></label>',
 '<label>Какой тип ошибки заметил?<select name="bias"><option>FOMO — страх упустить</option><option>Confirmation bias — подтверждение своего мнения</option><option>Overconfidence — избыточная уверенность</option><option>Loss aversion — неприятие потерь</option><option>Hindsight bias — знание задним числом</option></select></label>',
 '<label>Что запустило эту реакцию?<textarea name="trigger" maxlength="450" required placeholder="Событие, давление, информация"></textarea></label>',
 '<label>Какой альтернативный вывод возможен?<textarea name="alternative" maxlength="450" required placeholder="Сильнейший контраргумент"></textarea></label>',
 '<button class="v26-action" type="submit">ЗАПОМНИТЬ УРОК ↗</button></form>',
 '<div class="v26-records" id="v26MirrorRecords"></div>'
 ].join('');
 const decisions=nodes('decisions');
 const select=el('v29DecisionLink');
 for(const record of decisions){
  if(!record||typeof record.title!=='string')continue;
  const option=document.createElement('option');
  option.value=String(record.at||'')+'|'+record.title;
  option.textContent=record.title.slice(0,85);
  select.append(option);
 }
 el('v26PastDecisions').textContent='Локально зафиксированных Decision Passport: '+decisions.length+
  '. Свяжи наблюдение с реальным прошлым решением, чтобы не переписывать его задним числом.';
 const form=el('v26MirrorForm');
 form.addEventListener('submit',e=>{
  e.preventDefault();const f=new FormData(form),trigger=String(f.get('trigger')||'').trim(),alternative=String(f.get('alternative')||'').trim();
  if(!trigger||!alternative)return;
  const selected=String(f.get('decisionLink')||'');
  const linked=decisions.find(d=>d&&String(d.at||'')+'|'+d.title===selected);
  if(saveRecord('reflection',{bias:String(f.get('bias')),
   trigger:trigger.slice(0,450),alternative:alternative.slice(0,450),
   decision:linked?{title:String(linked.title),at:String(linked.at||'')}:null})){
   form.reset();showRecords('reflection',el('v26MirrorRecords'),r=>r.bias+(r.decision?.title?' · '+r.decision.title:'')+' · '+r.alternative);
  }
 });
 showRecords('reflection',el('v26MirrorRecords'),r=>r.bias+' · '+r.alternative);
}
function guildLab(container){
 container.innerHTML=[
 '<h3>ИССЛЕДОВАТЕЛЬСКИЕ МИССИИ</h3><p>Вместо вымышленных участников — три настоящих направления личного исследования. Каждое состоит из конкретных шагов.</p>',
 '<div class="v26-choice" id="v26TrackButtons"></div><div class="v26-records" id="v26TrackTasks"></div>',
 '<button class="v26-action" type="button" id="v26TrackSave">ЗАПОМНИТЬ НАПРАВЛЕНИЕ ↗</button>',
 '<div class="v26-records" id="v26TrackRecords"></div>'
 ].join('');
 let chosen=0;const holder=el('v26TrackButtons');
 function select(idx){
  chosen=idx;holder.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.track)===idx)));
  const h=el('v26TrackTasks');h.replaceChildren();
  h.append(safe('div',tracks[idx][1],'v26-record'));
  tracks[idx][2].forEach((step,i)=>h.append(safe('div',String(i+1)+'. '+step,'v26-record')));
 }
 tracks.forEach((track,i)=>{
  const b=safe('button',track[0]);b.dataset.track=String(i);b.type='button';b.addEventListener('click',()=>select(i));holder.append(b);
 });select(0);
 el('v26TrackSave').addEventListener('click',()=>{
  if(saveRecord('missions',{track:tracks[chosen][0],mission:tracks[chosen][1]})){
   showRecords('missions',el('v26TrackRecords'),r=>r.track+' — '+r.mission);
  }
 });
 showRecords('missions',el('v26TrackRecords'),r=>r.track+' — '+r.mission);
}
function renderContent(id){
 const config=configs[id];if(!config)return;
 chamber.dataset.world=id;
 for(const button of roomNav.querySelectorAll('button')){
  const active=button.dataset.v29World===id;
  if(active)button.setAttribute('aria-current','page');
  else button.removeAttribute('aria-current');
 }
 el('v26Tag').textContent='МИР '+config.number+' / '+config.tag;
 el('v26Title').textContent=config.name;
 el('v26Description').textContent=config.summary;
 el('v26Status').textContent='';
 const target=el('v26Tools');
 if(id==='decisions')decisionLab(target);
 if(id==='agora')debateLab(target);
 if(id==='mirror')mirrorLab(target);
 if(id==='guilds')guildLab(target);
}
// A genuine cross-world link: the selected Decision Passport follows the user into MIRROR.
// The record is never copied or altered, preserving its original timestamp.
function reflectDecision(record){
 if(!record||typeof record.title!=='string'||chamber.hidden||opening)return false;
 const key=String(record.at||'')+'|'+record.title;
 if(current!=='mirror')switchRoom('mirror');
 const select=el('v29DecisionLink');
 if(!select)return false;
 select.value=key;
 select.focus({preventScroll:true});
 el('v26Status').textContent='Решение связано с MIRROR. Запиши наблюдение ниже.';
 return true;
}
function open(id,options={}){
 if(!configs[id]||opening||!chamber.hidden)return;
 // Navigation launched from native PEOPLE/EVENT retains its point of origin.
 // Map-launched labs still return to the map instead of an invented home.
 returnWorld=['people','events'].includes(options?.returnTo)?options.returnTo:'';
 pendingNative='';
 const backButton=el('v26Back');
 backButton.textContent=returnWorld?'← К '+(returnWorld==='events'?'EVENT CORE':'PEOPLE'):'← ВО ВСЕЛЕННУЮ';
 backButton.setAttribute('aria-label',returnWorld?'Вернуться в '+(returnWorld==='events'?'EVENT CORE':'PEOPLE'):'Вернуться к карте планет');
 if(returnWorld)app.classList.add('v33-direct-lab');
 opening=true;current=id;lastFocus=document.activeElement;
 startCamera(id,returnWorld||'map');
 recordRoom();
 window.MarketFourPlanets?.zoom(id);
 window.MarketCosmicFX?.travel(id);
 hub.classList.add('v26-room-active');
 renderContent(id);
 chamber.classList.remove('v30-room-entrance');
 void chamber.offsetWidth;chamber.classList.add('v30-room-entrance');
 timer=setTimeout(()=>{
  chamber.hidden=false;chamber.scrollTop=0;
  // The original four-planet GPU context survives the solar → room handoff.
  // Moving its canvas does NOT create a new canvas or lose shader state.
  window.MarketFourPlanets?.dock?.(id);
  commitCamera();
  requestAnimationFrame(()=>chamber.classList.add('is-open'));
  el('v26Back').focus({preventScroll:true});
  opening=false;
 },reduced?15:returnWorld?300:740);
}
// Browser Back is asynchronous on Android. Never start a native planet
// entrance before the history.popstate that restores its URL/state.
function revealNative(id,fromHistory=false){
 const universe=window.MarketNativeUniverse;
 if(!universe?.active||!['people','events'].includes(id))return;
 const mode=window.MarketHistoryModes?.mode;
 const currentNative=mode==='events'||mode==='connections'?'events':'people';
 // The original destination is already mounted below the lab; no second flight.
 if(currentNative===id){universe.close();return;}
 // For a different native world, use the shared VETO mode handoff directly,
 // not a solar-map detour whose overlay was hidden during the laboratory.
 const unified=window.MarketUnifiedWorlds;
 if(typeof unified?.native==='function'){
  universe.close();
  unified.sync?.();
  // The room's popstate listener runs before the shell's. Only the current
  // dispatch may pass through without cancelling this new mode transition.
  if(fromHistory)app.classList.add('v34-popstate-native');
  try{if(unified.native(id))return;}
  catch(error){console.warn('Shared native mode handoff unavailable:',error);}
  app.classList.remove('v34-popstate-native');
  // Fail safe to existing scene switching when shell cannot accept a trip.
  universe.open();
 }
 app.classList.remove('v33-direct-lab');
 universe.enter(id);
}
function close(fromHistory=false,restoreOrigin=true,explicitNative=''){
 if(!current&&!opening&&chamber.hidden)return;
 const destination=explicitNative||(restoreOrigin?returnWorld:'');
 stopCamera();
 returnWorld='';
 if(!destination)app.classList.remove('v33-direct-lab');
 const shouldBack=!fromHistory&&roomHistoryActive&&history.state?.[roomStateKey];
 roomHistoryActive=false;
 if(timer){clearTimeout(timer);timer=0;}
 chamber.classList.remove('is-open');
 chamber.hidden=true;
 hub.classList.remove('v26-room-active');
 window.MarketFourPlanets?.reset();window.MarketCosmicFX?.reset();
 const id=current;current='';opening=false;
 const target=hub.querySelector('[data-v23-world="'+id+'"]');
 const focusTarget=(lastFocus?.isConnected?lastFocus:target);
 // Focus the actual native controls after the history/scene settles,
 // rather than moving focus to a hidden satellite during the transition.
 if(!destination&&window.MarketNativeUniverse?.active)focusTarget?.focus?.({preventScroll:true});
 if(shouldBack){
  pendingNative=destination;
  try{history.back();return;}catch{pendingNative='';}
 }
 revealNative(destination,fromHistory);
}
function switchRoom(id,updateHistory=true){
 if(!configs[id]||opening||chamber.hidden||id===current)return;
 current=id;
 startCamera(id,'lab');
 window.MarketFourPlanets?.zoom(id);window.MarketCosmicFX?.travel(id);
 // Room-to-room camera uses the SAME orbit canvas, changing the one active
 // procedural planet instead of remounting a separate universe.
 window.MarketFourPlanets?.dock?.(id);
 renderContent(id);
 chamber.classList.remove('v30-room-entrance');
 void chamber.offsetWidth;chamber.classList.add('v30-room-entrance');
 chamber.scrollTop=0;
 commitCamera();
 if(updateHistory&&roomHistoryActive)recordRoom(true);
}
roomNav.addEventListener('click',event=>{
 const button=event.target.closest('button[data-v29-world]');
 if(!button)return;
 const destination=button.dataset.v29World;
 if(destination==='people'||destination==='events'){
  // Exit the lab before a native, same-page planet flight; do not create an iframe or new URL.
  close(false,false,destination);
  return;
 }
 switchRoom(destination);
});
// Browser/Android Back exits the local lab, rather than navigating away
// from the entire universe. Native MarketHistoryModes popstate stays intact.
window.addEventListener('popstate',event=>{
 // A header tap may have started history.back(); only NOW is it safe to
 // reveal or enter the selected native world using the restored URL.
 if(pendingNative){
  const target=pendingNative;pendingNative='';
  revealNative(target,true);
  return;
 }
 if(!roomHistoryActive)return;
 const requested=event.state?.[roomStateKey];
 if(configs[requested])switchRoom(requested,false);
 else close(true);
});
el('v26Back').addEventListener('click',()=>close());
chamber.addEventListener('keydown',e=>{
 if(e.key==='Escape'){e.preventDefault();close();}
 if(e.key==='Tab'){
  const candidates=[...chamber.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled])')].filter(n=>n.offsetParent!==null);
  if(candidates.length<2)return;
  if(e.shiftKey&&document.activeElement===candidates[0]){e.preventDefault();candidates.at(-1).focus();}
  else if(!e.shiftKey&&document.activeElement===candidates.at(-1)){e.preventDefault();candidates[0].focus();}
 }
});
window.MarketWorldChambers=Object.freeze({open,close,get active(){return !chamber.hidden;},get world(){return current;},version:'32.0.0'});
})();