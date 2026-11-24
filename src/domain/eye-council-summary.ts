/** Read-only presentation of the Council report, not an alternative model or decision engine. */
const labels={analyst:["Рыночный аналитик","Market analyst"],challenger:["Независимая проверка","Independent challenge"],investment:["Финансовая отчётность","Financial statements"],digital_assets:["Цифровые активы","Digital assets"],portfolio_risk:["Портфельный риск","Portfolio risk"],commodities:["Сырьевые рынки","Commodities"],geopolitics:["Геополитика","Geopolitics"],equities:["Фондовый рынок","Equities"],synthesizer:["Итоговый вывод","Synthesis"]} as const;
export type EyeCouncilStage={role:string;status:string;text:string|null};
export function eyeCouncilRole(role:string,ru:boolean):string{
  return Object.hasOwn(labels,role)?labels[role as keyof typeof labels][ru?0:1]:(ru?"Исследователь":"Researcher");
}
export function summarizeEyeCouncil(status:string,stages:readonly EyeCouncilStage[]){
  const unique=new Set(stages.map(s=>s.role));
  const known=stages.length>=3&&stages.length<=9&&unique.size===stages.length&&stages.every(s=>Object.hasOwn(labels,s.role));
  const core=["analyst","challenger","synthesizer"].every(r=>unique.has(r));
  const completed=stages.filter(s=>s.status==="COMPLETED"&&typeof s.text==="string"&&s.text.trim().length>0);
  const synthesis=completed.find(s=>s.role==="synthesizer");
  const complete=known&&core&&status==="COMPLETED"&&completed.length===stages.length&&!!synthesis;
  return {complete,completed:completed.length,total:stages.length,synthesis:complete?synthesis!.text:null,specialists:stages.filter(s=>s.role!=="synthesizer")};
}
