// Static launch shell: never receives credentials, research or financial data.
(function(){
 const shell=document.getElementById('veto-launch');
 if(!shell)return;
 let light=false,ru=false;
 try{light=localStorage.getItem('veto-intelligence-appearance')==='light'}catch{}
 try{ru=JSON.parse(localStorage.getItem('veto-mobile-visual-v1')||'null')?.language==='ru'}catch{}
 document.documentElement.lang=ru?'ru':'en';
 document.documentElement.dataset.launchAppearance=light?'light':'dark';
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',light?'#F5F5F6':'#0A0A0C');
 const message=shell.querySelector('[data-launch-message]'),retry=shell.querySelector('[data-launch-retry]');
 if(ru){message.textContent='Запуск приложения…';retry.textContent='Повторить загрузку'}
 let ready=false;
 function failed(){
  if(ready)return;
  shell.dataset.launchState='recovery';
  message.textContent=ru?'Приложение пока не загрузилось. Проверьте соединение или повторите попытку.':'The app has not loaded. Check your connection or try again.';
  retry.hidden=false;
 }
 // A recovery deadline only; never delays a successful first render.
 const watchdog=setTimeout(failed,15000);
 function onError(event){
  if(event.target===window||event.target?.tagName==='SCRIPT')failed();
 }
 window.addEventListener('error',onError,true);
 window.addEventListener('veto:app-ready',()=>{
  ready=true;clearTimeout(watchdog);window.removeEventListener('error',onError,true);
  delete document.documentElement.dataset.launchAppearance;
  shell.remove();
 },{once:true});
})();
