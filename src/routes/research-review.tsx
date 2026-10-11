import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useMemo,useState} from "react";
import {
  ArrowLeft,ArrowRight,BookOpenCheck,CheckCircle2,Clock3,
  Download,FlaskConical,GitCompareArrows,LockKeyhole,RefreshCw,
  ShieldAlert,ShieldCheck,TriangleAlert,Database,Users,
} from "lucide-react";
import {
  BarChart,Bar,Cell,CartesianGrid,LineChart,Line,
  ResponsiveContainer,ReferenceLine,Tooltip,XAxis,YAxis,
} from "recharts";
import {PublicNav} from "@/components/public/public-nav";
import { ResearchSectionNav } from "@/components/research/research-section-nav";
import {useAcademyLanguage,ACADEMY_LANGUAGES} from "@/lib/academy-language";
import {supabase} from "@/lib/supabase";
import {parseResearchMonitor,type ResearchHealthReport} from "@/domain/education/research-monitor-020";
import {parseH017Report,type H017Report} from "@/domain/education/h017-public";
import {reviewPublishedFrontierLedger,type FrontierEditorialReview} from "@/domain/education/frontier-editorial-review-021";
import {
  reviewScientificEvidence,
  type ResearchReviewGate,type ResearchGateId,type ReviewDisposition,
} from "@/domain/education/research-peer-review-021";

