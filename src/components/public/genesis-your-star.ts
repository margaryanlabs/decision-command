import { GENESIS_MINDS, type GenesisMind } from "./genesis-orb-minds";

/** A private on-device preview. Never a reserved founder number or registered participant. */
export type GenesisPersonalStar = {
  category: "lesson" | "rule" | "belief" | "advice";
  message: string;
  author: string;
};

const MATCHING_THEMES: ReadonlyArray<{ id: string; tokens: readonly string[] }> = [
  {id:"marks",tokens:["risk","risky","uncertaint","downside","риск","неопредел","опасн","вероятност"]},
  {id:"tudor-jones",tokens:["loss","lose","stop","drawdown","capital","потер","убыт","стоп","капитал"]},
  {id:"munger",tokens:["mistake","bias","error","stupid","ошиб","глуп","эмоц","самообман"]},
  {id:"livermore",tokens:["patien","wait","trend","hold","терпен","ждать","ожида","тренд"]},
  {id:"graham",tokens:["value","price","margin","ценност","цена","оценк","дешев"]},
  {id:"dalio",tokens:["diversi","econom","cycle","inflation","диверси","эконом","цикл","инфляц"]},
  {id:"soros",tokens:["wrong","change my mind","belief","пересмотр","неправ","убежден"]},
  {id:"seykota",tokens:["system","disciplin","rule","систем","дисциплин","правил"]},
  {id:"druckenmiller",tokens:["size","conviction","position","размер","позици","убежден"]},
  {id:"templeton",tokens:["contrarian","crowd","consensus","толп","консенсус","против"]},
  {id:"darvas",tokens:["breakout","confirm","signal","пробой","подтвержд","сигнал"]},
  {id:"buffett",tokens:["business","long term","investment","бизнес","долгосроч","инвест"]},
];

/** A simple deterministic editorial suggestion, NOT AI analysis or an attribution of a quotation. */
export function relatedGenesisMind(star: GenesisPersonalStar): GenesisMind {
  const text = star.message.toLocaleLowerCase();
  const scores = MATCHING_THEMES.map(theme => ({
    id: theme.id,
    score: theme.tokens.reduce((sum, token) => sum + (text.includes(token) ? 1 : 0), 0),
  }));
  scores.sort((a,b)=>b.score-a.score);
  const selected = scores[0]?.score ? scores[0].id : star.category==="rule" ? "seykota" : star.category==="advice" ? "munger" : star.category==="belief" ? "soros" : "marks";
  return GENESIS_MINDS.find(mind=>mind.id===selected) ?? GENESIS_MINDS[0]!;
}
