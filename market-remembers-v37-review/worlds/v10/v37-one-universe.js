/* Market Remembers V37: ONE PRODUCT INTERIOR.
 * Localize visible navigation and connect original PEOPLE/EVENT archives to
 * the four research rooms without replacing their actual renderers/data.
 */
(()=>{
'use strict';
const app=document.getElementById('app');
const shell=document.getElementById('v32WorldShell');
const hub=document.getElementById('v23Cosmos');
const chamber=document.getElementById('v26Chamber');
if(!app||!shell||!hub||!chamber||document.getElementById('v37WorldIdentity'))return;
const worlds={
 people:{index:'01',name:'ЛЮДИ',short:'ЛЮДИ',english:'PEOPLE',
  intro:'Истории за графиками.',explain:'Живые уроки, решения и ошибки. Вращай сферу и открывай звёзды людей.'},
 events:{index:'02',name:'СОБЫТИЯ',short:'СОБЫТИЯ',english:'EVENT CORE',
  intro:'Рынок помнит каждый кризис.',explain:'Исследуй причины, цепочки шока и последствия исторических событий.'},
 decisions:{index:'03',name:'РЕШЕНИЯ',short:'РЕШЕНИЯ',english:'DECISIONS'},
 agora:{index:'04',name:'ДИСКУССИИ',short:'ДИСКУССИИ',english:'AGORA'},
 mirror:{index:'05',name:'ЗЕРКАЛО',short:'ЗЕРКАЛО',english:'MIRROR'},
 guilds:{index:'06',name:'ГИЛЬДИИ',short:'ГИЛЬДИИ',english:'GUILDS'}
};
const identity=document.createElement('section');
identity.id='v37WorldIdentity';identity.className='v37-world-identity';
identity.setAttribute('aria-label','Текущий мир вселенной');
identity.innerHTML='<div class="v37-identity-index"><span class="v37-identity-signal" aria-hidden="true"></span><span id="v37WorldNumber"></span><span class="v37-identity-separator">/</span><span>06 · MARKET REMEMBERS</span></div><div class="v37-identity-title"><span id="v37WorldEnglish"></span><h1 id="v37WorldTitle"></h1></div><p id="v37WorldIntro"></p><div id="v37WorldContext" class="v37-world-context"></div>';
app.append(identity);
const text=(selector,value,root=document)=>{
 const node=root.querySelector(selector);
 if(node&&node.textContent!==value)node.textContent=value;
};
for(const [id,world] of Object.entries(worlds)){
 const button=shell.querySelector('[data-v32-world="'+id+'"]');
 if(button){
  button.replaceChildren();
  const line=document.createElement('small');line.textContent=world.index;
  const title=document.createElement('span');title.textContent=world.short;
  button.append(line,title);
  button.setAttribute('aria-label','Перейти в мир '+world.name);
  button.title=world.english+' · '+world.name;
 }
 const roomButton=chamber.querySelector('[data-v29-world="'+id+'"]');
 if(roomButton){
  roomButton.textContent=world.short;
  roomButton.title=world.english+' · '+world.name;
  roomButton.setAttribute('aria-label','Перейти в мир '+world.name);
 }
 const mapButton=hub.querySelector('[data-v23-world="'+id+'"]');
 if(mapButton){
  const label=mapButton.querySelector('.v23-word strong');
  if(label)label.textContent=world.short;
  const sub=mapButton.querySelector('.v23-word small');
  if(sub)sub.textContent='МИР '+world.index+' / '+world.english;
  const availability=mapButton.querySelector('.v23-availability');
  if(availability)availability.textContent='ОТКРЫТЬ ↗';
  mapButton.title=world.english+' · '+world.name;
  mapButton.setAttribute('aria-label','Открыть мир '+world.name);
 }
}
text('.v32-world-brand small','ФИНАНСОВАЯ ВСЕЛЕННАЯ',shell);
text('.v26-chamber-brand small','ЕДИНАЯ ФИНАНСОВАЯ ВСЕЛЕННАЯ',chamber);
text('.v23-brand small','ФИНАНСОВАЯ ВСЕЛЕННАЯ',hub);
// The original human archive stays functional, but its dated V12 English
// labels no longer leak into the new Russian-language PEOPLE interior.
text('.selected-card .signal','ФРАГМЕНТ ПАМЯТИ');
text('.fragment-chapter>span:first-child','АРХИВ ЛЮДЕЙ');
text('.v23-index-title strong','ИССЛЕДУЙ ВСЕЛЕННУЮ',hub);
text('.v23-index-title span','02 АРХИВА · 04 ЛАБОРАТОРИИ',hub);
text('.v23-live-name>span','ОРИГИНАЛЬНАЯ 3D-СЦЕНА',hub);

text('.v23-kicker','ШЕСТЬ МИРОВ · ОДНА ПАМЯТЬ',hub);
const hubTitle=hub.querySelector('#v23Title');
if(hubTitle)hubTitle.innerHTML='МИР, КОТОРЫЙ<br><em>ПОМНИТ.</em>';
text('.v23-intro p','Выбери планету. За каждой — люди, события, решения и память рынка.',hub);
text('.v23-foot span:first-child','ШЕСТЬ МИРОВ · ОДНА ИСТОРИЯ',hub);
text('.v23-foot span:last-child','ИССЛЕДУЙ · ПОМНИ · ОБЪЕДИНЯЙ',hub);
text('.v30-world-why small','ПОЧЕМУ МЫ СОЗДАЛИ ЭТУ ВСЕЛЕННУЮ',hub);
text('.v23-flight small','ПРИБЛИЖАЕМСЯ К ПЛАНЕТЕ',hub);
text('.v23-detail>span','ИССЛЕДОВАТЕЛЬСКИЙ МИР',hub);
text('.v28-flight-guide','↻ ВРАЩАЙ СФЕРУ · ВЫБИРАЙ МИР',hub);
const rootLabels=[
 ['.v26-chamber-brand strong','VETO'],['#v26Back','← ВО ВСЕЛЕННУЮ']
];
rootLabels.forEach(([selector,value])=>{
 if(selector==='#v26Back')return; // The actual Back label is dynamic.
 text(selector,value,chamber);
});
const mapHint=hub.querySelector('.v23-foot');
if(mapHint)mapHint.setAttribute('aria-label','Миры финансовой вселенной');
let selected='';
function sync(){
 const mode=window.MarketHistoryModes?.mode;
 const world=mode==='events'||mode==='connections'?'events':'people';
 const inMap=!!window.MarketNativeUniverse?.active;
 const inLab=!!window.MarketWorldChambers?.active;
 const drawer=document.getElementById('drawer');
 const visible=!inMap&&!inLab&&drawer?.hidden!==false;
 const info=worlds[world];
 app.dataset.v37World=world;
 identity.hidden=!visible;
 if(selected!==world){
  selected=world;
  text('#v37WorldNumber','МИР '+info.index,identity);
  text('#v37WorldEnglish',info.english,identity);
  text('#v37WorldTitle',info.name,identity);
  text('#v37WorldIntro',info.intro,identity);
 }
 if(world==='events'){
  const api=window.MarketHistoryModes;
  const active=api?.events?.find(e=>e.id===api.activeEvent);
  text('#v37WorldContext',active?
   active.year+' · '+active.name:'АРХИВ ИСТОРИЧЕСКИХ СОБЫТИЙ',identity);
 }else{
  text('#v37WorldContext','ВЫБЕРИ ЗВЕЗДУ · ЧИТАЙ ИСТОРИЮ',identity);
 }
 if(inLab){
  const config=worlds[window.MarketWorldChambers.world];
  if(config){
   text('#v26Title',config.name,chamber);
   text('#v26Tag','МИР '+config.index+' / '+config.english,chamber);
  }
 }
}
const observe=typeof MutationObserver==='function'?new MutationObserver(sync):null;
observe?.observe(app,{attributes:true,attributeFilter:['class','data-mh-mode']});
observe?.observe(chamber,{attributes:true,attributeFilter:['hidden','data-world']});
const chrono=document.getElementById('mhChronosphere');
chrono?.addEventListener('click',()=>requestAnimationFrame(sync));
const timeline=document.getElementById('mhHistoryPanel');
timeline?.addEventListener('click',()=>requestAnimationFrame(sync));
window.addEventListener('popstate',()=>requestAnimationFrame(sync));
sync();
app.classList.add('v37-worlds');
window.MarketWorldIdentity=Object.freeze({sync,get world(){return selected;},version:'37.0.0'});
})();
