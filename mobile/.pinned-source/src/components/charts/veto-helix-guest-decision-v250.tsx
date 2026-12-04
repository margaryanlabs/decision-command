/**
 * V250 • Distinct visual explanations for the guest-only HELIX journey.
 * Deliberately schematic: no synthetic market ticks, exchange balances,
 * live positions, performance figures, or implied order execution.
 */
import type {ReactNode} from "react";

type DecisionStage = "observe" | "research" | "challenge" | "decide" | "control" | "remember" | "execute";

function Grid() {
 return <g className="vh250-grid" stroke="currentColor" fill="none" strokeWidth=".65">
  <path d="M26 24H494M26 68H494M26 112H494M26 156H494M26 200H494"/>
  <path d="M40 15V205M128 15V205M216 15V205M304 15V205M392 15V205M480 15V205"/>
 </g>;
}
function Caption({value,sub}:{value:string;sub:string}){
 return <span className="vh250-legend-item"><strong>{value}</strong><small>{sub}</small></span>;
}
function VisualShell({children}:{children:ReactNode}){
 return <svg className="vh250-visual" viewBox="0 0 520 220" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
  <Grid/>{children}
 </svg>;
}
export function HelixDecisionGraphic({stage,ru}:{stage:DecisionStage;ru:boolean}) {
 const descriptions={
   observe:ru?"Схема: рыночные источники формируют общий контекст":"Schematic: market sources establish a unified context",
   research:ru?"Схема: данные и условия формируют проверяемую гипотезу":"Schematic: evidence and conditions form a testable hypothesis",
   challenge:ru?"Схема: три возможных сценария, не торговые сигналы":"Schematic: three possible scenarios, not trading signals",
   decide:ru?"Схема: решение ждать при недостатке доказательств":"Schematic: wait when evidence is insufficient",
   remember:ru?"Схема: запись гипотезы и причины ожидания":"Schematic: retain hypothesis and reasons to wait",
   control:ru?"Схема: проверка риска и разрешения перед торговым действием":"Schematic: risk and authorization checks before any trade",
   execute:ru?"Схема: разрешённый путь от решения к подключённой бирже":"Schematic: permission-gated route from decision to connected venue"
 };
 return <div className="vh250-scene" key={stage} data-helix-visual-story={stage}
  role="img" aria-label={descriptions[stage]}>
  <div className="vh250-scene-top">
   <span>HELIX / {stage.toUpperCase()}</span>
   <span>{ru?"СХЕМА ПРОЦЕССА":"DECISION SYSTEM"}</span>
  </div>
  {stage==="observe" && <>
   <VisualShell>
    <g className="vh250-paths">
     <path className="vh250-wire" pathLength="1" d="M49 47C125 47 145 96 222 106" />
     <path className="vh250-wire vh250-delay-1" pathLength="1" d="M49 110H222"/>
     <path className="vh250-wire vh250-delay-2" pathLength="1" d="M49 173C125 173 145 125 222 113"/>
     <path className="vh250-wire vh250-delay-3" pathLength="1" d="M252 111H438"/>
    </g>
    {[47,110,173].map((y,i)=><g key={y}>
     <circle className={"vh250-node vh250-node-"+i} cx="49" cy={y} r="6"/>
     <circle cx="49" cy={y} r="16" fill="none" stroke="#8D8D96" opacity=".35"/>
    </g>)}
    <circle cx="237" cy="110" r="29" className="vh250-ring"/>
    <circle cx="237" cy="110" r="9" className="vh250-node vh250-node-core"/>
    <circle cx="438" cy="110" r="31" fill="#25191F" stroke="#681A2B" strokeWidth="1.5"/>
    <path d="M421 111L433 122L453 99" fill="none" stroke="#ECECF0" strokeWidth="2.2"/>
    <text x="47" y="27" className="vh250-svg-label">01</text>
    <text x="47" y="91" className="vh250-svg-label">02</text>
    <text x="47" y="154" className="vh250-svg-label">03</text>
    <text x="237" y="160" textAnchor="middle" className="vh250-svg-label">{ru?"ОЦЕНКА":"EVALUATE"}</text>
   </VisualShell>
   <div className="vh250-legend">
    <Caption value={ru?"Источники":"Sources"} sub={ru?"Проверка данных":"Data integrity"}/>
    <Caption value={ru?"Режим рынка":"Market regime"} sub={ru?"Структура и ликвидность":"Structure & liquidity"}/>
    <Caption value={ru?"Контекст":"Context"} sub={ru?"Перед гипотезой":"Before hypothesis"}/>
   </div>
  </>}
  {stage==="research" && <>
   <VisualShell>
    <g className="vh250-paths">
     <path className="vh250-wire" pathLength="1" d="M92 57C173 57 170 111 235 111"/>
     <path className="vh250-wire vh250-delay-1" pathLength="1" d="M92 167C173 167 170 111 235 111"/>
     <path className="vh250-wire vh250-delay-2" pathLength="1" d="M235 111H315"/>
    </g>
    <rect x="42" y="34" width="105" height="47" rx="9" className="vh250-soft-panel"/>
    <rect x="42" y="143" width="105" height="47" rx="9" className="vh250-soft-panel"/>
    <text x="94" y="62" textAnchor="middle" className="vh250-svg-strong">{ru?"ДАННЫЕ":"EVIDENCE"}</text>
    <text x="94" y="171" textAnchor="middle" className="vh250-svg-strong">{ru?"УСЛОВИЯ":"CONDITIONS"}</text>
    <path d="M237 85L263 111L237 137L211 111Z" fill="#24191F" stroke="#B9B9C2" strokeWidth="1.5"/>
    <circle cx="237" cy="111" r="5.5" className="vh250-node vh250-node-core"/>
    <rect x="315" y="77" width="159" height="70" rx="10" fill="#21191E" stroke="#681A2B" strokeWidth="1.6"/>
    <text x="394" y="106" textAnchor="middle" className="vh250-svg-strong">{ru?"ГИПОТЕЗА":"HYPOTHESIS"}</text>
    <text x="394" y="127" textAnchor="middle" className="vh250-svg-label">{ru?"ДОСТУПНА ДЛЯ ПРОВЕРКИ":"TESTABLE"}</text>
   </VisualShell>
   <div className="vh250-legend">
    <Caption value={ru?"Контекст":"Context"} sub={ru?"Источники и структура":"Sources & structure"}/>
    <Caption value={ru?"Условия":"Conditions"} sub={ru?"Подтверждение идеи":"Confirmation rules"}/>
    <Caption value={ru?"Отмена":"Invalidation"} sub={ru?"Когда идея неверна":"When the thesis fails"}/>
   </div>
  </>}
  {stage==="challenge" && <>
   <VisualShell>
    <g className="vh250-paths">
     <path className="vh250-wire" pathLength="1" d="M54 109H194"/>
     <path className="vh250-wire vh250-delay-1" pathLength="1" d="M194 109C232 109 240 42 290 42H338"/>
     <path className="vh250-wire vh250-delay-2" pathLength="1" d="M194 109H338"/>
     <path className="vh250-wire vh250-delay-3" pathLength="1" d="M194 109C232 109 240 175 290 175H338"/>
    </g>
    <rect x="40" y="78" width="130" height="62" rx="10" className="vh250-soft-panel"/>
    <text x="105" y="105" textAnchor="middle" className="vh250-svg-strong">{ru?"ГИПОТЕЗА":"HYPOTHESIS"}</text>
    <text x="105" y="124" textAnchor="middle" className="vh250-svg-label">{ru?"ПРОВЕРКА":"CHALLENGE"}</text>
    <circle cx="194" cy="109" r="6" className="vh250-node vh250-node-core"/>
    <rect x="337" y="19" width="140" height="47" rx="8" className="vh250-soft-panel"/>
    <rect x="337" y="85" width="140" height="47" rx="8" fill="#2B1C23" stroke="#681A2B" strokeWidth="1.6"/>
    <rect x="337" y="151" width="140" height="47" rx="8" className="vh250-soft-panel"/>
    <text x="407" y="47" textAnchor="middle" className="vh250-svg-strong">LONG</text>
    <text x="407" y="113" textAnchor="middle" className="vh250-svg-strong">WAIT</text>
    <text x="407" y="179" textAnchor="middle" className="vh250-svg-strong">SHORT</text>
   </VisualShell>
   <div className="vh250-legend">
    <Caption value={ru?"Основная идея":"Primary case"} sub={ru?"Условия входа":"Entry conditions"}/>
    <Caption value={ru?"Альтернатива":"Alternative"} sub={ru?"Противоположный сценарий":"Opposing scenario"}/>
    <Caption value="WAIT" sub={ru?"Полноценный вариант":"A valid outcome"}/>
   </div>
  </>}
  {stage==="control" && <>
   <VisualShell>
    <g className="vh250-paths">
     <path className="vh250-wire" pathLength="1" d="M65 79H181"/>
     <path className="vh250-wire vh250-delay-1" pathLength="1" d="M65 145H181"/>
     <path className="vh250-wire vh250-delay-2" pathLength="1" d="M344 111H442"/>
    </g>
    <rect x="32" y="54" width="135" height="50" rx="9" className="vh250-soft-panel"/>
    <rect x="32" y="119" width="135" height="50" rx="9" className="vh250-soft-panel"/>
    <text x="100" y="84" textAnchor="middle" className="vh250-svg-strong">{ru?"ЛИМИТЫ":"LIMITS"}</text>
    <text x="100" y="150" textAnchor="middle" className="vh250-svg-strong">{ru?"ДОПУСК":"PERMISSION"}</text>
    <circle cx="259" cy="110" r="80" fill="#21191E" stroke="#414049" strokeWidth="1"/>
    <circle cx="259" cy="110" r="61" fill="none" stroke="#681A2B" strokeWidth="1.6"/>
    <path d="M259 59L298 76V103C296 138 277 157 259 165C241 157 222 138 220 103V76Z" fill="#351D27" stroke="#F5F5F6" strokeWidth="1.8"/>
    <path d="M242 109L254 121L280 95" fill="none" stroke="#F5F5F6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    <rect x="391" y="81" width="112" height="60" rx="9" fill="#24191F" stroke="#681A2B" strokeWidth="1.4"/>
    <text x="447" y="106" textAnchor="middle" className="vh250-svg-strong">{ru?"ПРОВЕРКА":"GATE"}</text>
    <text x="447" y="123" textAnchor="middle" className="vh250-svg-label">WAIT / GO</text>
   </VisualShell>
   <div className="vh250-legend">
    <Caption value="Risk Mandate" sub={ru?"Лимиты конкретного счёта":"Account-specific limits"}/>
    <Caption value={ru?"Проверка":"Verification"} sub={ru?"До исполнения":"Before execution"}/>
    <Caption value="WAIT" sub={ru?"Если условия не выполнены":"If conditions fail"}/>
   </div>
  </>}
  {stage==="decide" && <>
   <VisualShell>
    <path className="vh250-wire" pathLength="1" d="M160 110H214M310 110H365"/>
    <rect x="20" y="75" width="140" height="70" rx="10" className="vh250-soft-panel"/>
    <text x="90" y="103" textAnchor="middle" className="vh250-svg-strong">{ru?"ДАННЫЕ":"EVIDENCE"}</text>
    <text x="90" y="125" textAnchor="middle" className="vh250-svg-label">{ru?"НЕДОСТАТОЧНО":"INSUFFICIENT"}</text>
    <circle cx="262" cy="110" r="47" fill="#25191F" stroke="#681A2B" strokeWidth="1.8"/>
    <path d="M252 90V130M272 90V130" stroke="#F5F5F6" strokeWidth="5" strokeLinecap="round"/>
    <rect x="365" y="75" width="135" height="70" rx="10" fill="#21191E" stroke="#681A2B"/>
    <text x="432" y="103" textAnchor="middle" className="vh250-svg-strong">WAIT</text>
    <text x="432" y="125" textAnchor="middle" className="vh250-svg-label">{ru?"НЕ ВХОДИМ":"NO ENTRY"}</text>
   </VisualShell>
   <div className="vh250-legend"><Caption value={ru?"Преимущество":"Edge"} sub={ru?"Не доказано":"Not established"}/><Caption value="WAIT" sub={ru?"Осознанное решение":"Intentional decision"}/><Caption value={ru?"Действие":"Action"} sub={ru?"Ждать данных":"Await evidence"}/></div>
  </>}
  {stage==="remember" && <>
   <VisualShell>
    <path className="vh250-wire" pathLength="1" d="M62 47H195V110H247M62 110H247M62 173H195V110"/>
    {[47,110,173].map((y,i)=><g key={y}><circle cx="62" cy={y} r="12" className="vh250-node"/><text x="83" y={y+4} className="vh250-svg-label">{["IDEA","WAIT","REVIEW"][i]}</text></g>)}
    <rect x="247" y="41" width="235" height="138" rx="12" fill="#21191E" stroke="#681A2B" strokeWidth="1.5"/>
    <text x="364" y="70" className="vh250-svg-strong" textAnchor="middle">{ru?"ПАМЯТЬ РЕШЕНИЙ":"DECISION MEMORY"}</text>
    {[91,119,147].map(y=><g key={y}><circle cx="269" cy={y} r="3" fill="#B6B6BF"/><path d={`M281 ${y}H459`} stroke="#777780" strokeWidth="1.3"/></g>)}
   </VisualShell>
   <div className="vh250-legend"><Caption value={ru?"Гипотеза":"Hypothesis"} sub={ru?"Условия проверки":"Test conditions"}/><Caption value="WAIT" sub={ru?"Причина ожидания":"Reason to wait"}/><Caption value={ru?"Следующий шаг":"Next step"} sub={ru?"Новое наблюдение":"New observation"}/></div>
  </>}
  {stage==="execute" && <>
   <VisualShell>
    <g className="vh250-paths">
     <path className="vh250-wire" pathLength="1" d="M151 112H191"/>
     <path className="vh250-wire vh250-delay-1" pathLength="1" d="M311 112H355"/>
    </g>
    <rect x="25" y="68" width="135" height="88" rx="11" className="vh250-soft-panel"/>
    <rect x="191" y="68" width="120" height="88" rx="11" fill="#25191E" stroke="#681A2B" strokeWidth="1.5"/>
    <rect x="355" y="68" width="139" height="88" rx="11" className="vh250-soft-panel"/>
    <circle cx="93" cy="88" r="5" className="vh250-node"/>
    <circle cx="252" cy="88" r="5" className="vh250-node vh250-node-core"/>
    <circle cx="425" cy="88" r="5" className="vh250-node"/>
    <text x="93" y="113" textAnchor="middle" className="vh250-svg-strong">{ru?"РЕШЕНИЕ":"DECISION"}</text>
    <text x="252" y="113" textAnchor="middle" className="vh250-svg-strong">{ru?"ДОПУСК":"GATE"}</text>
    <text x="425" y="113" textAnchor="middle" className="vh250-svg-strong">{ru?"БИРЖА":"EXCHANGE"}</text>
    <text x="93" y="135" textAnchor="middle" className="vh250-svg-label">{ru?"ОБОСНОВАНО":"VERIFIED"}</text>
    <text x="252" y="135" textAnchor="middle" className="vh250-svg-label">{ru?"РАЗРЕШЕНИЯ":"PERMISSIONS"}</text>
    <text x="425" y="135" textAnchor="middle" className="vh250-svg-label">{ru?"ПОДКЛЮЧЕНИЕ":"CONNECTED"}</text>
   </VisualShell>
   <div className="vh250-legend">
    <Caption value={ru?"Решение":"Decision"} sub={ru?"С доказательствами":"With supporting evidence"}/>
    <Caption value={ru?"Риск и допуск":"Risk & access"} sub={ru?"Отдельная проверка":"Independent checks"}/>
    <Caption value={ru?"Рабочий контур":"Workspace"} sub={ru?"Счёт, ордера, позиции":"Account, orders, positions"}/>
   </div>
  </>}
  <span className="vh250-scene-note">{ru?"Схема продукта — не реальный торговый сигнал.":"Product workflow illustration · not a live trading signal."}</span>
 </div>;
}
