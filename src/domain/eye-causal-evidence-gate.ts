import type {EyeImpactGraph,EyeImpactPath} from "./eye-impact-graph.ts";

/** Causal identification checkpoint. It MUST NOT turn a headline, timing
 * association or correlation into a causal or predictive conclusion.
 * Future quantitative event-study estimators may satisfy additional gates
 * only with documented methodology, baseline data and falsification tests.
 */
export type EyeCausalCriterionId=
  "SOURCE_CLOCK"|"ASSET_CONNECTION"|"CLOSED_CANDLE_REACTION"|
  "COMPARISON_BASELINE"|"CONFOUNDERS_AND_ALTERNATIVES";
export type EyeCausalCriterion={
  id:EyeCausalCriterionId;
  state:"RECORDED"|"LIMITED"|"MISSING";
  explanationEn:string;explanationRu:string;
};
export type EyeCausalReview={
  eventId:string;symbol:string;
  phase:"OBSERVATIONAL_RESEARCH"|"EVIDENCE_INCOMPLETE";
  verdict:"NOT_CAUSALLY_IDENTIFIED";
  conclusionAllowed:false;
  criteria:EyeCausalCriterion[];
  nextMethods:{en:string;ru:string}[];
};
export function reviewEyeCausalIdentification(
  graph:EyeImpactGraph,path:EyeImpactPath
):EyeCausalReview{
  const sourceTime=path.sourceTimeBasis;
  const hasWindow=path.window15mPct!==null||path.window60mPct!==null;
  const direct=path.explicitSelectedMention;
  const criteria:EyeCausalCriterion[]=[
    {id:"SOURCE_CLOCK",
      state:sourceTime==="PUBLISHER_PUBLISHED"?"RECORDED":"LIMITED",
      explanationEn:sourceTime==="PUBLISHER_PUBLISHED"
        ?"Publisher-declared release time is recorded, but first market awareness is unverified."
        :sourceTime==="INDEX_FIRST_SEEN"
        ?"First index-seen time is not the original event or release timestamp."
        :"The original timing basis has not been verified.",
      explanationRu:sourceTime==="PUBLISHER_PUBLISHED"
        ?"Время издателя записано, но неизвестно, когда рынок впервые получил информацию."
        :sourceTime==="INDEX_FIRST_SEEN"
        ?"Время первого обнаружения индексом не является временем самого события."
        :"Происхождение времени публикации не подтверждено."},
    {id:"ASSET_CONNECTION",state:direct?"RECORDED":"LIMITED",
      explanationEn:direct
        ?"The asset is explicitly named in the headline; impact remains unverified."
        :"Only possible economic exposure is proposed; the headline does not name this asset.",
      explanationRu:direct
        ?"Актив прямо назван в заголовке, но влияние на цену не подтверждено."
        :"Предложена только возможная экономическая связь; актив не назван в заголовке."},
    {id:"CLOSED_CANDLE_REACTION",state:hasWindow?"RECORDED":"MISSING",
      explanationEn:hasWindow
        ?"A closed-candle response around source time was measured; it is observational."
        :"No verified event-window price reaction is available.",
      explanationRu:hasWindow
        ?"Движение закрытых свечей вокруг времени источника измерено, но это лишь наблюдение."
        :"Нет проверенного измерения рыночной реакции вокруг события."},
    {id:"COMPARISON_BASELINE",state:"MISSING",
      explanationEn:"No identified counterfactual control group, unexpected-release benchmark or untreated comparison is available.",
      explanationRu:"Нет установленной контрольной группы, сравнения с неожиданностью релиза или контрольного сценария."},
    {id:"CONFOUNDERS_AND_ALTERNATIVES",state:"MISSING",
      explanationEn:"Simultaneous shocks, pre-trends, information leakage and other drivers have not been ruled out.",
      explanationRu:"Не исключены одновременные шоки, предшествующие тренды, утечки информации и другие причины."}
  ];
  return {
    eventId:path.eventId,symbol:graph.selectedSymbol,
    phase:hasWindow?"OBSERVATIONAL_RESEARCH":"EVIDENCE_INCOMPLETE",
    verdict:"NOT_CAUSALLY_IDENTIFIED",conclusionAllowed:false,criteria,
    nextMethods:[
      {en:"Verify original release time and pre-release expectations",
        ru:"Уточнить время выхода информации и ожидания до релиза"},
      {en:"Choose an unaffected comparison market or defensible baseline",
        ru:"Подобрать контрольный рынок или обоснованный сценарий без события"},
      {en:"Test pre-trends, confounders, robustness and placebo windows",
        ru:"Проверить прежние тренды, альтернативные факторы и плацебо-окна"},
      {en:"Cross-check independent sources and out-of-sample events",
        ru:"Сверить независимые источники и проверить другие исторические события"}
    ]
  };
}
