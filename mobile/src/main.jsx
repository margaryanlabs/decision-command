import React, {useState} from "react";
import {createRoot} from "react-dom/client";
import {BrainCircuit, Globe2, ChartCandlestick, Activity, UserRound} from "lucide-react";
import {tabs, initialWorkspace, selectTab, selectSecondary, rememberDraft} from "./navigation.mjs";
import "./styles.css";
const icons = {ai:BrainCircuit,markets:Globe2,charts:ChartCandlestick,activity:Activity,you:UserRound};
const strings = {
en:{ai:"AI",markets:"Markets",charts:"Charts",activity:"Activity",you:"You",dev:"Development shell",hold:"Integration not verified",aiInfo:"Financial intelligence is not connected in this build. No simulated answers.",otherInfo:"This workspace is reserved for the existing VETO module. Live data is not connected.",draft:"Local draft only",secondary:"Second workspace",none:"None",theme:"Theme",language:"Language"},
ru:{ai:"AI",markets:"Рынки",charts:"Графики",activity:"Активность",you:"Профиль",dev:"Каркас разработки",hold:"Интеграция не проверена",aiInfo:"Финансовый интеллект в этой сборке не подключён. Ответы не имитируются.",otherInfo:"Раздел зарезервирован для существующего модуля VETO. Рыночные данные не подключены.",draft:"Только локальный черновик",secondary:"Второе пространство",none:"Нет",theme:"Тема",language:"Язык"}
};
function App(){
 const [state,setState]=useState(initialWorkspace), [lang,setLang]=useState("en"), [light,setLight]=useState(false);
 const s=strings[lang];
 function pane(tab){const Icon=icons[tab]; return <section key={tab} className="workspace" aria-label={s[tab]}><div className="section-label"><Icon size={20}/>{s[tab]}</div><h1>{s[hold]}</h1><p>{tab==="ai"?s.aiInfo:s.otherInfo}</p>{tab==="ai"&&<label className="draft">{s.draft}<textarea maxLength={4000} value={state.drafts.ai??""} onChange={e=>setState(v=>rememberDraft(v,"ai",e.target.value))}/></label>}</section>}
 return <div className={"app"+(light?" light":"")} lang={lang}><header><div><strong>VETO</strong><span> INTELLIGENCE</span><small>{s.dev}</small></div><div className="controls"><button aria-label={s.language} onClick={()=>setLang(v=>v==="en"?"ru":"en")}>{lang.toUpperCase()}</button><button aria-label={s.theme} aria-pressed={light} onClick={()=>setLight(v=>!v)}>{light?"☀":"◐"}</button></div></header><main><label className="dual">{s.secondary}<select value={state.secondary??""} onChange={e=>setState(v=>selectSecondary(v,e.target.value||null))}><option value="">{s.none}</option>{tabs.filter(t=>t!==state.active).map(t=><option key={t} value={t}>{s[t]}</option>)}</select></label><div className={"panes"+(state.secondary?" split":"")}>{pane(state.active)}{state.secondary&&pane(state.secondary)}</div></main><nav aria-label="VETO"><div>{tabs.map(t=>{const Icon=icons[t];return <button key={t} aria-current={state.active===t?"page":undefined} onClick={()=>setState(v=>selectTab(v,t))}><Icon size={22}/><span>{s[t]}</span></button>})}</div></nav></div>
}
createRoot(document.getElementById("root")).render(<App/>);