export const Route=createFileRoute("/research-review")({
  head:()=>({meta:[
    {title:"VETO Research Peer Review 021 — automated methodology audit"},
    {name:"description",content:"Review published VETO Forward Paper research quality, preregistration, prospective samples, false-discovery risks and external replication limitations. Not independent peer review."},
  ]}),component:ResearchReviewPage,
});
const keys:ResearchGateId[]=[
 "SOURCE_RECORDS","SOURCE_FRESHNESS","SOURCE_PROVENANCE",
 "ACCOUNT_RECONCILIATION","PREREGISTRATION","PROSPECTIVE_SAMPLE",
 "MISSINGNESS","STATISTICAL_DESIGN","MULTIPLE_TESTING",
 "REPLICATION","EXECUTION_REALITY",
];
const color:Record<ReviewDisposition,string>={
 PASS_INTERNAL:"#8fb8a1",WARNING:"#f3bc88",BLOCKED:"#ff806e",NOT_RUN:"#647789",
};
const locale={
 ru:{
  back:"VETO RESEARCH MONITOR",eyebrow:"MARGARYAN LABS / REVIEW ENGINE / 021",
  title:"КРАСИВЫЙ РЕЗУЛЬТАТ —",em:"ЕЩЁ НЕ ОТКРЫТИЕ.",
  description:"Открытая методологическая проверка наших собственных экспериментов. Мы проверяем источник, математическую согласованность, пропущенные наблюдения, предварительную регистрацию и риски ложноположительных выводов.",
  caution:"ВНУТРЕННЯЯ АВТОМАТИЧЕСКАЯ ПРОВЕРКА · НЕ НЕЗАВИСИМОЕ PEER REVIEW",
  unavailable:"Нет доступных проверенных публичных данных. Не заменяем их демонстрацией.",
  error:"Не удалось проверить опубликованные журналы. Проверка не пройдена — это не означает, что модели прибыльны или убыточны.",
  loading:"Запрашиваем опубликованные исследовательские журналы...",retry:"Повторить",
  verdict:"РЕШЕНИЕ ВНУТРЕННЕГО РЕЦЕНЗЕНТА",decision:"НАУЧНОЕ ПРЕИМУЩЕСТВО НЕ ПОДТВЕРЖДЕНО",
  noIndependent:"Внешние независимые рецензенты не участвовали, а независимый биржевой источник не подтверждён.",
  observed:"Новых рыночных наблюдений",window:"Проверено в текущем окне",gates:"Проверок методологии",h017:"Настоящих исходов H017",
  pass:"Внутренне согласовано",warn:"Есть ограничения",block:"Недостаточно доказательств",waiting:"Ещё не проводилось",
  matrix:"МЕТОДОЛОГИЧЕСКИЙ ПАСПОРТ",matrixSub:"Каждая проверка ссылается только на доступные данные либо явно отмечает, что доказательств нет. Здесь нет выдуманного процента уверенности.",
  gateStates:"СОСТОЯНИЕ 11 ПРОВЕРОК",gateStatesSub:"Количество фактически пройденных внутренних проверок, ограничений и заблокированных научных выводов — не рейтинг стратегий.",
  sourceChart:"ЦЕЛОСТНОСТЬ ЗАПИСЕЙ ИСТОЧНИКА",sourceChartSub:"Последние 120 настоящих событий: количество виртуальных счетов на каждое наблюдение и ошибки их учёта.",
  science:"ПУТЬ К НАУЧНОМУ ПОДТВЕРЖДЕНИЮ",next:"Следующий необходимый уровень",steps:["01 / ИСТОЧНИК И УЧЁТ","02 / ПРОТОКОЛ ДО ИСХОДА","03 / СТАТИСТИЧЕСКАЯ ПРОВЕРКА","04 / НЕЗАВИСИМОЕ ПОВТОРЕНИЕ"],
  nextDesc:"Для публикации доказанного преимущества понадобятся независимые данные, корректная оценка зависимых прогнозов и статистической мощности, контроль множественных проверок и повторение на новых периодах.",
  passport:"СКАЧАТЬ ПАСПОРТ ПРОВЕРКИ",passportNote:"Включает только публичную проекцию и вычисленные ограничения. Экспорт не является криптографически заверенным сторонним заключением.",
  fresh:"Последнее обновление",monitor:"Исходные данные мониторинга",h017link:"Протокол H017",
  legacy:"FINANCIAL FRONTIER / ИСТОРИЧЕСКИЕ ИССЛЕДОВАНИЯ",
  legacyDesc:"Ранее опубликованные E0–E2 — отдельные исторические исследования; они не превращаются в подтверждённые прогнозы H017 и не рассматриваются здесь как независимая репликация.",
  registry:"РЕЕСТР ОПУБЛИКОВАННЫХ ИССЛЕДОВАНИЙ",registryMissing:"Реестр научных исследований недоступен. Не подменяем его предположениями.",registryStats:"Архивные эксперименты",registryNoData:"Без прямых L2-данных",registryInconclusive:"Интервал включает ноль",registryDescriptive:"Интервал не включает ноль",registryNote:"Даже когда описательный интервал не включает ноль, это ещё не независимое доказательство нового принципа рынка: выбор модели, календарные шоки и повторные проверки могут влиять на результат.",dataGap:"НЕТ ПРЯМЫХ ДАННЫХ",ciCross:"ИНТЕРВАЛ ВКЛЮЧАЕТ НОЛЬ",ciNonzero:"НЕЗАВИСИМАЯ РЕПЛИКАЦИЯ ОТСУТСТВУЕТ",
  noH017:"H017 пока не зарегистрирован и не собирает исходы. Это не ошибка действующего Forward Paper.",
  h017Unavailable:"Публичные данные H017 недоступны; никакие нулевые показатели не подразумеваются.",
  label:{
   SOURCE_RECORDS:"Полнота исходного журнала",SOURCE_FRESHNESS:"Свежесть и непрерывность данных",SOURCE_PROVENANCE:"Независимость ценового источника",
   ACCOUNT_RECONCILIATION:"Сверка виртуальных счетов",PREREGISTRATION:"Регистрация гипотезы ДО исхода",
   PROSPECTIVE_SAMPLE:"Достаточность будущих наблюдений",MISSINGNESS:"Пропущенные данные и цензурирование",
   STATISTICAL_DESIGN:"Зависимость наблюдений и статистическая мощность",
   MULTIPLE_TESTING:"Риск ложных открытий при сравнении моделей",
   REPLICATION:"Независимое повторение",EXECUTION_REALITY:"Исполнимость и рыночные расходы",
  },
  reason:{
   NO_PUBLISHED_SOURCE_RUN:"Нет опубликованного исходного эксперимента",
   SOURCE_COUNTS_RECONCILE:"Общее количество записей и последние виртуальные счета согласованы",
   SOURCE_OR_LEDGER_COUNTS_INCONSISTENT:"Количество или значение записей требует расследования",
   MARKET_SOURCE_STALE_OR_FUTURE:"Источник устарел или часы идут впереди текущего времени",
   GAPS_OR_CLOCK_DISAGREEMENT:"Обнаружены пропуски наблюдений либо расхождения часов",
   SOURCE_CURRENT_WITHIN_DISPLAY_TOLERANCE:"Источник поступает в установленное временное окно",
   CANONICAL_FEATURE_MARKS_NOT_INDEPENDENTLY_EXCHANGE_SIGNED:"Данные VETO не подписаны независимо биржей и не подтверждают исполнимую цену",
   VIRTUAL_ACCOUNT_EQUITY_INCONSISTENCY:"Обнаружено несовпадение виртуального баланса и журналов",
   LATEST_120_INTERNAL_ACCOUNT_MATH_ALIGNED:"Внутренняя сверка последних 120 наблюдений пройдена; более ранняя арифметика не проверена полностью",
   NO_PUBLIC_H017_REGISTRATION:"Опубликованного H017 ещё нет",
   IMMUTABLE_H017_PROTOCOL_REGISTERED_BEFORE_RECORDED_FORECASTS:"Параметры H017 зафиксированы в неизменяемом протоколе",
   NO_H017_FORECAST_SEQUENCE:"Будущих прогнозов H017 пока нет",
   DESCRIPTIVE_SAMPLE_FLOOR_MET_NOT_STATISTICAL_POWER:"Достигнут формальный порог описательного анализа, но статистическая мощность не доказана",
   INSUFFICIENT_PROSPECTIVE_SCORE_COUNT_OR_ELAPSED_DAYS:"Требуется как минимум 1000 оценённых прогнозов и 7 дней; даже это не подтверждение преимущества",
   NO_H017_EVIDENCE_TO_ASSESS:"H017 не имеет опубликованных будущих исходов",
   H017_HAS_NO_SCORED_NEW_FORECASTS:"Ни одного оцениваемого прогноза H017 не получено",
   WORKER_MISSED_OUTCOMES_NOT_SCORABLE:"Сервер пропустил исходы; их нельзя оценивать задним числом",
   PROSPECTIVE_GAPS_EXCLUDED_FROM_SCORES:"Обнаруженные пропуски не используются как успешные прогнозы",
   NO_REPORTED_CENSOR_EVENTS:"Пропущенных исходов не зарегистрировано",
   NO_AUTOCORRELATION_AWARE_INFERENCE_OR_POWER_ANALYSIS:"Нет подтверждённого анализа автокорреляции, размера выборки и статистической мощности",
   THREE_ACTIVE_BASELINES_AND_EXPLORATORY_HYPOTHESES_REQUIRE_MULTIPLICITY_CONTROL:"Сравнение множества моделей требует контроля случайных находок",
   NO_EXTERNAL_OUT_OF_TIME_INDEPENDENT_REPLICATION:"Отсутствует независимая проверка на новых данных вне исходного эксперимента",
   VIRTUAL_MARKS_ARE_NOT_VERIFIED_EXECUTABLE_VENUE_BID_ASK_FILLS:"Условные цены виртуальных счетов не являются подтверждёнными биржевыми исполнениями",
  },
 },
 en:{
  back:"VETO RESEARCH MONITOR",eyebrow:"MARGARYAN LABS / REVIEW ENGINE / 021",
  title:"AN APPEALING RESULT",em:"IS NOT A DISCOVERY.",
  description:"An explicit methodological audit of our own research. We examine source consistency, account math, prospectively registered hypotheses, missingness and the risk of false discoveries.",
  caution:"AUTOMATED INTERNAL REVIEW · NOT INDEPENDENT PEER REVIEW",
  unavailable:"No approved public evidence has been published. No demonstration data substituted.",
  error:"Unable to inspect the published evidence. This does not imply a profitable or unprofitable strategy.",
  loading:"Checking operator-published research projections...",retry:"Retry",
  verdict:"INTERNAL REVIEW DECISION",decision:"NO SCIENTIFIC TRADING EDGE VALIDATED",
  noIndependent:"No outside peer reviewers were involved, and source market quotes were not independently attested by an exchange.",
  observed:"Recorded source events",window:"Events in review window",gates:"Methodology gates",h017:"Scored H017 outcomes",
  pass:"Internally consistent",warn:"Limitations",block:"Evidence blocked",waiting:"Not evaluated",
  matrix:"METHODOLOGY PASSPORT",matrixSub:"Every assessment maps to an observable value or explicitly records missing evidence. No fabricated confidence or accuracy score.",
  gateStates:"ELEVEN TESTS: ACTUAL DISPOSITIONS",gateStatesSub:"These bars are counts of audit dispositions, not model performance or forecast reliability.",
  sourceChart:"SOURCE-TO-ACCOUNT COMPLETENESS",sourceChartSub:"Last 120 actually recorded market events: virtual account records per source mark and internal accounting errors.",
  science:"SCIENTIFIC ADMISSION PIPELINE",next:"Next required step",steps:["01 / OBSERVATIONS & ACCOUNTING","02 / PRECOMMITTED PROTOCOL","03 / DEPENDENCE-AWARE STATISTICS","04 / INDEPENDENT REPLICATION"],
  nextDesc:"A credible scientific claim needs externally sourced data, autocorrelation-aware design and sample-power checks, multiple-testing correction and replication on newly held-out data.",
  passport:"EXPORT INTERNAL REVIEW PASSPORT",passportNote:"Contains only already published evidence and methodological dispositions. No external signature or independent endorsement.",
  fresh:"Last refresh",monitor:"Research source monitor",h017link:"H017 preregistered experiment",
  legacy:"FINANCIAL FRONTIER / HISTORICAL STUDIES",
  legacyDesc:"Existing E0–E2 studies have different historical designs; none is promoted to H017 or counted as independent prospective replication.",
  registry:"PUBLISHED STUDY REGISTER",registryMissing:"Historical publication registry unavailable; no fabricated audit outcomes.",registryStats:"Published historical studies",registryNoData:"No actual direct L2 test",registryInconclusive:"Interval includes zero",registryDescriptive:"Nonzero descriptive interval",registryNote:"Even when a descriptive interval excludes zero, post-hoc selection, shared market shocks and repeat comparisons prevent any independent market-law claim.",dataGap:"NO DIRECT SOURCE TEST",ciCross:"INTERVAL CROSSES ZERO",ciNonzero:"NOT INDEPENDENTLY REPLICATED",
  noH017:"H017 is not registered/publishing scored outcomes yet. This does not mean the source Forward Paper is broken.",
  h017Unavailable:"H017 public projection could not be read; no zero scores are assumed.",
  label:{
   SOURCE_RECORDS:"Stored source ledger coverage",SOURCE_FRESHNESS:"Recency and sampling continuity",SOURCE_PROVENANCE:"Independent source provenance",
   ACCOUNT_RECONCILIATION:"Virtual account reconciliations",PREREGISTRATION:"Hypothesis registration before outcomes",
   PROSPECTIVE_SAMPLE:"Prospectively scored sample",MISSINGNESS:"Censoring and missing outcomes",
   STATISTICAL_DESIGN:"Sample dependence and statistical power",
   MULTIPLE_TESTING:"False-discovery risk across candidate rules",
   REPLICATION:"Independent out-of-period replication",EXECUTION_REALITY:"Executable market prices and costs",
  },
  reason:{
   NO_PUBLISHED_SOURCE_RUN:"No operator-published source run",
   SOURCE_COUNTS_RECONCILE:"Total record counts and most recent virtual equity reconcile",
   SOURCE_OR_LEDGER_COUNTS_INCONSISTENT:"Source and/or account records require investigation",
   MARKET_SOURCE_STALE_OR_FUTURE:"The market source is stale or its timestamp is ahead of current time",
   GAPS_OR_CLOCK_DISAGREEMENT:"Sampling gaps or negative source clock offsets observed",
   SOURCE_CURRENT_WITHIN_DISPLAY_TOLERANCE:"Recorded source is within the monitored freshness window",
   CANONICAL_FEATURE_MARKS_NOT_INDEPENDENTLY_EXCHANGE_SIGNED:"Internal VETO source marks are not exchange-signed or validated executable prices",
   VIRTUAL_ACCOUNT_EQUITY_INCONSISTENCY:"Stored portfolio cash and position do not reconcile with recorded equity",
   LATEST_120_INTERNAL_ACCOUNT_MATH_ALIGNED:"Recent 120 account marks reconcile internally; earlier history is not fully re-audited",
   NO_PUBLIC_H017_REGISTRATION:"No operator-published H017 preregistration",
   IMMUTABLE_H017_PROTOCOL_REGISTERED_BEFORE_RECORDED_FORECASTS:"H017's immutably fixed parameters are visible",
   NO_H017_FORECAST_SEQUENCE:"No newly prospective H017 predictions",
   DESCRIPTIVE_SAMPLE_FLOOR_MET_NOT_STATISTICAL_POWER:"Descriptive sample floor met; statistical power has not been proven",
   INSUFFICIENT_PROSPECTIVE_SCORE_COUNT_OR_ELAPSED_DAYS:"Fewer than 1000 outcomes or seven days; even meeting this is not proof of skill",
   NO_H017_EVIDENCE_TO_ASSESS:"No published H017 outcomes to audit",
   H017_HAS_NO_SCORED_NEW_FORECASTS:"No H017 outcomes scored on future events",
   WORKER_MISSED_OUTCOMES_NOT_SCORABLE:"The scientific worker missed prospective events; no retrospective scoring allowed",
   PROSPECTIVE_GAPS_EXCLUDED_FROM_SCORES:"Gapped observations were censored, not replaced with successful returns",
   NO_REPORTED_CENSOR_EVENTS:"No missing outcomes reported",
   NO_AUTOCORRELATION_AWARE_INFERENCE_OR_POWER_ANALYSIS:"No verified autocorrelation-aware test or prospective statistical-power design",
   THREE_ACTIVE_BASELINES_AND_EXPLORATORY_HYPOTHESES_REQUIRE_MULTIPLICITY_CONTROL:"Testing multiple candidates requires multiple-comparisons controls",
   NO_EXTERNAL_OUT_OF_TIME_INDEPENDENT_REPLICATION:"No independent out-of-time external replication",
   VIRTUAL_MARKS_ARE_NOT_VERIFIED_EXECUTABLE_VENUE_BID_ASK_FILLS:"Virtual fills are not independently verified executable exchange prices",
  },
 },
 hy:{
  back:"VETO RESEARCH MONITOR",eyebrow:"MARGARYAN LABS / REVIEW ENGINE / 021",
  title:"ԳԵՂԵՑԻԿ ԱՐԴՅՈՒՆՔԸ",em:"ԴԵՌ ԲԱՑԱՀԱՅՏՈՒՄ ՉԷ։",
  description:"Մեր սեփական գիտական փորձերի մեթոդաբանական ստուգում՝ աղբյուրի ամբողջականություն, վիրտուալ հաշիվներ, բաց թողնված տվյալներ և սխալ եզրակացությունների ռիսկեր։",
  caution:"ՆԵՐՔԻՆ ԱՎՏՈՄԱՏ ՍՏՈՒԳՈՒՄ · ՈՉ ԱՆԿԱԽ ԳԻՏԱԿԱՆ ԳՐԱԽՈՍՈՒԹՅՈՒՆ",
  unavailable:"Հանրային տվյալներ չեն հրապարակվել։ Հորինված տվյալներ չեն ցուցադրվում։",
  error:"Չհաջողվեց ստուգել տվյալները։ Հորինված արդյունքներ չեն ցուցադրվում։",
  loading:"Ստուգում ենք հրապարակված գիտական տվյալները...",retry:"Կրկին",
  verdict:"ՆԵՐՔԻՆ ՍՏՈՒԳՄԱՆ ԵԶՐԱԿԱՑՈՒԹՅՈՒՆ",decision:"ԳԻՏԱԿԱՆ ԱՌԵՎՏՐԱՅԻՆ ԱՌԱՎԵԼՈՒԹՅՈՒՆԸ ՉԻ ՀԱՍՏԱՏՎԵԼ",
  noIndependent:"Անկախ գիտական գրախոսներ չեն մասնակցել։ Տվյալների բորսայական ծագումն անկախ չի հաստատվել։",
  observed:"Աղբյուրի դիտարկումներ",window:"Ստուգված պատուհան",gates:"Մեթոդական ստուգումներ",h017:"H017 ստուգված ելքեր",
  pass:"Ներքին համապատասխանություն",warn:"Սահմանափակում",block:"Ապացույցը բավարար չէ",waiting:"Դեռ չի ստուգվել",
  matrix:"ՄԵԹՈԴԱԿԱՆ ԱՆՁՆԱԳԻՐ",matrixSub:"Յուրաքանչյուր եզրակացություն հիմնվում է առկա տվյալների վրա։ Վստահության հորինված տոկոսներ չկան։",
  gateStates:"11 ՍՏՈՒԳՈՒՄՆԵՐԻ ԿԱՐԳԱՎԻՃԱԿ",gateStatesSub:"Ցուցադրված են ստուգման արդյունքները, ոչ թե մոդելների շահութաբերությունը։",
  sourceChart:"ԱՂԲՅՈՒՐԻ ԵՎ ՀԱՇԻՎՆԵՐԻ ԱՄԲՈՂՋԱԿԱՆՈՒԹՅՈՒՆ",sourceChartSub:"Վերջին 120 դիտարկումների վիրտուալ հաշիվների գրանցումները։",
  science:"ԳԻՏԱԿԱՆ ՍՏՈՒԳՄԱՆ ՓՈՒԼԵՐ",next:"Հաջորդ անհրաժեշտ քայլը",steps:["01 / ՏՎՅԱԼՆԵՐ ԵՎ ՀԱՇՎԱՌՈՒՄ","02 / ՆԱԽԱՊԵՍ ԳՐԱՆՑՎԱԾ ԿԱՆՈՆՆԵՐ","03 / ՎԻՃԱԿԱԳՐԱԿԱՆ ՎԵՐԼՈՒԾՈՒԹՅՈՒՆ","04 / ԱՆԿԱԽ ԿՐԿՆՈՒԹՅՈՒՆ"],
  nextDesc:"Գիտական ապացույցի համար անհրաժեշտ են անկախ տվյալներ, կախվածությունը հաշվի առնող վիճակագրություն, բազմակի թեստերի վերահսկում և նոր ժամանակահատվածներում կրկնություն։",
  passport:"ԱՐՏԱՀԱՆԵԼ ՍՏՈՒԳՄԱՆ ԱՆՁՆԱԳԻՐԸ",passportNote:"Միայն հրապարակված տվյալներ։ Անկախ ստորագրություն կամ գիտական հաստատում չկա։",
  fresh:"Վերջին թարմացումը",monitor:"Հետազոտության մոնիտոր",h017link:"H017 արձանագրություն",
  legacy:"FINANCIAL FRONTIER / ՊԱՏՄԱԿԱՆ ՀԵՏԱԶՈՏՈՒԹՅՈՒՆՆԵՐ",
  legacyDesc:"E0–E2 պատմական փորձերը չեն համարվում H017-ի անկախ կրկնություն։",
  registry:"ՀՐԱՊԱՐԱԿՎԱԾ ՀԵՏԱԶՈՏՈՒԹՅՈՒՆՆԵՐ",registryMissing:"Հետազոտությունների ռեեստրը հասանելի չէ։ Հորինված արդյունքներ չկան։",registryStats:"Պատմական հետազոտություններ",registryNoData:"L2 ուղիղ տվյալ չկա",registryInconclusive:"Միջակայքը ներառում է զրոն",registryDescriptive:"Ոչ զրոյական միջակայք",registryNote:"Ոչ զրոյական միջակայքը դեռ չի ապացուցում շուկայի նոր օրենք։ Պահանջվում է անկախ վերարտադրություն։",dataGap:"ՈՒՂՂԱԿԻ ՏՎՅԱԼ ՉԿԱ",ciCross:"ՄԻՋԱԿԱՅՔԸ ՆԵՐԱՌՈՒՄ Է ԶՐՈՆ",ciNonzero:"ԱՆԿԱԽ ՎԵՐԱՐՏԱԴՐՈՒԹՅՈՒՆ ՉԿԱ",
  noH017:"H017 դեռ հրապարակված չէ։ Սա չի նշանակում, որ Forward Paper-ը չի աշխատում։",
  h017Unavailable:"H017 հրապարակված տվյալները հասանելի չեն։ Սխալ զրո արդյունք չի ցուցադրվում։",
  label:{
   SOURCE_RECORDS:"Դիտարկումների ամբողջականություն",SOURCE_FRESHNESS:"Տվյալների թարմություն",SOURCE_PROVENANCE:"Աղբյուրի անկախ ծագում",
   ACCOUNT_RECONCILIATION:"Վիրտուալ հաշիվների ստուգում",PREREGISTRATION:"Նախնական գրանցում",
   PROSPECTIVE_SAMPLE:"Ապագա դիտարկումների քանակ",MISSINGNESS:"Բացթողումներ և բացառումներ",
   STATISTICAL_DESIGN:"Կախվածության և հզորության վերլուծություն",
   MULTIPLE_TESTING:"Բազմակի փորձերի սխալի ռիսկ",REPLICATION:"Անկախ կրկնություն",EXECUTION_REALITY:"Իրական կատարման պայմաններ",
  },
  reason:{
   NO_PUBLISHED_SOURCE_RUN:"Հանրային աղբյուր չկա",SOURCE_COUNTS_RECONCILE:"Գրանցումները համապատասխանում են",
   SOURCE_OR_LEDGER_COUNTS_INCONSISTENT:"Գրանցումները չեն համապատասխանում",
   MARKET_SOURCE_STALE_OR_FUTURE:"Տվյալները հնացել են",GAPS_OR_CLOCK_DISAGREEMENT:"Ժամերի շեղում կամ բացթողումներ",
   SOURCE_CURRENT_WITHIN_DISPLAY_TOLERANCE:"Տվյալները թարմ են",
   CANONICAL_FEATURE_MARKS_NOT_INDEPENDENTLY_EXCHANGE_SIGNED:"Բորսայական ծագումը անկախ չի հաստատվել",
   VIRTUAL_ACCOUNT_EQUITY_INCONSISTENCY:"Հաշիվների արժեքները չեն համապատասխանում",
   LATEST_120_INTERNAL_ACCOUNT_MATH_ALIGNED:"Վերջին 120 հաշիվները ներքին ստուգմամբ համապատասխան են",
   NO_PUBLIC_H017_REGISTRATION:"H017 գրանցված չէ",
   IMMUTABLE_H017_PROTOCOL_REGISTERED_BEFORE_RECORDED_FORECASTS:"H017-ի կանոնները նախապես ամրագրված են",
   NO_H017_FORECAST_SEQUENCE:"H017-ի նոր կանխատեսումներ չկան",
   DESCRIPTIVE_SAMPLE_FLOOR_MET_NOT_STATISTICAL_POWER:"Նկարագրական նվազագույն քանակը լրացել է, բայց հզորությունը հաստատված չէ",
   INSUFFICIENT_PROSPECTIVE_SCORE_COUNT_OR_ELAPSED_DAYS:"Անհրաժեշտ է ≥1000 ելք և ≥7 օր",
   NO_H017_EVIDENCE_TO_ASSESS:"H017 ելքեր չկան",H017_HAS_NO_SCORED_NEW_FORECASTS:"Գնահատված ելքեր չկան",
   WORKER_MISSED_OUTCOMES_NOT_SCORABLE:"Բաց թողնված ելքերը չեն գնահատվում",
   PROSPECTIVE_GAPS_EXCLUDED_FROM_SCORES:"Բացթողումները բացառված են",
   NO_REPORTED_CENSOR_EVENTS:"Բաց թողնված ելքեր չկան",
   NO_AUTOCORRELATION_AWARE_INFERENCE_OR_POWER_ANALYSIS:"Ինքնակոռելյացիոն և վիճակագրական հզորության ստուգում չկա",
   THREE_ACTIVE_BASELINES_AND_EXPLORATORY_HYPOTHESES_REQUIRE_MULTIPLICITY_CONTROL:"Բազմակի մոդելների ստուգումը պահանջում է սխալի վերահսկում",
   NO_EXTERNAL_OUT_OF_TIME_INDEPENDENT_REPLICATION:"Անկախ նոր փորձ չի կատարվել",
   VIRTUAL_MARKS_ARE_NOT_VERIFIED_EXECUTABLE_VENUE_BID_ASK_FILLS:"Վիրտուալ գները իրական գործարքներ չեն",
  },
 },
} as const;

