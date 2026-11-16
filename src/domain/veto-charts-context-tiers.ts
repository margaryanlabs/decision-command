/**
 * V178 VETO Charts content packaging proposal, NOT an entitlement or paywall.
 * Source of bilingual copy for /pricing. API authorization must depend solely
 * on a verified, unexpired Charts-only server membership and feature readiness.
 * No client-visible plan label authorizes access to private or billable data.
 */
import type {ChartsPlanId,ChartsLocale} from "./veto-charts-commerce.ts";

export const CHARTS_TRUST_FIELDS_ALWAYS_VISIBLE=[
 "source_venue_and_market_type",
 "last_observed_utc_and_freshness",
 "quality_missing_or_stale_state",
 "no_trade_and_wait_reasons",
 "risk_warnings_and_assumption_limits",
 "virtual_vs_real_trade_disclosure",
] as const;

type Translation={ru:string;en:string};
export type ChartsContextDimension={
 id:"source"|"market"|"derivatives"|"decision"|"risk"|"paper"|"proof"|"memory"|"alerts";
 label:Translation;
 tiers:Record<Exclude<ChartsPlanId,"HELIX">,Translation>;
};

/**
 * Proposed depth of *explanation*, not source access rights or execution
 * authority. Higher tiers inherit all basic safety notices from Free.
 * Null / 451 / 429 / stale sources remain unavailable on every plan.
 */
