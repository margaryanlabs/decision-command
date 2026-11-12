/**
 * VETO Community taxonomy: editorial categories for hypotheses.
 * Tags represent what an author studies, never independently verified performance.
 */
export const COMMUNITY_RESEARCH_TAGS=[
  {id:"structure",ru:"Структура",en:"Structure",ruHint:"Рыночная структура",enHint:"Market structure"},
  {id:"breakout",ru:"Пробой",en:"Breakout",ruHint:"Сценарии пробоя",enHint:"Breakout hypotheses"},
  {id:"liquidity",ru:"Ликвидность",en:"Liquidity",ruHint:"Потоки и ликвидность",enHint:"Flow and liquidity"},
  {id:"risk",ru:"Риск",en:"Risk",ruHint:"Управление риском",enHint:"Risk discipline"},
  {id:"macro",ru:"Макро",en:"Macro",ruHint:"События и рынки",enHint:"Events and markets"},
  {id:"validation",ru:"Проверка",en:"Validation",ruHint:"Проверка аргументов",enHint:"Testing hypotheses"},
] as const;

export type CommunityResearchTag=(typeof COMMUNITY_RESEARCH_TAGS)[number]["id"];
export const MAX_COMMUNITY_TAGS=3;

const valid=new Set<string>(COMMUNITY_RESEARCH_TAGS.map(item=>item.id));
export function normalizeCommunityTags(input:readonly string[]):CommunityResearchTag[]{
  return Array.from(new Set(input.filter(id=>valid.has(id)))).slice(0,MAX_COMMUNITY_TAGS) as CommunityResearchTag[];
}
export function researchTagName(tag:CommunityResearchTag,lang:"ru"|"en"):string{
  return COMMUNITY_RESEARCH_TAGS.find(entry=>entry.id===tag)?.[lang]||tag;
}