const tags:Record<ReviewDisposition,"pass"|"warn"|"block"|"waiting">={
  PASS_INTERNAL:"pass",WARNING:"warn",BLOCKED:"block",NOT_RUN:"waiting",
};
const chartTip={contentStyle:{background:"#0c1119",border:"1px solid rgba(255,255,255,.18)",borderRadius:12,color:"#fff",fontSize:11}};
function GateCard({g,t}:{g:ResearchReviewGate;t:{label:Record<ResearchGateId,string>;reason:Record<string,string>;pass:string;warn:string;block:string;waiting:string}}){
 return <article className="flex min-w-0 gap-4 rounded-2xl border border-white/[.09] bg-[#11151c] px-5 py-5">
  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/[.07] bg-white/[.025]">
   {g.disposition==="PASS_INTERNAL"?<CheckCircle2 className="size-5 text-[#a7d6b7]"/>:
    g.disposition==="BLOCKED"?<ShieldAlert className="size-5 text-[#ff8b77]"/>:
    g.disposition==="WARNING"?<TriangleAlert className="size-5 text-[#f1bd83]"/>:<Clock3 className="size-5 text-white/40"/>}
  </div>
  <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2">
   <p className="text-xs font-black tracking-[-.01em] text-white">{t.label[g.id]}</p>
   <span className="rounded-full border px-2.5 py-1 font-mono text-[9px] font-bold" style={{color:color[g.disposition],borderColor:color[g.disposition]+"45",background:color[g.disposition]+"10"}}>{t[tags[g.disposition]]}</span></div>
   <p className="mt-3 text-[11px] leading-6 text-white/50">{t.reason[g.evidence]??g.evidence}</p>
   <p className="mt-3 font-mono text-[9px] tracking-[.07em] text-white/30">{g.source}</p>
  </div>
 </article>;
}
function ResearchReviewPage(){
 const {language,changeLanguage}=useAcademyLanguage(),t=locale[language];
 const [monitor,setMonitor]=useState<ResearchHealthReport|null>(null);
 const [h017,setH017]=useState<H017Report|null>(null);
 const [phase,setPhase]=useState<"LOADING"|"READY"|"EMPTY"|"ERROR">("LOADING");
 const [h017State,setH017State]=useState<"AWAITING"|"READY"|"UNKNOWN">("AWAITING");
 const [ledger,setLedger]=useState<FrontierEditorialReview|null>(null);
 const [ledgerFailed,setLedgerFailed]=useState(false);
 const [clock,setClock]=useState(Date.now()),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true;
  const load=async()=>{
   if(!supabase){if(active){setMonitor(null);setPhase("ERROR");setH017State("UNKNOWN");}return;}
   try{
    const {data,error}=await supabase.rpc("veto_research_monitor_public_snapshot");
    if(error)throw error;
    const parsed=data==null?null:parseResearchMonitor(data);
    if(active){setMonitor(parsed);setClock(Date.now());setPhase(parsed?"READY":"EMPTY");}
    if(!parsed){if(active){setH017(null);setH017State("AWAITING");}return;}
    try{
     const x=await supabase.rpc("veto_research_h017_public_snapshot");
     if(x.error)throw x.error;
     const study=x.data==null?null:parseH017Report(x.data);
     if(study&&study.sourceRunKey!==parsed.runKey)throw new Error("H017_SOURCE_MISMATCH");
     if(active){setH017(study);setH017State(study?"READY":"AWAITING");}
    }catch{if(active){setH017(null);setH017State("UNKNOWN");}}
   }catch{if(active){setMonitor(null);setH017(null);setPhase("ERROR");setH017State("UNKNOWN");}}
  };
  void load();const timer=window.setInterval(()=>void load(),60_000);
  return ()=>{active=false;window.clearInterval(timer);};
 },[retry]);
 useEffect(()=>{
  const controller=new AbortController();
  const load=async()=>{
   try{
    const r=await fetch("/research/frontier-ledger.json",{cache:"no-store",signal:controller.signal});
    if(!r.ok)throw new Error("EDITORIAL_LEDGER_NOT_PUBLISHED");
    const report=reviewPublishedFrontierLedger(await r.json());
    if(!controller.signal.aborted){setLedger(report);setLedgerFailed(false);}
   }catch{
    if(!controller.signal.aborted){setLedger(null);setLedgerFailed(true);}
   }
  };void load();return()=>controller.abort();
 },[retry]);
 useEffect(()=>{const timer=window.setInterval(()=>setClock(Date.now()),10_000);return()=>window.clearInterval(timer);},[]);
 const review=useMemo(()=>phase==="READY"?reviewScientificEvidence(monitor,h017,clock):null,[monitor,h017,clock,phase]);
 const counts=review?[
  {name:t.pass,value:review.statusCounts.PASS_INTERNAL,fill:color.PASS_INTERNAL},
  {name:t.warn,value:review.statusCounts.WARNING,fill:color.WARNING},
  {name:t.block,value:review.statusCounts.BLOCKED,fill:color.BLOCKED},
  {name:t.waiting,value:review.statusCounts.NOT_RUN,fill:color.NOT_RUN},
 ]:[];
 const exportReport=()=>{
  if(!review)return;
  const packet={
   schemaVersion:1,createdAt:new Date().toISOString(),
   report:review,sourceProjection:monitor,prospectivePublicProjection:h017,
   historicalEditorialReview:ledger,
   h017ProjectionStatus:h017State,
   disclaimer:"INTERNAL automated methodological review only. Not independent peer review, source attestation, trading endorsement or scientifically validated alpha.",
  };
  const url=URL.createObjectURL(new Blob([JSON.stringify(packet,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;
  a.download="veto-research-methodology-021.json";a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),5000);
 };
 return <main className="veto-research-detail min-h-screen min-w-0 overflow-x-clip bg-[#080a0e] text-white"><PublicNav/>
    <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
  <div className="mx-auto max-w-[1550px] px-4 pb-28 pt-6 sm:px-8 lg:px-12">
   <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.1] pb-5">
    <Link to="/research-health" className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-white/55 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
    <div className="flex rounded-xl border border-white/10 p-1">{ACADEMY_LANGUAGES.map(l=><button key={l.code} type="button" onClick={()=>changeLanguage(l.code)} className={`min-h-9 rounded-lg px-3 font-mono text-[10px] font-black ${language===l.code?"bg-[#ff7863] text-black":"text-white/45"}`}>{l.code.toUpperCase()}</button>)}</div>
   </div>
   <header className="relative overflow-hidden border-b border-white/[.09] pb-12 pt-14 sm:pt-20">
    <div className="pointer-events-none absolute -right-5 top-0 select-none font-mono text-[clamp(8rem,18vw,19rem)] font-black leading-none tracking-[-.15em] text-white/[.026]">021</div>
    <div className="relative flex items-center gap-2 font-mono text-[10px] font-black tracking-[.15em] text-[#ff8f7b]"><FlaskConical className="size-4"/>{t.eyebrow}</div>
    <h1 className="relative mt-7 text-[clamp(2.3rem,6.6vw,6.5rem)] font-black leading-[.96] tracking-[-.07em]">{t.title}<br/><span className="text-[#ff735f]">{t.em}</span></h1>
    <p className="relative mt-6 max-w-4xl text-sm leading-8 text-white/50">{t.description}</p>
    <div className="relative mt-7 flex flex-wrap gap-3">
     <span className="rounded-full border border-[#ff735f]/30 bg-[#ff735f]/[.06] px-3 py-2 font-mono text-[10px] font-black text-[#ff9c89]">{t.caution}</span>
     <span className="rounded-full border border-white/10 px-3 py-2 font-mono text-[10px] text-white/40">RESEARCH AUTHORITY · NOT VALIDATED</span>
    </div>
   </header>
   {phase!=="READY"||!review?
    <section role="status" className="mt-6 flex min-h-[250px] flex-col items-center justify-center gap-5 rounded-2xl border border-white/10 bg-[#0f131a] p-8 text-center text-sm leading-7 text-white/50"><Database className="size-8 text-white/30"/>{phase==="LOADING"?t.loading:phase==="EMPTY"?t.unavailable:t.error}{phase==="ERROR"&&<button type="button" onClick={()=>setRetry(x=>x+1)} className="min-h-11 rounded-xl border border-white/20 px-4 text-xs font-bold text-white">{t.retry}</button>}</section>:
    <>
     <section className="mt-5 grid min-w-0 gap-5 rounded-2xl border border-[#ff7660]/30 bg-[radial-gradient(ellipse_at_78%_12%,rgba(255,95,76,.085),transparent_65%),linear-gradient(124deg,#17171e,#0b0f15)] p-5 sm:p-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,.75fr)]">
      <div className="min-w-0"><p className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[.15em] text-[#ff8f7a]"><ShieldAlert className="size-4"/>{t.verdict}</p>
      <h2 className="mt-5 max-w-3xl text-2xl font-black leading-[1.04] tracking-[-.055em] text-white sm:text-4xl">{t.decision}</h2>
      <p className="mt-5 max-w-3xl text-xs leading-7 text-white/50">{t.noIndependent}</p>
      <p className="mt-5 font-mono text-[10px] text-white/35">{t.fresh}: {new Date(review.asOf).toISOString().replace("T"," ").slice(0,19)} UTC · {review.sourceRunKey}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
       {[
        {title:t.observed,value:review.observedSourceEvents?.toLocaleString("en-US")??"—"},
        {title:t.window,value:review.examinedSourceEvents?.toLocaleString("en-US")??"—"},
        {title:t.gates,value:String(review.gates.length)},
        {title:t.h017,value:h017State==="UNKNOWN"?"—":review.scoredH017?.toLocaleString("en-US")??"—"},
       ].map(x=><div key={x.title} className="min-w-0 rounded-xl border border-white/10 bg-white/[.025] p-4"><p className="text-[10px] leading-5 text-white/40">{x.title}</p><p className="mt-3 font-mono text-2xl font-black">{x.value}</p></div>)}
      </div>
     </section>
     {h017State==="UNKNOWN"&&<div role="alert" className="mt-4 rounded-xl border border-[#f2bc82]/30 bg-[#f2bc82]/[.055] px-5 py-4 text-xs leading-6 text-[#efcaa3]">{t.h017Unavailable}</div>}
     {h017State==="AWAITING"&&<div className="mt-4 rounded-xl border border-white/10 bg-white/[.02] px-5 py-4 text-xs leading-6 text-white/45">{t.noH017}</div>}
     <div className="mt-5 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.14fr)_minmax(0,.86fr)]">
      <article className="min-w-0 rounded-2xl border border-white/10 bg-[#0e1219] p-5 sm:p-7">
       <p className="text-[10px] font-black tracking-[.13em] text-[#ff957f]">{t.gateStates}</p>
       <p className="mt-3 text-xs leading-6 text-white/45">{t.gateStatesSub}</p>
       <div className="mt-5 h-[250px] w-full sm:h-[290px]"><ResponsiveContainer width="100%" height="100%">
        <BarChart data={counts} layout="vertical" margin={{top:4,right:18,bottom:4,left:4}}>
         <CartesianGrid horizontal={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="4 7"/>
         <YAxis type="category" dataKey="name" width={128} tick={{fontSize:10,fill:"#aab3bd"}} axisLine={false} tickLine={false}/>
         <XAxis type="number" domain={[0,11]} allowDecimals={false} tick={{fontSize:10,fill:"#909ca9"}} axisLine={false} tickLine={false}/>
         <Tooltip {...chartTip} formatter={v=>[Number(v),"checks"]}/>
         <Bar dataKey="value" barSize={21} radius={[0,4,4,0]} isAnimationActive={false}>
          {counts.map((x,i)=><Cell key={i} fill={x.fill}/>)}
         </Bar>
        </BarChart>
       </ResponsiveContainer></div>
      </article>
      <article className="min-w-0 rounded-2xl border border-white/10 bg-[#0e1219] p-5 sm:p-7">
       <p className="text-[10px] font-black tracking-[.13em] text-[#ff957f]">{t.sourceChart}</p>
       <p className="mt-3 text-xs leading-6 text-white/45">{t.sourceChartSub}</p>
       <div className="mt-5 h-[250px] w-full sm:h-[290px]"><ResponsiveContainer width="100%" height="100%">
        <LineChart data={review.timeline} margin={{top:10,right:12,bottom:2,left:3}}>
         <CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="4 7"/>
         <XAxis dataKey="sample" tick={{fill:"#8994a0",fontSize:10}} axisLine={false} tickLine={false}/>
         <YAxis domain={[0,Math.max(5,...review.timeline.map(x=>x.modelRows))]} width={30} allowDecimals={false} tick={{fill:"#8994a0",fontSize:10}} axisLine={false} tickLine={false}/>
         <Tooltip {...chartTip} formatter={(v,name)=>[Number(v),String(name)]}/>
         <ReferenceLine y={5} stroke="#fff" strokeOpacity={.24} strokeDasharray="4 6"/>
         <Line name="Virtual accounts" dataKey="modelRows" type="stepAfter" stroke="#ff856e" strokeWidth={2.5} dot={false} isAnimationActive={false}/>
         <Line name="Accounting errors" dataKey="accountErrors" type="stepAfter" stroke="#f2c28e" strokeWidth={1.9} dot={false} isAnimationActive={false}/>
        </LineChart>
       </ResponsiveContainer></div>
      </article>
     </div>
     <section className="mt-5 rounded-2xl border border-white/10 bg-[#0b0e14] p-5 sm:p-8">
      <p className="font-mono text-[10px] font-black tracking-[.13em] text-[#ff967e]">{t.matrix}</p>
      <p className="mt-3 max-w-4xl text-xs leading-7 text-white/45">{t.matrixSub}</p>
      <div className="mt-7 grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">{keys.map(key=>{
       const g=review.gates.find(x=>x.id===key)!;return <GateCard key={key} g={g} t={t}/>;
      })}</div>
     </section>
     <section className="mt-5 rounded-2xl border border-white/10 bg-[#10141b] p-5 sm:p-8">
      <p className="font-mono text-[10px] font-black tracking-[.13em] text-[#ff967e]">{t.science}</p>
      <div className="mt-6 grid gap-3 md:grid-cols-4">{t.steps.map((x,i)=><div key={x} className="relative min-w-0 rounded-xl border border-white/10 bg-white/[.025] p-5">
        <div className="mb-4 flex size-9 items-center justify-center rounded-lg bg-[#ff806b]/[.085] font-mono text-sm font-black text-[#ff9f8a]">{i+1}</div>
        <p className="text-[11px] font-black leading-6 tracking-[.04em] text-white/80">{x}</p>
        <span className="mt-3 inline-flex rounded-full border border-white/10 px-2 py-1 font-mono text-[9px] text-white/45">{i===0?
         (review.gates.find(g=>g.id==="SOURCE_RECORDS")?.disposition==="PASS_INTERNAL"&&
          review.gates.find(g=>g.id==="ACCOUNT_RECONCILIATION")?.disposition==="PASS_INTERNAL"?t.pass:t.block)
         :i===1?(review.gates.find(g=>g.id==="PREREGISTRATION")?.disposition==="PASS_INTERNAL"?t.pass:t.waiting)
         :t.block}</span>
      </div>)}</div>
      <p className="mt-6 max-w-5xl text-xs leading-7 text-white/45">{t.nextDesc}</p>
      <p className="mt-5 rounded-xl border border-[#ff806b]/25 bg-[#ff806b]/[.04] px-4 py-3 text-[11px] leading-6 text-[#ffc0ae]">{t.legacyDesc}</p>
     </section>
     <section className="mt-5 rounded-2xl border border-white/10 bg-[#0e1219] p-5 sm:p-8">
       <p className="font-mono text-[10px] font-black tracking-[.13em] text-[#ff967e]">{t.registry}</p>
       <p className="mt-3 max-w-5xl text-xs leading-7 text-white/45">{t.legacyDesc}</p>
       {!ledger?<div role="status" className="mt-5 rounded-xl border border-white/10 bg-white/[.02] p-6 text-xs text-white/50">{ledgerFailed?t.registryMissing:t.loading}</div>:<>
         <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
           {[
             {k:t.registryStats,v:ledger.totalStudies},
             {k:t.registryNoData,v:ledger.awaitingDirectData},
             {k:t.registryInconclusive,v:ledger.intervalsIncludingZero},
             {k:t.registryDescriptive,v:ledger.descriptiveIntervalsExcludingZero},
           ].map(x=><div key={x.k} className="rounded-xl border border-white/10 bg-white/[.02] p-4"><p className="text-[10px] leading-5 text-white/45">{x.k}</p><p className="mt-3 font-mono text-3xl font-black">{x.v}</p></div>)}
         </div>
         <div className="mt-5 grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
           {ledger.studies.map(study=><article key={study.id} className="flex min-w-0 flex-col rounded-xl border border-white/10 bg-[#12161d] p-5">
             <div className="flex flex-wrap items-center justify-between gap-3">
               <span className="font-mono text-xs font-black text-[#ff9b83]">{study.id}</span>
               <span className="rounded-lg border border-white/10 px-2 py-1 font-mono text-[9px] text-white/50">{study.status}</span>
             </div>
             <h3 className="mt-4 text-sm font-black leading-6 tracking-[-.01em]">{language==="ru"?study.titleRu:study.titleEn}</h3>
             <p className="mt-3 font-mono text-[10px] font-extrabold leading-5 text-[#ffb29d]">{study.review==="MISSING_DIRECT_DATA"?t.dataGap:study.review==="DESCRIPTIVE_INTERVAL_INCLUDES_ZERO"?t.ciCross:t.ciNonzero}</p>
             <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 font-mono text-[10px] text-white/50">
              <span>OBS {study.observationCount?.toLocaleString("en-US")??"—"}</span>
              <span>Brier Δ {study.brierDelta===null?"—":study.brierDelta.toFixed(6)}</span>
              <span className="col-span-2">95% CI {study.ci95?"["+study.ci95.map(v=>v.toFixed(6)).join(", ")+"]":"—"}</span>
             </div>
             <a href={study.provenance} target="_blank" rel="noopener noreferrer" className="mt-auto inline-flex min-h-11 items-center gap-2 pt-5 text-[11px] font-bold text-[#d6a9a0] hover:text-white">GITHUB EVIDENCE <ArrowRight className="size-3.5"/></a>
           </article>)}
         </div>
         <p className="mt-5 rounded-xl border border-[#ff7966]/25 bg-[#ff7966]/[.04] px-4 py-3 text-xs leading-7 text-white/55">{t.registryNote}</p>
       </>}
     </section>
     <section className="mt-5 flex flex-wrap items-start justify-between gap-5 rounded-2xl border border-[#ff806b]/25 bg-[#ff806b]/[.035] p-5 sm:p-8">
      <div className="max-w-3xl"><p className="font-mono text-[10px] font-black tracking-[.12em] text-[#ff987f]">{t.passport}</p>
       <p className="mt-3 text-xs leading-7 text-white/55">{t.passportNote}</p>
       <div className="mt-5 flex flex-wrap gap-3">
        <Link to="/research-health" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-bold text-white/70">{t.monitor}<ArrowRight className="size-4"/></Link>
        <Link to="/research-replication" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#ff846e]/30 bg-[#ff846e]/[.04] px-4 text-xs font-bold text-[#ffbaa9]">Independent Replication Lab 022<ArrowRight className="size-4"/></Link>
        <Link to="/frontier/h017" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-bold text-white/70">{t.h017link}<ArrowRight className="size-4"/></Link>
       </div>
      </div>
      <button type="button" onClick={exportReport} className="inline-flex min-h-12 items-center gap-3 rounded-xl bg-[#ff806b] px-5 text-xs font-black text-[#0d0d12] transition hover:bg-[#ffa08d]"><Download className="size-4"/>{t.passport}</button>
     </section>
    </>
   }
  </div>
 </main>;
}