export const CHARTS_CONTEXT_DIMENSIONS:readonly ChartsContextDimension[]=[
 {id:"source",label:{ru:"Достоверность данных",en:"Data integrity"},
  tiers:{
   FREE:{ru:"Биржа и тип рынка, время UTC, свежесть, пропуски, причины WAIT.",en:"Venue and instrument type, UTC time, freshness, gaps and WAIT reasons."},
   PLUS:{ru:"То же, плюс история источника и объяснение расхождений.",en:"Same, plus source history and discrepancy explanations."},
   PRO:{ru:"То же, плюс сравнение подтверждённых источников.",en:"Same, plus verified cross-source comparison."},
   RESEARCH:{ru:"То же, плюс экспорт паспорта происхождения, когда доступен.",en:"Same, plus provenance exports when available."},
  }},
 {id:"market",label:{ru:"Рыночный режим и структура",en:"Market regime and structure"},
  tiers:{
   FREE:{ru:"Кратко: тренд, диапазон, волатильность, базовые уровни.",en:"Brief trend, range, volatility and basic levels."},
   PLUS:{ru:"Несколько таймфреймов, уровни и аргументы за/против сценария.",en:"Multiple timeframes, levels and evidence for/against a scenario."},
   PRO:{ru:"Сравнение режимов, структурных сдвигов и альтернативных сценариев.",en:"Regime shifts, structure changes and alternative scenarios."},
   RESEARCH:{ru:"Сравнение режимов по рынкам и историческим выборкам.",en:"Cross-market regime comparison and historical cohorts."},
  }},
 {id:"derivatives",label:{ru:"Ликвидность и деривативы",en:"Liquidity and derivatives"},
  tiers:{
   FREE:{ru:"Доступные спред и объём; отсутствующие данные не выдумываются.",en:"Available spread and volume; missing data is never invented."},
   PLUS:{ru:"Funding и OI там, где источник это действительно поддерживает.",en:"Funding and OI only where the provider really supports them."},
   PRO:{ru:"Изменения OI/funding, стресс ликвидности, сравнительный контекст.",en:"OI/funding changes, liquidity stress and comparative context."},
   RESEARCH:{ru:"Глубокие временные срезы при наличии прав на данные.",en:"Deeper time-series research when data rights permit."},
  }},
 {id:"decision",label:{ru:"Decision Card",en:"Decision Card"},
  tiers:{
   FREE:{ru:"Короткий вывод, что известно, почему WAIT и где сценарий недействителен.",en:"Short verdict, known evidence, why WAIT and what invalidates the idea."},
   PLUS:{ru:"Полная гипотеза и альтернатива, аргументы и контрольный список.",en:"Full hypothesis and alternative, evidence and checklist."},
   PRO:{ru:"Challenge Engine: контраргументы, HTF, качество и исполнение.",en:"Challenge Engine: counter-evidence, HTF, data and execution risks."},
   RESEARCH:{ru:"Версионированные решения с расширенной проверкой гипотез.",en:"Versioned decisions with deeper hypothesis audits."},
  }},
 {id:"risk",label:{ru:"Риск до решения",en:"Risk before decision"},
  tiers:{
   FREE:{ru:"Базовый риск, стоп, комиссия/проскальзывание и предупреждения.",en:"Basic sizing, stop, fees/slippage and risk warnings."},
   PLUS:{ru:"Сохраняемый Risk Budget и сравнение нескольких вариантов сделки.",en:"Saved Risk Budget and comparison of possible trades."},
   PRO:{ru:"Проверки по волатильности, экспозиции и рыночному режиму.",en:"Volatility-, exposure- and regime-aware checks."},
   RESEARCH:{ru:"Портфельные стресс-сценарии и лимиты исследовательских прогонов.",en:"Portfolio stress cases and research-run limits."},
  }},
 {id:"paper",label:{ru:"Paper Bot и журнал",en:"Paper Bot and journal"},
  tiers:{
   FREE:{ru:"Знакомство с forward paper и честные виртуальные результаты.",en:"Forward-paper introduction and honestly labeled virtual results."},
   PLUS:{ru:"Личный журнал, заметки, разбор исполнения и расходов.",en:"Personal journal, notes, fill and fee review."},
   PRO:{ru:"Серверный Paper Bot, стратегия, защитные ограничения, журнал и итоги.",en:"Server Paper Bot, strategy, risk protections, ledger and outcomes."},
   RESEARCH:{ru:"Сравнение нескольких forward-прогонов и условий рынка.",en:"Compare multiple forward runs and market regimes."},
  }},
 {id:"proof",label:{ru:"Проверка стратегий",en:"Strategy evidence"},
  tiers:{
   FREE:{ru:"Честный статус: подтверждено, недостаточно данных или неизвестно.",en:"Honest status: supported, insufficient evidence or unknown."},
   PLUS:{ru:"Базовая карточка стратегии, выборка и учёт расходов.",en:"Basic strategy card, sample size and modeled costs."},
   PRO:{ru:"OOS, forward, просадка, режимы и ограничения доказательств.",en:"OOS, forward results, drawdown, regimes and proof limitations."},
   RESEARCH:{ru:"Сравнение выборок, сценариев и воспроизводимые исследовательские экспорты.",en:"Cohort/scenario comparison and reproducible research exports."},
  }},
 {id:"memory",label:{ru:"Память решений",en:"Decision memory"},
  tiers:{
   FREE:{ru:"Публичные примеры и объяснение прошлых ошибок.",en:"Public examples and lessons from documented errors."},
   PLUS:{ru:"Личная история заметок и обоснований решений.",en:"Private history of notes and decision rationales."},
   PRO:{ru:"Decision → Paper → Outcome там, где серверная связь доказана.",en:"Decision → Paper → Outcome only where server linkage is verified."},
   RESEARCH:{ru:"Сопоставление решений по условиям и выборкам после проверки.",en:"Decision cohorts and condition-based review after validation."},
  }},
 {id:"alerts",label:{ru:"Сканер и уведомления",en:"Scanner and alerts"},
  tiers:{
   FREE:{ru:"Ручной просмотр исследовательских идей без исполнения.",en:"Manual browse of research ideas without execution."},
   PLUS:{ru:"Персональные списки наблюдения и базовые сигналы об условиях.",en:"Personal watchlists and basic condition alerts."},
   PRO:{ru:"Сканер нескольких рынков, сложные фильтры и уведомления.",en:"Multi-market Scanner, richer filters and alerts."},
   RESEARCH:{ru:"Пакетные проверки и API только после отдельного релиза.",en:"Batch checks and API only after a separate release."},
  }},
] as const;

export const CHARTS_CONTEXT_LAUNCH_STATE={
 FREE:"EXISTING_OR_PARTIAL",
 PLUS:"PROPOSED_NOT_ENTITLED",
 PRO:"PROPOSED_NOT_ENTITLED",
 RESEARCH:"FUTURE_NOT_AVAILABLE",
 HELIX:"FUTURE_NOT_AVAILABLE",
} as const satisfies Record<ChartsPlanId,string>;

export function chartsContextCopy(
 plan:ChartsPlanId,locale:ChartsLocale,
):readonly {id:ChartsContextDimension["id"];label:string;description:string}[]{
 return CHARTS_CONTEXT_DIMENSIONS.map(item=>({
  id:item.id,label:item.label[locale],description:item.tiers[plan==="HELIX"?"PRO":plan][locale],
 }));
}
