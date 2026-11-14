import { useMemo, useState, useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity, ArrowLeft, ArrowRight, ArrowUpRight, Bell, BookOpen, Bookmark, Copy,
  ChartCandlestick, Check, ChevronDown, CircleHelp, Compass, ExternalLink,
  Eye, Filter, Globe2, Heart, Image as ImageIcon, Layers3, LockKeyhole, Menu, MessageCircle,
  MoreHorizontal, Network, Plus, Search, Send, ShieldCheck, ShieldAlert,
  Sparkles, Swords, Tag, Flame, TrendingDown, TrendingUp, UserRound, Users, X,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useChartsCommunity } from "./use-veto-charts-community";
import { reportCommunityComment } from "@/lib/veto-charts-community-moderation";
import { createCommunityIdea,createCommunityComment,ensureChartsCommunityProfile,reportCommunityIdea,toggleCommunityRelation,readCommunityProfile,updateCommunityProfile,readCommunityIdea,uploadCommunityChartSnapshot,type CommunityTimeframe } from "@/lib/veto-charts-community-data";
import {captureUploadedImage,clearChartDraft,readChartDraft,rememberChartDraft,type CommunityChartDraft} from "@/lib/veto-community-chart-snapshot";
import {COMMUNITY_RESEARCH_TAGS,MAX_COMMUNITY_TAGS,normalizeCommunityTags,researchTagName,type CommunityResearchTag} from "@/lib/veto-community-research-tags";
import "./veto-charts-community.css";
import "./veto-community-obsidian.css";
import "./veto-community-resonance.css";
import "./veto-community-mobile-polish.css";
import "./veto-community-neutral-v158.css";
import "./veto-charts-v171-rooms.css";

type Tab = "ideas" | "discussions" | "arena" | "rooms";
type Direction = "long" | "short" | "neutral";
type Topic = "all" | "BTC" | "ETH" | "SOL" | "MACRO";
type MarketRoom = Exclude<Topic,"all">;
type DisplayedComment = {id:string|null;parentId:string|null;createdAt:string|null;name:string;body:string};
type Idea = {
  id: string;
  author: string;
  initials: string;
  symbol: string;
  timeframe: string;
  direction: Direction;
  title: { ru: string; en: string };
  thesis: { ru: string; en: string };
  invalidation: { ru: string; en: string };
  published: string;
  sample: boolean;
  mine?: boolean;
  authorId?: string;
  researchTags:CommunityResearchTag[];
};

const sampleIdeas: Idea[] = [
  {
    id: "example-btc", author: "VETO Research", initials: "V", symbol: "BTC", timeframe: "4H",
    direction: "long",
    title: { ru: "BTC: сценарий пробоя после сжатия диапазона", en: "BTC: breakout scenario after range compression" },
    thesis: { ru: "Наблюдаемая структура допускает продолжение движения при подтверждении пробоя закрытой свечой. Это гипотеза, не торговый сигнал.", en: "The observed structure allows for a continuation scenario if a closed candle confirms the breakout. A hypothesis, not a trading signal." },
    invalidation: { ru: "Закрытие ниже границы диапазона и отсутствие последующего подтверждения.", en: "A close back below the range and no subsequent confirmation." },
    published: "01", sample: true, researchTags:["structure","breakout"],
  },
  {
    id: "example-eth", author: "Example Analyst", initials: "E", symbol: "ETH", timeframe: "1D",
    direction: "neutral",
    title: { ru: "ETH: стоит ли ждать подтверждения тренда?", en: "ETH: should we wait for trend confirmation?" },
    thesis: { ru: "Рассматриваем два условных сценария: удержание поддержки и возврат к медиане. Данных недостаточно для уверенного направления.", en: "Two conditional paths: a support hold or a return to the mean. Evidence is insufficient to prefer a direction." },
    invalidation: { ru: "Устойчивое движение вне наблюдаемого диапазона.", en: "Sustained movement outside the observed range." },
    published: "02", sample: true, researchTags:["liquidity","validation"],
  },
  {
    id: "example-sol", author: "VETO Research", initials: "V", symbol: "SOL", timeframe: "1H",
    direction: "short",
    title: { ru: "SOL: проверка риска ложного пробоя", en: "SOL: testing a possible failed breakout" },
    thesis: { ru: "Пример исследования альтернативного сценария: преждевременный вход может ухудшить отношение риска к потенциальному результату.", en: "An example of an alternative scenario: early entry may weaken the risk-to-potential-outcome ratio." },
    invalidation: { ru: "Повторное закрепление над уровнем с подтверждением.", en: "A confirmed reclaim above the watched level." },
    published: "03", sample: true, researchTags:["risk","breakout"],
  },
];

const copy = {
  ru: {
    community:"Сообщество", charts:"Графики", academy:"Академия", login:"Войти",
    kicker:"VETO / SOCIAL INTELLIGENCE", heroTop:"ЗДЕСЬ ИДЕИ ВСТРЕЧАЮТСЯ С АРГУМЕНТАМИ",
    headline:"Думай глубже.\nОбсуждай открыто.",
    intro:"Пространство торговых гипотез, аргументов и исследований. Здесь важнее объяснить своё решение, чем угадать следующую свечу.",
    preview:"ИНТЕРАКТИВНОЕ ПРЕВЬЮ",previewCompact:"Демо-публикации и схемы — не реальные рыночные данные", previewText:"Иллюстративные примеры помечены отдельно. Публикации и комментарии участников хранятся в Charts. Схематичные графики не показывают реальные цены.",
    firstNav:"Обзор", tabs:{ideas:"Идеи",discussions:"Обсуждения",arena:"Арена",rooms:"Комнаты"},
    tagAll:"Все темы",tagFilter:"Фильтр по тегам исследований",tagMore:"Показать следующие теги",tagBack:"Предыдущие теги",tagTitle:"Теги исследований",tagHint:"Выберите до трёх тем. Они сохранятся вместе с исходной идеей.",
    practiceEyebrow:"VETO / RESEARCH DRILLS",practiceTitle:"Тренировка мышления",practiceSubtitle:"Мини-задания для осознанного анализа. Без баллов и выдуманных достижений.",practiceAction:"Начать",
    practiceRisk:"Найди условие отмены",practiceRiskInfo:"Что опровергнет сценарий?",practiceBreakout:"Проверь пробой",practiceBreakoutInfo:"Какая закрытая свеча подтвердит идею?",practiceChallenge:"Предложи контрсценарий",practiceChallengeInfo:"Какой аргумент окажется сильнее?",
    rhythm1:"НАБЛЮДАЙ",rhythm2:"ОСПАРИВАЙ",rhythm3:"ПРОВЕРЯЙ",rhythmNote:"Практика исследования, не торговые сигналы.",
    newIdea:"Создать идею", explore:"Исследовать идеи",
    search:"Поиск по идеям или тикерам...", filter:"Рынки", all:"Все рынки", following:"Подписки",
    discover:"Исследовать", curated:"Исследовательская лента", curatedSub:"Структурированные гипотезы, а не сигналы",
    sidebarTop:"РАЗДЕЛЫ", yourSpace:"ВАШЕ ПРОСТРАНСТВО", saved:"Сохранённые", profile:"Мой профиль",
    sessionOnly:"Демо-примеры — только превью. Arena и комнаты показывают реальные публикации, когда они появляются.",
    feedTitle:"Идеи сообщества", feedSub:"Идеи участников с исходной временной меткой. Если публикаций пока нет — показаны демонстрационные примеры.",
    ideasCount:"Примеры", idea:"ИДЕЯ", draft:"МОЯ ИДЕЯ", timeframe:"ТАЙМФРЕЙМ",
    bullish:"РОСТ", bearish:"ПАДЕНИЕ", neutral:"НЕЙТРАЛЬНО", unverified:"НЕ ПОДТВЕРЖДЕНО",
    example:"ДЕМО-ПРИМЕР", chartNote:"СХЕМАТИЧНЫЙ ГРАФИК / НЕ РЕАЛЬНЫЕ КОТИРОВКИ",
    discuss:"Обсудить", challenge:"Оспорить", save:"Сохранить", removeSave:"Убрать из сохранённых",
    like:"Нравится", close:"Закрыть", share:"Поделиться", details:"Разбор гипотезы",
    premise:"Основной сценарий", invalidation:"Что отменяет идею", proof:"Проверка результата",
    noProof:"Результат пока не подтверждён. В демонстрации не используются выдуманные сделки или доходность.",
    response:"Ваш комментарий", responsePlaceholder:"Добавьте аргумент или вопрос...", send:"Опубликовать комментарий",sendPreview:"Добавить в превью",
    commentsEmpty:"Комментариев ещё нет. Добавьте первый аргумент.",reply:"Ответить",replyTo:"Ответ для",cancelReply:"Отменить ответ",discussionThread:"Ветка обсуждения",
    challengePrompt:"Для оспаривания опишите альтернативный сценарий и условия, при которых он будет верным.",
    studio:"IDEA STUDIO", studioTitle:"Оформить свою гипотезу",
    studioStepMarket:"Сценарий",studioStepEvidence:"Аргументы",studioStepReview:"Предпросмотр",
    studioNext:"Продолжить",studioBack:"Назад",studioDraft:"Черновик хранится только во вкладке браузера. Он не опубликован.",
    studioPreviewLabel:"Проверьте идею перед публикацией",studioNotFilled:"Не указано",
    studioReviewWarning:"Проверка заполнения, а не оценка качества прогноза.",chartAttach:"Снимок графика",chartAttachHelp:"Приложите PNG, JPG или WebP — до 8 МБ.",chartPrivate:"До публикации изображение остаётся только в текущей вкладке.",chartSourceCapture:"Захвачено из VETO Charts",chartSourceLocal:"Изображение участника",chartNoProof:"Изображение предоставлено пользователем. Цены и результаты независимо не проверены.",chartChoose:"Выбрать изображение",chartRemove:"Убрать снимок",chartMismatch:"Снимок относится к другому рынку или интервалу.",chartUploadFailed:"Идея опубликована, но снимок не прикрепился. Попробуйте ещё раз в своей идее.",chartRetry:"Повторить прикрепление",chartCaptured:"Снимок прикреплён",chartCapturedAt:"Получено",chartNoCapture:"Снимок пока не добавлен",
    studioReadiness:"Готовность к публикации",studioTitleCheck:"Название — минимум 6 символов",studioReasonCheck:"Аргументы — минимум 20 символов",studioRiskCheck:"Условия отмены — минимум 10 символов",
    studioText:"После входа в Charts ваша идея будет сохранена с серверной временной меткой и неизменяемой исходной версией. Это не торговый сигнал.",
    title:"Название", titlePlaceholder:"Например: BTC — условный сценарий роста",
    symbol:"Инструмент", horizon:"Интервал", thesis:"Ваши аргументы",
    thesisPlaceholder:"Опишите наблюдения, условия подтверждения и допущения (не менее 20 символов)...",
    risk:"Условия отмены", riskPlaceholder:"Что покажет, что ваша гипотеза неверна?",
    direction:"Сценарий", publishPreview:"Опубликовать идею", error:"Укажите название от 6 символов, аргументы от 20 символов и условия отмены от 10 символов.",
    created:"Идея опубликована в Community. Её исходная версия сохранена.",
    detailNote:"Информация предназначена для исследования, а не для инвестиционной рекомендации.",
    rightEyebrow:"ИССЛЕДОВАТЕЛЬСКИЙ ЦЕНТР", rightTitle:"Доказательства важнее шума",
    rightInfo:"Опубликованные идеи уже получают серверную временную метку и исходную запись. Проверенные результаты появятся отдельно после интеграции Evidence.",
    future:"ПЛАНИРУЕТСЯ", rightFeature1:"История версий",rightFeature2:"Paper Proof",rightFeature3:"Аргументированный Challenge",
    noItems:"По вашему запросу ничего не найдено.", clearFilter:"Сбросить фильтры",
    discussionsKicker:"РЫНОЧНЫЕ ДИСКУССИИ",arenaKicker:"РАЗБОР АРГУМЕНТОВ",roomsKicker:"ИССЛЕДОВАТЕЛЬСКИЕ ГРУППЫ",visualExample:"ПРИМЕР",visualNote:"СХЕМА / НЕ РЕАЛЬНЫЕ КОТИРОВКИ",profileKicker:"ПРОФИЛЬ",discussionsTitle:"Обсуждения рынков", discussionsSub:"Обсуждайте опубликованные гипотезы с аргументами и условиями проверки.",liveDiscussions:"ОБСУЖДЕНИЯ УЧАСТНИКОВ",discussionExamples:"ПРИМЕРЫ ТЕМ / ПУБЛИКАЦИЙ ПОКА НЕТ",
    roomNote:"Это пример темы для исследования, а не действующий чат участников.",
    topics:[
      ["BTC Research","Что считать настоящим подтверждением пробоя?","Рыночная структура"],
      ["ETH Discussions","Как отделять сильный импульс от рыночного шума?","Контекст и ликвидность"],
      ["Macro Desk","Как макрособытия меняют допущения трейдера?","Макроэкономика"],
    ],
    arenaTitle:"Два сценария. Один рынок.", arenaSub:"Сравнивайте опубликованные гипотезы роста и снижения — без выдуманных голосов и подтверждений.",arenaReal:"Гипотезы участников",arenaEmpty:"По этому рынку пока нет опубликованных направленных сценариев.",arenaStart:"Опубликовать гипотезу",arenaRisk:"Условие отмены",arenaSides:"Сравнение направлений",
    bullCase:"Сценарий роста", bearCase:"Сценарий снижения",
    bullDesc:"Подтверждение импульса, удержание уровня, объём.", bearDesc:"Ложный пробой, потеря уровня, слабость структуры.",
    chooseCase:"Выбрать для сравнения", chosen:"Выбран для просмотра",
    arenaNotice:"Ваш выбор локальный и не является прогнозом или голосованием сообщества.",
    roomsTitle:"Исследовательские комнаты", roomsSub:"Тематические ленты реальных гипотез и комментариев. Не имитация онлайн-чата.",roomPosts:"Исследования участников",roomEmpty:"Здесь ещё нет опубликованных идей. Начните исследование — оно появится в комнате после публикации.",roomCreate:"Написать гипотезу",roomAsync:"Тематическая лента · не чат в реальном времени",
    roomList:[["BTC LAB","Структура Bitcoin и торговые сценарии"],["QUANT DESK","Идеи стратегий и проверка статистики"],["RISK OFFICE","Риск-менеджмент и капитал"],["ACADEMY CIRCLE","Вопросы, обучение и практические разборы"]],
    openLater:"Откроется после запуска",
    profileTitle:"Профиль участника", profileText:"В профиле появятся публикации, прозрачная история проверок и подписки — без искусственно нарисованной статистики.",
    mine:"Мои идеи", myIdeasEmpty:"У вас пока нет опубликованных идей.",
    english:"English", russian:"Русский", legal:"Исследование рынка. Не финансовая рекомендация.", published:"Опубликовано", signInRequired:"Для публикации войдите в аккаунт Charts.", signInPrompt:"Войти в Charts", unavailable:"Сервис сообщества сейчас недоступен. Попробуйте позже.", report:"Пожаловаться", reportReason:"Причина жалобы (от 15 символов)", reportSent:"Жалоба отправлена модераторам.", commentReport:"Пожаловаться на комментарий", commentReportReason:"Почему комментарий нарушает правила?", profileName:"Имя в сообществе", profileBio:"О себе", profileSave:"Сохранить профиль", profileSaved:"Профиль обновлён.", follow:"Подписаться", followingFeed:"Подписки", commentsLoading:"Загрузка обсуждения…", noChart:"Снимок графика пока не прикреплён. Это не подтверждённый прогноз.", waiting:"Отправляем…", createdAt:"Время публикации", refresh:"Обновить", copied:"Ссылка на идею скопирована.",
  },
  en: {
    community:"Community",charts:"Charts",academy:"Academy",login:"Sign in",
    kicker:"VETO / SOCIAL INTELLIGENCE",heroTop:"WHERE IDEAS MEET REASONING",
    headline:"Think deeper.\nChallenge openly.",
    intro:"A space for market hypotheses, arguments and research. Explaining a decision matters more than guessing the next candle.",
    preview:"INTERACTIVE PREVIEW",previewCompact:"Illustrative posts and charts — not live market data",previewText:"Illustrative examples are labeled. Member posts and comments are stored in Charts. Schematic charts do not show live prices.",
    firstNav:"Overview",tabs:{ideas:"Ideas",discussions:"Discussions",arena:"Arena",rooms:"Rooms"},
    tagAll:"All topics",tagFilter:"Filter by research tags",tagMore:"Show more research tags",tagBack:"Previous research tags",tagTitle:"Research tags",tagHint:"Choose up to three topics. Your original idea keeps these labels.",
    practiceEyebrow:"VETO / RESEARCH DRILLS",practiceTitle:"Train your reasoning",practiceSubtitle:"Small exercises for deliberate research. No fake points or achievements.",practiceAction:"Start",
    practiceRisk:"Find invalidation",practiceRiskInfo:"What would disprove the setup?",practiceBreakout:"Test a breakout",practiceBreakoutInfo:"Which closed candle would confirm it?",practiceChallenge:"Build a countercase",practiceChallengeInfo:"What competing argument is strongest?",
    rhythm1:"OBSERVE",rhythm2:"CHALLENGE",rhythm3:"VERIFY",rhythmNote:"Research practice, not trading signals.",
    newIdea:"Create idea",explore:"Explore ideas",
    search:"Search ideas or symbols...",filter:"Markets",all:"All markets",following:"Following",
    discover:"Discover",curated:"Research feed",curatedSub:"Structured hypotheses, not signals",
    sidebarTop:"SECTIONS",yourSpace:"YOUR SPACE",saved:"Bookmarks",profile:"My profile",
    sessionOnly:"Illustrative examples are previews. Arena and Rooms show real member ideas when available.",
    feedTitle:"Community ideas",feedSub:"Member ideas with server timestamps. If there are no public ideas yet, clearly labeled examples are shown.",
    ideasCount:"Examples",idea:"IDEA",draft:"MY IDEA",timeframe:"TIMEFRAME",
    bullish:"BULLISH",bearish:"BEARISH",neutral:"NEUTRAL",unverified:"UNVERIFIED",
    example:"DEMO EXAMPLE",chartNote:"ILLUSTRATIVE CHART / NOT LIVE MARKET DATA",
    discuss:"Discuss",challenge:"Challenge",save:"Save",removeSave:"Remove bookmark",
    like:"Like",close:"Close",share:"Share",details:"Hypothesis review",
    premise:"Primary scenario",invalidation:"What invalidates it",proof:"Outcome verification",
    noProof:"No verified outcome exists. The preview never fabricates fills, results or returns.",
    response:"Your comment",responsePlaceholder:"Add an argument or question...",send:"Post comment",sendPreview:"Add to preview",
    commentsEmpty:"No comments yet. Add the first argument.",reply:"Reply",replyTo:"Replying to",cancelReply:"Cancel reply",discussionThread:"Discussion thread",
    challengePrompt:"When challenging an idea, describe an alternative scenario and its confirmation conditions.",
    studio:"IDEA STUDIO",studioTitle:"Frame your hypothesis",
    studioStepMarket:"Scenario",studioStepEvidence:"Reasoning",studioStepReview:"Review",
    studioNext:"Continue",studioBack:"Back",studioDraft:"Draft saved in this browser tab only. Not published.",
    studioPreviewLabel:"Review your idea before publishing",studioNotFilled:"Not provided",
    studioReviewWarning:"Completeness checks, not a rating of market-prediction quality.",chartAttach:"Chart snapshot",chartAttachHelp:"Attach PNG, JPEG or WebP (up to 8 MB).",chartPrivate:"Before publishing, the image stays in this browser tab only.",chartSourceCapture:"Captured from VETO Charts",chartSourceLocal:"Member-supplied image",chartNoProof:"This image is user-provided. Prices and outcomes are not independently verified.",chartChoose:"Choose image",chartRemove:"Remove image",chartMismatch:"The image belongs to a different market or timeframe.",chartUploadFailed:"Idea published, but the image was not attached. Retry from your idea.",chartRetry:"Retry attachment",chartCaptured:"Snapshot attached",chartCapturedAt:"Captured",chartNoCapture:"No chart attached yet",
    studioReadiness:"Publication readiness",studioTitleCheck:"Title — at least 6 characters",studioReasonCheck:"Reasoning — at least 20 characters",studioRiskCheck:"Invalidation — at least 10 characters",
    studioText:"When signed in to Charts, your idea is stored with a server timestamp and an immutable original version. This is not a trade signal.",
    title:"Title",titlePlaceholder:"E.g. BTC — conditional bullish scenario",
    symbol:"Market",horizon:"Timeframe",thesis:"Your reasoning",
    thesisPlaceholder:"Describe observed evidence, confirmation conditions and assumptions (at least 20 characters)...",
    risk:"Invalidation",riskPlaceholder:"What would prove your idea wrong?",
    direction:"Scenario",publishPreview:"Publish idea",error:"Add a title (6+ chars), reasoning (20+ chars), and invalidation conditions (10+ chars).",
    created:"Your idea was published to Community, with its original version preserved.",
    detailNote:"For market research only, not investment advice.",
    rightEyebrow:"RESEARCH DESK",rightTitle:"Evidence over noise",
    rightInfo:"Public ideas now receive server timestamps and preserved originals. Verified results will be separate after Evidence integration.",
    future:"PLANNED",rightFeature1:"Version history",rightFeature2:"Paper Proof",rightFeature3:"Reasoned challenge",
    noItems:"No ideas match your search.",clearFilter:"Clear filters",
    discussionsKicker:"MARKET CONVERSATIONS",arenaKicker:"REASONED CHALLENGE",roomsKicker:"RESEARCH COLLECTIVES",visualExample:"EXAMPLE",visualNote:"ILLUSTRATION / NOT LIVE DATA",profileKicker:"PROFILE",discussionsTitle:"Market discussions",discussionsSub:"Discuss published hypotheses with evidence and invalidation conditions.",liveDiscussions:"MEMBER DISCUSSIONS",discussionExamples:"TOPIC EXAMPLES / NO POSTS YET",
    roomNote:"An illustrative research prompt, not an active member chat.",
    topics:[
      ["BTC Research","What truly confirms a breakout?","Market structure"],
      ["ETH Discussions","How can we separate momentum from market noise?","Context and liquidity"],
      ["Macro Desk","How do macro events change trading assumptions?","Macroeconomics"],
    ],
    arenaTitle:"Two scenarios. One market.",arenaSub:"Compare published bullish and bearish hypotheses, with no fabricated votes or outcomes.",arenaReal:"Member hypotheses",arenaEmpty:"No published directional hypotheses for this market yet.",arenaStart:"Publish a hypothesis",arenaRisk:"Invalidation",arenaSides:"Compare scenarios",
    bullCase:"Bull case",bearCase:"Bear case",
    bullDesc:"Momentum confirmation, level holds, volume.",bearDesc:"Failed breakout, lost support, weak structure.",
    chooseCase:"Compare this case",chosen:"Selected for review",
    arenaNotice:"Your selection is local and is neither a prediction nor a community vote.",
    roomsTitle:"Research rooms",roomsSub:"Focused feeds of real ideas and comments. No simulated live-chat activity.",roomPosts:"Member research",roomEmpty:"No published ideas here yet. Publish a hypothesis to start the conversation.",roomCreate:"Post a hypothesis",roomAsync:"Topic feed · not real-time chat",
    roomList:[["BTC LAB","Bitcoin structure and market scenarios"],["QUANT DESK","Strategy ideas and statistical validation"],["RISK OFFICE","Risk management and capital"],["ACADEMY CIRCLE","Questions, education and practice"]],
    openLater:"Available after launch",
    profileTitle:"Member profile",profileText:"Profiles will show publications, transparent proof history and follows without invented performance figures.",
    mine:"My ideas",myIdeasEmpty:"You have not published any ideas yet.",
    english:"English",russian:"Русский",legal:"Market research, not financial advice.", published:"Published", signInRequired:"Sign in to your Charts account to publish.", signInPrompt:"Sign in to Charts", unavailable:"Community service is unavailable. Please retry later.", report:"Report", reportReason:"Reason for report (15+ characters)", reportSent:"Report sent to moderators.", commentReport:"Report comment", commentReportReason:"Why does this comment violate the rules?", profileName:"Community name", profileBio:"About me", profileSave:"Save profile", profileSaved:"Profile updated.", follow:"Follow", followingFeed:"Following authors", commentsLoading:"Loading discussion…", noChart:"No chart snapshot is attached yet. This is not a verified forecast.", waiting:"Saving…", createdAt:"Published at", refresh:"Refresh", copied:"Idea link copied.",
  },
} as const;

const candles = [74, 68, 72, 61, 64, 70, 59, 53, 60, 56, 50, 42, 49, 40, 35, 38, 31, 24, 28, 19];
function IdeaChart({ symbol, label, ru }: { symbol: string; label: string; ru:boolean }) {
  const wave = symbol === "ETH" ? 14 : symbol === "SOL" ? -7 : 0;
  return <div className="vcom-chart" role="img" aria-label={label}>
    <div className="vcom-chart-top"><span>{symbol} / USD</span><span>VETO · {ru?"ПРИМЕР":"EXAMPLE"}</span></div>
    <svg viewBox="0 0 620 168" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="vcom-chart-area" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#d85c4d" stopOpacity=".14"/><stop offset="1" stopColor="#d85c4d" stopOpacity="0"/></linearGradient></defs>
      {[22,58,94,130].map(y=><line key={y} x1="0" y1={y} x2="620" y2={y} stroke="#3c3c40" strokeOpacity=".55" strokeDasharray="3 6"/>)}
      <rect x="0" y="51" width="620" height="22" fill="#B6576B" opacity=".045"/>
      <line x1="0" y1="51" x2="620" y2="51" stroke="#8e8e92" strokeOpacity=".45" strokeDasharray="5 5"/>
      {candles.map((v,i)=>{
        const y = v + Math.sin(i * 1.8) * 7 + wave + 16;
        const x = 16 + i * 29.5;
        const up = i % 5 !== 2;
        const close = y + (up ? -7 - (i%3)*2 : 8);
        return <g key={i}>
          <line x1={x} x2={x} y1={y-15} y2={y+13} stroke={up?"#6DB9A3":"#C9788E"} strokeWidth="1.4"/>
          <rect x={x-5} y={Math.min(y,close)} width="10" height={Math.max(3,Math.abs(close-y))} rx="1.2" fill={up?"#6DB9A3":"#C9788E"}/>
        </g>;
      })}
      <path d={symbol==="SOL"?"M460 58 Q535 75 620 118":"M460 56 Q535 35 620 17"} fill="none" stroke="#d46456" strokeDasharray="5 5" strokeWidth="1.6"/>
    </svg>
    <div className="vcom-chart-bottom"><span>{ru?"ИССЛЕДОВАТЕЛЬСКАЯ СХЕМА":"RESEARCH VISUAL"}</span><span>{ru?"НЕ КОТИРОВКИ":"NOT LIVE DATA"}</span></div>
  </div>;
}

function DirectionTag({ direction, labels }: { direction: Direction; labels: { bullish: string; bearish: string; neutral: string } }) {
  return <span className={`vcom-direction ${direction}`}>{direction==="long"?<TrendingUp size={12}/>:direction==="short"?<TrendingDown size={12}/>:<Activity size={12}/>}
    {direction==="long"?labels.bullish:direction==="short"?labels.bearish:labels.neutral}</span>;
}

export function VetoChartsCommunity() {
  const { locale, setLocale } = useI18n();
  const ru = locale === "ru";
  const language = ru ? "ru" : "en";
  const t = copy[language];
  const community = useChartsCommunity(language);
  const [tab,setTab] = useState<Tab>("ideas");
  const [topic,setTopic] = useState<Topic>("all");
  const [activeTag,setActiveTag] = useState<CommunityResearchTag|"all">("all");
  const tagsTrackRef=useRef<HTMLDivElement|null>(null);
  const [canScrollTags,setCanScrollTags]=useState(false);
  const [canScrollTagsBack,setCanScrollTagsBack]=useState(false);
  useEffect(()=>{
    if(tab!=="ideas"||typeof window==="undefined")return;
    const track=tagsTrackRef.current;
    if(!track)return;
    const update=()=>{
      setCanScrollTags(track.scrollLeft+track.clientWidth<track.scrollWidth-4);
      setCanScrollTagsBack(track.scrollLeft>4);
    };
    update();
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(update):null;
    observer?.observe(track);
    window.addEventListener("resize",update);
    track.addEventListener("scroll",update,{passive:true});
    return()=>{observer?.disconnect();window.removeEventListener("resize",update);track.removeEventListener("scroll",update);};
  },[tab,language]);
  const [query,setQuery] = useState("");
  const [sampleSaved,setSampleSaved] = useState<string[]>([]);
  const [sampleLiked,setSampleLiked] = useState<string[]>([]);
  const [mineOnly,setMineOnly] = useState(false);
  const [savedOnly,setSavedOnly] = useState(false);
  const [followingOnly,setFollowingOnly] = useState(false);
  const [selected,setSelected] = useState<Idea|null>(null);
  const [profileOpen,setProfileOpen] = useState(false);
  const [profileAuthor,setProfileAuthor] = useState<string|null>(null);
  const [profileAuthorId,setProfileAuthorId] = useState<string|null>(null);
  const [studioOpen,setStudioOpen] = useState(false);
  const [studioStep,setStudioStep] = useState<0|1|2>(0);
  const [chartDraft,setChartDraft] = useState<CommunityChartDraft|null>(()=>readChartDraft());
  const [pendingSnapshotIdeaId,setPendingSnapshotIdeaId] = useState<string|null>(null);
  const [challenge,setChallenge] = useState(false);
  const [discussionDraft,setDiscussionDraft] = useState("");
  const [replyTarget,setReplyTarget] = useState<{id:string;name:string}|null>(null);
  const [comments,setComments] = useState<Record<string,string[]>>({});
  const [notice,setNotice] = useState("");
  const [caseSelected,setCaseSelected] = useState<"bull"|"bear"|null>(null);
  const [arenaMarket,setArenaMarket] = useState<MarketRoom>("BTC");
  const [activeRoom,setActiveRoom] = useState<MarketRoom>("BTC");
  // Unpublished research stays in this browser tab; it is not sent to the server.
  const [form,setForm] = useState(()=>{
    const empty={title:"",symbol:"BTC",timeframe:"4h" as CommunityTimeframe,
      direction:"neutral" as Direction,thesis:"",risk:"",researchTags:[] as CommunityResearchTag[]};
    if(typeof window==="undefined")return empty;
    try{
      const draft=JSON.parse(window.sessionStorage.getItem("veto-community-idea-draft-v1")||"null");
      if(!draft||typeof draft!=="object")return empty;
      const pick=(key:string,max:number)=>typeof draft[key]==="string"?String(draft[key]).slice(0,max):"";
      const symbol=pick("symbol",24).toUpperCase(),tf=pick("timeframe",3),dir=pick("direction",7);
      return {title:pick("title",140),
        symbol:/^[A-Z0-9._-]{1,24}$/.test(symbol)?symbol:"BTC",
        timeframe:(["15m","1h","4h","1d"].includes(tf)?tf:"4h") as CommunityTimeframe,
        direction:(["long","short","neutral"].includes(dir)?dir:"neutral") as Direction,
        thesis:pick("thesis",4000),risk:pick("risk",2000),
        researchTags:normalizeCommunityTags(Array.isArray(draft.researchTags)?draft.researchTags:[])};
    }catch{return empty;}
  });
  useEffect(()=>{
    if(typeof window==="undefined")return;
    try{
      if(form.title||form.thesis||form.risk)window.sessionStorage.setItem("veto-community-idea-draft-v1",JSON.stringify(form));
      else window.sessionStorage.removeItem("veto-community-idea-draft-v1");
    }catch{ /* Private browsing may restrict storage: editing remains available. */ }
  },[form]);
  // Chart → Idea Studio handoff: market/timeframe only, no invented chart evidence.
  useEffect(()=>{
    if(typeof window==="undefined")return;
    const params=new URLSearchParams(window.location.search);
    if(params.get("compose")!=="1")return;
    const candidate=(params.get("symbol")||"BTC").toUpperCase();
    const symbol=/^[A-Z0-9._-]{1,24}$/.test(candidate)?candidate:"BTC";
    const candidateTimeframe=(params.get("timeframe")||"4h").toLowerCase();
    const timeframe:CommunityTimeframe=(["15m","1h","4h","1d"] as string[])
      .includes(candidateTimeframe)?candidateTimeframe as CommunityTimeframe:"4h";
    setForm(previous=>({...previous,symbol,timeframe}));
    setStudioOpen(true);setStudioStep(0);
    if(params.get("capture_error")==="1")setNotice(ru?"Снимок не получен: нужны свежие реальные свечи. Вы можете добавить изображение вручную.":"Chart was not captured: fresh observed candles are required. You can attach an image manually.");
    const url=new URL(window.location.href);
    url.searchParams.delete("compose");
    url.searchParams.delete("capture_error");
    window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash);
  },[]);
  const [busy,setBusy] = useState(false);
  const [reportOpen,setReportOpen] = useState(false);
  const [reportText,setReportText] = useState("");
  const [reportedCommentId,setReportedCommentId] = useState<string|null>(null);
  const [reportedCommentReason,setReportedCommentReason] = useState("");
  const deepLinkAttempt=useRef<string|null>(null);
  const [profileDraft,setProfileDraft] = useState("");
  const [profileBio,setProfileBio] = useState("");
  useEffect(()=>{
    if(!profileOpen||profileAuthor||!community.user||!community.client)return;
    let active=true;
    void readCommunityProfile(community.client,community.user.id).then(p=>{
      if(active){setProfileDraft(p?.display_name||"");setProfileBio(p?.bio||"");}
    }).catch(e=>{if(active)setNotice(e instanceof Error?e.message:String(e));});
    return()=>{active=false;};
  },[profileOpen,profileAuthor,community.user?.id,community.client]);

  const saved = [...new Set([...community.bookmarks,...sampleSaved])];
  const liked = [...new Set([...community.reactions,...sampleLiked])];

  const dbIdeas:Idea[]=community.ideas.map(row=>{
    const name=community.profiles[row.author_id]?.display_name||"VETO Member";
    return {
      id:row.id, authorId:row.author_id, author:name,
      initials:name.slice(0,1).toUpperCase(),symbol:row.symbol,
      timeframe:row.timeframe.toUpperCase(),direction:row.direction,
      title:{ru:row.title,en:row.title},thesis:{ru:row.thesis,en:row.thesis},
      invalidation:{ru:row.invalidation,en:row.invalidation},
      researchTags:row.research_tags||[],
      published:row.created_at,sample:false,mine:community.user?.id===row.author_id,
    };
  });
  const arenaIdeas=dbIdeas.filter(idea=>
    idea.symbol===arenaMarket && (idea.direction==="long"||idea.direction==="short") &&
    (!caseSelected||idea.direction===(caseSelected==="bull"?"long":"short"))
  );
  const entries = useMemo(()=>{
    // Show labeled mock cards only until the first real public idea exists.
    const raw=dbIdeas.length?dbIdeas:(community.loading||community.error?[]:sampleIdeas);
    const needle=query.trim().toLocaleLowerCase();
    return raw.filter(item=>
      (!mineOnly||item.mine) && (!savedOnly||saved.includes(item.id)) &&
      (!followingOnly||(!!item.authorId&&community.follows.includes(item.authorId))) &&
      (topic==="all"||item.symbol===topic) &&
      (activeTag==="all"||item.researchTags.includes(activeTag)) &&
      (!needle||[item.symbol,item.author,item.title.ru,item.title.en,item.thesis.ru,item.thesis.en]
        .some(s=>s.toLocaleLowerCase().includes(needle)))
    );
  },[community.ideas,community.profiles,community.loading,community.error,community.user?.id,
    query,topic,activeTag,mineOnly,savedOnly,followingOnly,community.bookmarks,sampleSaved,community.follows]);
  const selectTab=(value:Tab)=>{setTab(value);setMineOnly(false);setSavedOnly(false);setFollowingOnly(false);setActiveTag("all");setQuery("");};
  const openIdea=(idea:Idea,challengeMode=false)=>{
    setSelected(idea);setChallenge(challengeMode);setDiscussionDraft("");setReplyTarget(null);setReportOpen(false);setReportText("");setReportedCommentId(null);setReportedCommentReason("");
    if(!idea.sample&&typeof window!=="undefined"){
      const url=new URL(window.location.href);
      url.searchParams.set("idea",idea.id);
      window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash);
    }
    if(!idea.sample&&community.client){
      void community.refreshComments(idea.id).catch(error=>
        setNotice(error instanceof Error?error.message:String(error)));
    }
  };
  const closeIdea=()=>{
    setSelected(null);setReplyTarget(null);
    if(typeof window!=="undefined"){
      const url=new URL(window.location.href);
      url.searchParams.delete("idea");
      window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash);
    }
  };
  const copyIdeaLink=async()=>{
    if(!selected||selected.sample||typeof window==="undefined")return;
    const url=new URL(window.location.href);
    url.searchParams.set("idea",selected.id);
    try{
      await navigator.clipboard.writeText(url.href);
      setNotice(t.copied);
    }catch{setNotice(url.href);}
  };
  useEffect(()=>{
    if(typeof window==="undefined"||community.loading||selected)return;
    const id=new URLSearchParams(window.location.search).get("idea");
    if(!id||!/^[0-9a-f-]{36}$/i.test(id))return;
    const idea=dbIdeas.find(item=>item.id===id);
    if(idea){
      setSelected(idea);
      if(community.client){
        void community.refreshComments(id).catch(()=>{});
        void community.refreshSnapshot(id).catch(()=>{});
      }
      return;
    }
    if(!community.client||deepLinkAttempt.current===id)return;
    deepLinkAttempt.current=id;
    void readCommunityIdea(community.client,id).then(result=>{
      if(!result){setNotice(t.noItems);return;}
      const row=result.idea;
      const name=result.profile?.display_name||"VETO Member";
      setSelected({
        id:row.id,authorId:row.author_id,author:name,
        initials:name.slice(0,1).toUpperCase(),symbol:row.symbol,
        timeframe:row.timeframe.toUpperCase(),direction:row.direction,
        title:{ru:row.title,en:row.title},
        researchTags:row.research_tags||[],
        thesis:{ru:row.thesis,en:row.thesis},
        invalidation:{ru:row.invalidation,en:row.invalidation},
        published:row.created_at,sample:false,mine:community.user?.id===row.author_id,
      });
      void community.refreshComments(id).catch(()=>{});
      void community.refreshSnapshot(id).catch(()=>{});
    }).catch(error=>setNotice(error instanceof Error?error.message:String(error)));
  },[community.loading,community.ideas,community.profiles,community.client,selected?.id]);
  const localToggle=(values:string[],item:string,setter:(value:string[])=>void)=>
    setter(values.includes(item)?values.filter(v=>v!==item):[...values,item]);
  const requireMember=():boolean=>{
    if(!community.client){setNotice(t.unavailable);return false;}
    if(!community.user){setNotice(t.signInRequired);return false;}
    return true;
  };
  const toggleRemote=async(idea:Idea,relation:"bookmark"|"like")=>{
    if(idea.sample){
      if(relation==="bookmark")localToggle(sampleSaved,idea.id,setSampleSaved);
      else localToggle(sampleLiked,idea.id,setSampleLiked);
      return;
    }
    if(!requireMember()||!community.user||!community.client)return;
    const records=relation==="bookmark"?community.bookmarks:community.reactions;
    const setter=relation==="bookmark"?community.setBookmarks:community.setReactions;
    try{
      await toggleCommunityRelation(
        community.client,relation==="bookmark"?"vc_community_bookmarks":"vc_community_reactions",
        community.user.id,idea.id,records.includes(idea.id),
      );
      setter(old=>old.includes(idea.id)?old.filter(id=>id!==idea.id):[...old,idea.id]);
      setNotice("");
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}
  };
  const submitIdea=async()=>{
    if(form.title.trim().length<6||form.thesis.trim().length<20||form.risk.trim().length<10){
      setNotice(t.error);return;
    }
    if(!requireMember()||!community.user||!community.client)return;
    setBusy(true);
    try{
      await ensureChartsCommunityProfile(community.client,community.user,language);
      if(chartDraft&&(chartDraft.symbol!==form.symbol||chartDraft.timeframe!==form.timeframe)){
        setNotice(t.chartMismatch);return;
      }
      const created=await createCommunityIdea(community.client,community.user.id,{
        symbol:form.symbol,timeframe:form.timeframe,direction:form.direction,
        title:form.title,thesis:form.thesis,invalidation:form.risk,
        researchTags:form.researchTags,
      });
      let attachmentFailed=false;
      if(chartDraft){
        try{
          await uploadCommunityChartSnapshot(community.client,created.id,chartDraft);
          clearChartDraft();setChartDraft(null);setPendingSnapshotIdeaId(null);
        }catch{attachmentFailed=true;setPendingSnapshotIdeaId(created.id);}
      }
      await community.refreshFeed();
      setTab("ideas");setMineOnly(false);setSavedOnly(false);setFollowingOnly(false);setTopic("all");setQuery("");
      setStudioOpen(false);setStudioStep(0);setForm({title:"",symbol:"BTC",timeframe:"4h",
        direction:"neutral",thesis:"",risk:"",researchTags:[]});
      setNotice(attachmentFailed?t.chartUploadFailed:t.created);
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setBusy(false);}
  };
  const selectImage=async(file:File|null)=>{
    if(!file)return;
    setBusy(true);
    try{
      const draft=await captureUploadedImage(file,form.symbol,form.timeframe);
      rememberChartDraft(draft);setChartDraft(draft);setNotice("");
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setBusy(false);}
  };
  const removeChart=()=>{
    clearChartDraft();setChartDraft(null);setPendingSnapshotIdeaId(null);
  };
  const retryChartAttachment=async()=>{
    if(!selected||selected.sample||!selected.mine||!chartDraft||
       !community.client||!community.user||pendingSnapshotIdeaId!==selected.id)return;
    setBusy(true);
    try{
      await uploadCommunityChartSnapshot(community.client,selected.id,chartDraft);
      clearChartDraft();setChartDraft(null);setPendingSnapshotIdeaId(null);
      await community.refreshSnapshot(selected.id);setNotice(t.chartCaptured);
    }catch{setNotice(t.chartUploadFailed);}
    finally{setBusy(false);}
  };
  const addComment=async()=>{
    const value=discussionDraft.trim();
    if(!selected||value.length<3)return;
    if(selected.sample){
      setComments(previous=>({...previous,[selected.id]:[...(previous[selected.id]||[]),value]}));
      setDiscussionDraft("");setChallenge(false);return;
    }
    if(!requireMember()||!community.user||!community.client)return;
    setBusy(true);
    try{
      await ensureChartsCommunityProfile(community.client,community.user,language);
      await createCommunityComment(community.client,community.user.id,selected.id,value,replyTarget?.id??null);
      await community.refreshComments(selected.id);
      setDiscussionDraft("");setReplyTarget(null);setChallenge(false);setNotice("");
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setBusy(false);}
  };
  const submitCommentReport=async()=>{
    if(!reportedCommentId||reportedCommentReason.trim().length<15||!requireMember()
      ||!community.user||!community.client)return;
    setBusy(true);
    try{
      await ensureChartsCommunityProfile(community.client,community.user,language);
      await reportCommunityComment(community.client,community.user.id,
        reportedCommentId,reportedCommentReason);
      setReportedCommentId(null);setReportedCommentReason("");
      setNotice(t.reportSent);
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setBusy(false);}
  };
  const changeFollow=async()=>{
    if(!profileAuthorId||!requireMember()||!community.user||!community.client)return;
    if(profileAuthorId===community.user.id)return;
    setBusy(true);
    try{
      const has=community.follows.includes(profileAuthorId);
      await toggleCommunityRelation(community.client,"vc_community_follows",
        community.user.id,profileAuthorId,has);
      community.setFollows(old=>old.includes(profileAuthorId)
        ? old.filter(id=>id!==profileAuthorId):[...old,profileAuthorId]);
      setNotice("");
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setBusy(false);}
  };
  const submitReport=async()=>{
    if(!selected||selected.sample||reportText.trim().length<15)return;
    if(!requireMember()||!community.user||!community.client)return;
    setBusy(true);
    try{
      await ensureChartsCommunityProfile(community.client,community.user,language);
      await reportCommunityIdea(community.client,community.user.id,selected.id,reportText);
      setReportOpen(false);setReportText("");setNotice(t.reportSent);
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setBusy(false);}
  };
  const toggleStudioTag=(id:CommunityResearchTag)=>{
    setForm(previous=>({
      ...previous,researchTags:previous.researchTags.includes(id)
        ?previous.researchTags.filter(item=>item!==id)
        :normalizeCommunityTags([...previous.researchTags,id]),
    }));
  };
  const startPractice=(tag:CommunityResearchTag)=>{
    setForm(previous=>({...previous,researchTags:normalizeCommunityTags([tag,...previous.researchTags.filter(item=>item!==tag)])}));
    setStudioOpen(true);setStudioStep(tag==="risk"?1:0);setNotice("");
  };
  const studioChecks=[
    {label:t.studioTitleCheck,ok:form.title.trim().length>=6},
    {label:t.studioReasonCheck,ok:form.thesis.trim().length>=20},
    {label:t.studioRiskCheck,ok:form.risk.trim().length>=10},
  ];
  const studioReady=studioChecks.every(check=>check.ok);
  const saveProfile=async()=>{
    if(!community.client||!community.user||!requireMember())return;
    setBusy(true);
    try{
      await updateCommunityProfile(community.client,community.user.id,profileDraft,profileBio);
      await community.refreshFeed();
      setNotice(t.profileSaved);
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setBusy(false);}
  };
  const displayedComments:DisplayedComment[]=selected?.sample
    ?(comments[selected.id]||[]).map(body=>({
      body,name:ru?"Вы":"You",id:null,parentId:null,createdAt:null,
    }))
    :(selected?(community.commentMap[selected.id]||[]).map(item=>({
      body:item.body,name:community.commentAuthorMap[item.author_id]?.display_name||"VETO Member",
      id:item.id,parentId:item.parent_id,createdAt:item.created_at,
    })):[]);
  const visibleIds=new Set(displayedComments.map(item=>item.id).filter(Boolean));
  const rootComments=displayedComments.filter(item=>!item.parentId||!visibleIds.has(item.parentId));
  const repliesTo=(id:string|null)=>id?displayedComments.filter(item=>item.parentId===id):[];
  const commentNode=(comment:DisplayedComment,isReply=false)=><div
      key={comment.id||comment.body} className={isReply?"vcom-thread-reply vcom-preview-comment":"vcom-preview-comment"}>
    <div className="vcom-comment-heading">
      <strong>{comment.name}</strong>
      {comment.createdAt&&<time dateTime={comment.createdAt}>
        {new Date(comment.createdAt).toLocaleString(ru?"ru-RU":"en-US",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})}
      </time>}
    </div>
    <p>{comment.body}</p>
    {comment.id&&<div className="vcom-comment-actions">
      <button type="button" onClick={()=>{
        setReplyTarget({id:comment.parentId||comment.id!,name:comment.name});
        document.getElementById("vcom-comment")?.focus();
      }}><MessageCircle size={13}/>{t.reply}</button>
      <button type="button" onClick={()=>{
        setReportedCommentId(reportedCommentId===comment.id?null:comment.id);
        setReportedCommentReason("");
      }}><ShieldAlert size={13}/>{t.commentReport}</button>
    </div>}
    {comment.id&&reportedCommentId===comment.id&&<div className="vcom-comment-report-editor">
      <textarea rows={3} maxLength={1000} placeholder={t.commentReportReason}
        value={reportedCommentReason} onChange={e=>setReportedCommentReason(e.target.value)}/>
      <button className="vcom-secondary" type="button" disabled={busy||reportedCommentReason.trim().length<15}
        onClick={()=>void submitCommentReport()}>{busy?t.waiting:t.report}</button>
    </div>}
  </div>;

  const profileIdeas=profileAuthorId
    ? dbIdeas.filter(item=>item.authorId===profileAuthorId)
    : profileAuthor
      ? sampleIdeas.filter(item=>item.author===profileAuthor)
      : dbIdeas.filter(item=>item.authorId===community.user?.id);

  // Keep interactive dialogs keyboard-operable and restore focus on close.
  useEffect(()=>{
    if(!studioOpen&&!selected&&!profileOpen||typeof document==="undefined")return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const modal=document.querySelector<HTMLElement>(".vcom-modal");
    const oldOverflow=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const getFocusable=()=>Array.from(modal?.querySelectorAll<HTMLElement>(
      'button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'
    )||[]).filter(node=>node.offsetParent!==null);
    (getFocusable()[0]||modal)?.focus();
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){
        event.preventDefault();
        setStudioOpen(false);closeIdea();setProfileOpen(false);return;
      }
      if(event.key!=="Tab")return;
      const elements=getFocusable();
      if(!elements.length){event.preventDefault();return;}
      const first=elements[0]!,last=elements[elements.length-1]!;
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    };
    document.addEventListener("keydown",onKey);
    return()=>{document.removeEventListener("keydown",onKey);
      document.body.style.overflow=oldOverflow;previous?.focus();};
  },[studioOpen,selected,profileOpen]);
  const navTabs: {key:Tab;icon:typeof Compass}[] = [
    {key:"ideas",icon:Compass},{key:"discussions",icon:MessageCircle},
    {key:"arena",icon:Swords},{key:"rooms",icon:Users},
  ];
  return <div className="vcom-root">
    <header className="vcom-header">
      <div className="vcom-header-inner">
        <Link to="/" className="vcom-brand" aria-label="VETO Charts">
          <img src="/veto-mark.svg" alt="" width="34" height="34"/>
          <span><strong>VETO</strong><small>COMMUNITY</small></span>
        </Link>
        <nav className="vcom-global-nav" aria-label={t.firstNav}>
          <Link to="/veto-charts"><ChartCandlestick size={16}/>{t.charts}</Link>
          <span className="vcom-global-active"><Network size={16}/>{t.community}</span>
        </nav>
        <div className="vcom-header-right">
          <div className="vcom-lang" aria-label="Language">
            <button type="button" aria-pressed={ru} onClick={()=>setLocale("ru")}>RU</button>
            <button type="button" aria-pressed={!ru} onClick={()=>setLocale("en")}>EN</button>
          </div>
          <Link className="vcom-account" to={community.user?"/account":"/login"}><UserRound size={16}/><span>{community.user?(ru?"Кабинет":"Account"):t.login}</span></Link>
        </div>
      </div>
    </header>

    <div className="vcom-shell">
      <section className="vcom-hero">
        <div className="vcom-hero-inner">
          <div className="vcom-overline"><span className="vcom-pulse"/>{t.heroTop}</div>
          <h1>{t.headline.split("\n").map((line,i)=><span key={i} className={i===1?"vcom-accent":undefined}>{line}</span>)}</h1>
          <p>{t.intro}</p>
          <div className="vcom-hero-actions">
            <button className="vcom-primary" type="button" onClick={()=>{setStudioOpen(true);setNotice("");}}><Plus size={17}/>{t.newIdea}<ArrowUpRight size={15}/></button>
            <button className="vcom-secondary" type="button" onClick={()=>{selectTab("ideas");document.getElementById("vcom-feed")?.scrollIntoView({behavior:"smooth"});}}>{t.explore}<ArrowRight size={16}/></button>
          </div>
          <div className="vcom-research-rhythm" aria-label={t.rhythmNote}>
            <span><span className="vcom-rhythm-dot"/>{t.rhythm1}</span>
            <span className="vcom-rhythm-link" aria-hidden="true"/>
            <span><span className="vcom-rhythm-dot"/>{t.rhythm2}</span>
            <span className="vcom-rhythm-link" aria-hidden="true"/>
            <span><span className="vcom-rhythm-dot"/>{t.rhythm3}</span>
          </div>
        </div>
        <div className="vcom-hero-guide" aria-label={ru?"Как исследовать идеи":"How to review research ideas"}>
          <div className="vcom-hero-guide__top">
            <span>VETO / RESEARCH FLOW</span>
            <ShieldCheck size={17} aria-hidden="true"/>
          </div>
          <div className="vcom-hero-guide__steps">
            <div><span>01</span><strong>{ru?"Гипотеза":"Hypothesis"}</strong><small>{ru?"Что ожидаем?":"What might happen?"}</small></div>
            <div><span>02</span><strong>{ru?"Аргументы":"Evidence"}</strong><small>{ru?"Что известно?":"What is observed?"}</small></div>
            <div><span>03</span><strong>{ru?"Проверка":"Challenge"}</strong><small>{ru?"Что отменит идею?":"What invalidates it?"}</small></div>
          </div>
          <p>{ru?"Идеи участников — не торговые сигналы. Проверяйте источник и условия отмены.":"Member ideas are not trade signals. Verify evidence and invalidation."}</p>
        </div>
      </section>

      <details className="vcom-preview-alert">
        <summary><Eye size={16}/><strong>{t.preview}</strong><span>{t.previewCompact}</span><ChevronDown size={16}/></summary>
        <p>{t.previewText}</p>
      </details>

      <div className="vcom-layout" id="vcom-feed">
        <aside className="vcom-side" aria-label={t.sidebarTop}>
          <div className="vcom-side-sticky">
            <small className="vcom-side-label">{t.sidebarTop}</small>
            <nav className="vcom-side-tabs" aria-label={t.community}>
              {navTabs.map(({key,icon:Icon})=><button key={key} type="button" aria-current={tab===key?"page":undefined} onClick={()=>selectTab(key)}>
                <Icon size={17}/>{t.tabs[key]}{tab===key?<span className="vcom-side-active-dot"/>:null}
              </button>)}
            </nav>
            <div className="vcom-side-divider"/>
            <small className="vcom-side-label">{t.yourSpace}</small>
            <div className="vcom-side-tabs">
              <button type="button" aria-pressed={savedOnly&&tab==="ideas"} onClick={()=>{setTab("ideas");setSavedOnly(true);setMineOnly(false);setFollowingOnly(false);}}><Bookmark size={17}/>{t.saved}<span className="vcom-count">{saved.length}</span></button>
              <button type="button" aria-pressed={followingOnly&&tab==="ideas"} onClick={()=>{setTab("ideas");setFollowingOnly(true);setSavedOnly(false);setMineOnly(false);}}><Users size={17}/>{t.followingFeed}</button>
              <button type="button" onClick={()=>{setTab("ideas");setMineOnly(true);setSavedOnly(false);setFollowingOnly(false);}}><BookOpen size={17}/>{t.mine}</button>
              <button type="button" onClick={()=>{setProfileAuthor(null);setProfileAuthorId(null);setProfileOpen(true);}}><UserRound size={17}/>{t.profile}</button>
            </div>
            <div className="vcom-side-disclaimer"><ShieldCheck size={16}/><p>{t.legal}</p></div>
          </div>
        </aside>
        <main className="vcom-content">
          <div className="vcom-tabs-mobile" role="tablist" aria-label={t.community}>
            {navTabs.map(({key,icon:Icon})=><button key={key} role="tab" aria-selected={tab===key} onClick={()=>selectTab(key)}><Icon size={15}/>{t.tabs[key]}</button>)}
          </div>
          {tab==="ideas" && <>
            <div className="vcom-section-heading"><div><span className="vcom-eyebrow">{t.curated}</span><h2>{mineOnly?t.mine:savedOnly?t.saved:followingOnly?t.followingFeed:t.feedTitle}</h2><p>{t.feedSub}</p></div><button type="button" className="vcom-create-small" onClick={()=>setStudioOpen(true)}><Plus size={17}/><span>{t.newIdea}</span></button></div>
            <div className="vcom-feed-tools">
              <label className="vcom-search"><Search size={17}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder={t.search} aria-label={t.search}/></label>
              <button type="button" className="vcom-following-filter" aria-pressed={followingOnly} onClick={()=>{setFollowingOnly(!followingOnly);setMineOnly(false);setSavedOnly(false);}}><Users size={14}/>{t.followingFeed}</button>
              <label className="vcom-select"><Filter size={15}/><select value={topic} onChange={event=>setTopic(event.target.value as Topic)} aria-label={t.filter}>
                {(["all","BTC","ETH","SOL","MACRO"] as Topic[]).map(item=><option value={item} key={item}>{item==="all"?t.all:item}</option>)}
              </select><ChevronDown size={13}/></label>
            </div>
            <div className="vcom-tag-scroll-shell">
              <div ref={tagsTrackRef} className="vcom-research-filter" role="group" aria-label={t.tagFilter}>
              <button type="button" className="vcom-filter-pill" data-active={activeTag==="all"} aria-pressed={activeTag==="all"} onClick={()=>setActiveTag("all")}>
                <Sparkles size={14}/>{t.tagAll}
              </button>
              {COMMUNITY_RESEARCH_TAGS.map(item=><button type="button" key={item.id}
                className="vcom-filter-pill" data-tag={item.id} data-active={activeTag===item.id}
                aria-pressed={activeTag===item.id} onClick={()=>setActiveTag(item.id)}>
                  <span className="vcom-pill-spark" aria-hidden="true"/>{item[language]}
                </button>)}
              </div>
              {canScrollTagsBack&&<button type="button" className="vcom-tag-nav vcom-tag-nav-prev"
                aria-label={t.tagBack} onClick={()=>tagsTrackRef.current?.scrollBy({left:-245,behavior:"smooth"})}>
                <ArrowLeft size={16}/>
              </button>}
              {canScrollTags&&<button type="button" className="vcom-tag-nav vcom-tag-nav-next"
                aria-label={t.tagMore} onClick={()=>tagsTrackRef.current?.scrollBy({left:245,behavior:"smooth"})}>
                <ArrowRight size={16}/>
              </button>}
            </div>
            <section className="vcom-practice-mobile" aria-label={t.practiceTitle}>
              <div className="vcom-practice-mobile-title"><Flame size={14}/><strong>{t.practiceTitle}</strong><small>{t.rhythmNote}</small></div>
              <div className="vcom-practice-mobile-scroll">
                {([
                  ["risk",t.practiceRisk,t.practiceRiskInfo],
                  ["breakout",t.practiceBreakout,t.practiceBreakoutInfo],
                  ["validation",t.practiceChallenge,t.practiceChallengeInfo],
                ] as [CommunityResearchTag,string,string][]).map(([tag,title,detail],index)=>
                  <button type="button" key={tag} data-tag={tag} onClick={()=>startPractice(tag)}>
                    <span className="vcom-mobile-drill-mark"><span className="vcom-pill-spark" aria-hidden="true"/><b>0{index+1}</b></span>
                    <strong>{title}</strong>
                    <small>{detail}</small><ArrowUpRight size={16}/>
                  </button>)}
              </div>
            </section>
            {notice && <p role="status" className="vcom-notice">{notice}<button type="button" aria-label={t.close} onClick={()=>setNotice("")}><X size={13}/></button></p>}
            {community.error && <div role="alert" className="vcom-inline-note"><ShieldAlert size={16}/>{t.unavailable} <button type="button" onClick={()=>void community.refreshFeed()}>{t.refresh}</button></div>}
            {community.loading && <p role="status" className="vcom-loading">{ru?"Загрузка идей…":"Loading ideas…"}</p>}
            <div className="vcom-feed-list">
              {entries.map(idea=><article className="vcom-idea-card" key={idea.id}>
                <div className="vcom-card-author">
                  <button type="button" className="vcom-author" onClick={()=>{setProfileAuthor(idea.author);setProfileAuthorId(idea.authorId||null);setSelected(null);setProfileOpen(true);}}><span className="vcom-avatar">{idea.initials}</span><span><strong>{idea.author}</strong><small>{idea.sample?t.example:t.published} · {idea.timeframe}</small></span></button>
                  <button type="button" className="vcom-icon-button" aria-label={saved.includes(idea.id)?t.removeSave:t.save} aria-pressed={saved.includes(idea.id)} onClick={()=>void toggleRemote(idea,"bookmark")}><Bookmark size={18} fill={saved.includes(idea.id)?"currentColor":"none"}/></button>
                </div>
                <button type="button" className="vcom-card-open" onClick={()=>openIdea(idea)}>
                  <div className="vcom-card-meta"><span>{idea.symbol} / USD</span><DirectionTag direction={idea.direction} labels={t}/><span className="vcom-unverified"><ShieldAlert size={12}/>{t.unverified}</span></div>
                  <h3>{idea.title[language]}</h3><p>{idea.thesis[language]}</p>
                  {idea.researchTags.length>0&&<div className="vcom-idea-tags">
                    {idea.researchTags.map(tag=><span key={tag} className="vcom-research-tag" data-tag={tag}><span className="vcom-pill-spark" aria-hidden="true"/>{researchTagName(tag,language)}</span>)}
                  </div>}
                </button>
                {idea.sample
                  ? <button type="button" className="vcom-chart-button" onClick={()=>openIdea(idea)} aria-label={t.details}><IdeaChart symbol={idea.symbol} label={t.chartNote} ru={ru}/></button>
                  : community.snapshots[idea.id]
                    ? <button type="button" className="vcom-chart-attachment" onClick={()=>openIdea(idea)} aria-label={t.details}>
                      <img src={community.snapshots[idea.id]!.signedUrl} loading="lazy" alt={t.chartAttach}/>
                      <span><ImageIcon size={13}/>{community.snapshots[idea.id]!.sourceType==="charts_capture"?t.chartSourceCapture:t.chartSourceLocal} · {t.unverified}</span>
                    </button>
                    : <div className="vcom-chart-missing"><ChartCandlestick size={19}/>{t.noChart}</div>}
                <div className="vcom-card-footer">
                  <button type="button" onClick={()=>void toggleRemote(idea,"like")} aria-pressed={liked.includes(idea.id)} aria-label={t.like}><Heart size={17} fill={liked.includes(idea.id)?"currentColor":"none"}/></button>
                  <button type="button" onClick={()=>openIdea(idea)}><MessageCircle size={17}/>{t.discuss}{(idea.sample?comments[idea.id]?.length:community.commentMap[idea.id]?.length)? <span>{idea.sample?comments[idea.id]?.length:community.commentMap[idea.id]?.length}</span>:null}</button>
                  <button type="button" onClick={()=>openIdea(idea,true)}><Swords size={16}/>{t.challenge}</button>
                  <span className="vcom-card-evidence"><ShieldCheck size={15}/>{idea.sample?t.example:t.unverified}</span>
                </div>
              </article>)}
              {entries.length===0 && <div className="vcom-empty"><Search size={25}/><h3>{mineOnly&&community.ideas.filter(idea=>idea.author_id===community.user?.id).length===0?t.myIdeasEmpty:t.noItems}</h3><button type="button" className="vcom-secondary" onClick={()=>{setMineOnly(false);setSavedOnly(false);setFollowingOnly(false);setActiveTag("all");setQuery("");setTopic("all");}}>{t.clearFilter}</button></div>}
            </div>
          </>}
          {tab==="discussions"&&<section className="vcom-topic-view">
            <div className="vcom-section-heading"><div>
              <span className="vcom-eyebrow">{t.discussionsKicker}</span><h2>{t.discussionsTitle}</h2><p>{t.discussionsSub}</p>
            </div><button type="button" className="vcom-create-small" onClick={()=>{setStudioOpen(true);setStudioStep(0);}}>
              <Plus size={16}/>{t.newIdea}</button></div>
            {dbIdeas.length>0?<div className="vcom-live-threads">
              <div className="vcom-eyebrow">{t.liveDiscussions}</div>
              {dbIdeas.map(idea=><button className="vcom-live-thread" type="button" key={idea.id} onClick={()=>openIdea(idea)}>
                <span className="vcom-live-thread-mark"><MessageCircle size={19}/></span>
                <span className="vcom-live-thread-body"><small>{idea.symbol} · {idea.timeframe} · {idea.author}</small>
                  <strong>{idea.title[language]}</strong><span>{idea.thesis[language]}</span></span>
                <span className="vcom-live-thread-action">{t.discuss}<ArrowUpRight size={15}/></span>
              </button>)}
            </div>:<div className="vcom-topic-examples">
              <div className="vcom-eyebrow">{t.discussionExamples}</div>
              {t.topics.map(([name,question,sub],i)=><div key={name} className="vcom-topic-card">
                <div className="vcom-topic-symbol">{i===0?"₿":i===1?"Ξ":"M"}</div>
                <div><small>{name} · {sub}</small><h3>{question}</h3><p>{t.roomNote}</p></div>
                <ArrowUpRight size={17}/>
              </div>)}
            </div>}
          </section>}
          {tab==="arena"&&<section className="vcom-arena-view">
            <span className="vcom-eyebrow">VETO / {t.arenaKicker}</span>
            <h2>{t.arenaTitle}</h2><p className="vcom-view-intro">{t.arenaSub}</p>
            <div className="vcom-arena-cases">
              {(["bull","bear"] as const).map(side=><button key={side} type="button"
                className={`vcom-arena-case ${side}`} aria-pressed={caseSelected===side}
                onClick={()=>setCaseSelected(previous=>previous===side?null:side)}>
                {side==="bull"?<TrendingUp size={25}/>:<TrendingDown size={25}/>}
                <small>{side==="bull"?t.bullCase:t.bearCase}</small>
                <h3>{side==="bull"?t.bullCase:t.bearCase}</h3>
                <p>{side==="bull"?t.bullDesc:t.bearDesc}</p>
                <span>{caseSelected===side?t.chosen:t.chooseCase}<ArrowUpRight size={15}/></span>
              </button>)}
            </div>
            <div className="vcom-arena-real">
              <div className="vcom-arena-real-head">
                <div><span className="vcom-eyebrow">{t.arenaSides}</span><h3>{t.arenaReal}</h3></div>
                <button type="button" className="vcom-create-small" onClick={()=>{
                  setForm(previous=>({...previous,symbol:arenaMarket,
                    researchTags:normalizeCommunityTags(["validation",...previous.researchTags])}));
                  setStudioOpen(true);setStudioStep(0);
                }}><Plus size={16}/>{t.arenaStart}</button>
              </div>
              <div className="vcom-arena-market" role="group" aria-label={t.filter}>
                {(["BTC","ETH","SOL","MACRO"] as MarketRoom[]).map(symbol=><button key={symbol}
                  type="button" aria-pressed={arenaMarket===symbol} onClick={()=>setArenaMarket(symbol)}>{symbol}</button>)}
              </div>
              {arenaIdeas.length>0?<div className="vcom-arena-ideas">
                {arenaIdeas.map(idea=><button type="button" key={idea.id}
                  className="vcom-arena-idea" data-direction={idea.direction} onClick={()=>openIdea(idea,true)}>
                  <span className="vcom-arena-side-marker">{idea.direction==="long"?<TrendingUp size={16}/>:<TrendingDown size={16}/>}
                    {idea.direction==="long"?t.bullCase:t.bearCase}</span>
                  <span className="vcom-arena-idea-title">{idea.title[language]}</span>
                  <span className="vcom-arena-idea-risk"><ShieldCheck size={14}/>{t.arenaRisk}: {idea.invalidation[language]}</span>
                  <span className="vcom-arena-idea-by">{idea.author} · {idea.timeframe} · {t.unverified}</span>
                </button>)}
              </div>:<div className="vcom-arena-empty">
                <Swords size={23}/><p>{t.arenaEmpty}</p>
              </div>}
            </div>
            <div className="vcom-inline-note"><ShieldCheck size={17}/>{t.arenaNotice}</div>
          </section>}
          {tab==="rooms"&&<section className="vcom-rooms-view">
            <span className="vcom-eyebrow">{t.roomsKicker}</span>
            <h2>{t.roomsTitle}</h2>
            <p className="vcom-view-intro">{t.roomsSub}</p>
            <div className="vcom-room-grid">
              {(["BTC","ETH","SOL","MACRO"] as MarketRoom[]).map((market,index)=>
                <button type="button" key={market} className="vcom-room vcom-room-button" aria-pressed={activeRoom===market} onClick={()=>setActiveRoom(market)}>
                  <span className="vcom-room-icon">{index===0?<ChartCandlestick/>:index===1?<Layers3/>:index===2?<Activity/>:<Globe2/>}</span>
                  <h3>{market==="BTC"?"BTC LAB":market==="ETH"?"ETH DESK":market==="SOL"?"SOL RESEARCH":"MACRO DESK"}</h3>
                  <p>{market==="BTC"?(ru?"Структура Bitcoin и сценарии":"Bitcoin structure and scenarios"):market==="ETH"?(ru?"Контекст Ethereum и движение цены":"Ethereum context and price structure"):market==="SOL"?(ru?"Режимы и гипотезы по Solana":"Solana regimes and hypotheses"):(ru?"События и влияние на рынки":"Events and their market impact")}</p>
                  <div><MessageCircle size={14}/>{t.roomAsync}</div>
                </button>)}
            </div>
            <section className="vcom-room-research" aria-label={t.roomPosts}>
              <div className="vcom-room-research-heading">
                <div><span className="vcom-eyebrow">{t.roomPosts}</span><h3>{activeRoom==="BTC"?"BTC LAB":activeRoom==="ETH"?"ETH DESK":activeRoom==="SOL"?"SOL RESEARCH":"MACRO DESK"}</h3></div>
                <button type="button" className="vcom-create-small" onClick={()=>{
                  setForm(previous=>({...previous,symbol:activeRoom}));
                  setStudioOpen(true);setStudioStep(0);
                }}><Plus size={16}/><span>{t.roomCreate}</span></button>
              </div>
              {dbIdeas.filter(idea=>idea.symbol===activeRoom).length
                ? <div className="vcom-live-threads">
                    {dbIdeas.filter(idea=>idea.symbol===activeRoom).map(idea=><button type="button" className="vcom-live-thread" key={idea.id} onClick={()=>openIdea(idea)}>
                      <span className="vcom-live-thread-mark"><MessageCircle size={19}/></span>
                      <span className="vcom-live-thread-body"><small>{idea.symbol} · {idea.timeframe} · {idea.author}</small>
                        <strong>{idea.title[language]}</strong><span>{idea.thesis[language]}</span></span>
                      <span className="vcom-live-thread-action">{t.discuss}<ArrowUpRight size={15}/></span>
                    </button>)}
                  </div>
                : <div className="vcom-room-empty"><MessageCircle size={23}/><p>{t.roomEmpty}</p></div>}
            </section>
          </section>}
        </main>
        <aside className="vcom-right">
          <div className="vcom-right-sticky">
            <div className="vcom-research-card"><small>{t.rightEyebrow}</small><div className="vcom-research-symbol"><Network size={26}/></div><h3>{t.rightTitle}</h3><p>{t.rightInfo}</p><div className="vcom-feature-lines">
              {[t.rightFeature1,t.rightFeature2,t.rightFeature3].map(item=><div key={item}><ShieldCheck size={14}/>{item}<span>{t.future}</span></div>)}
            </div></div>
            <div className="vcom-practice-panel">
              <div className="vcom-practice-head"><Flame size={17}/><span>{t.practiceEyebrow}</span></div>
              <h3>{t.practiceTitle}</h3><p>{t.practiceSubtitle}</p>
              {([
                ["risk",t.practiceRisk,t.practiceRiskInfo],
                ["breakout",t.practiceBreakout,t.practiceBreakoutInfo],
                ["validation",t.practiceChallenge,t.practiceChallengeInfo],
              ] as [CommunityResearchTag,string,string][]).map(([tag,title,detail],i)=>
                <button type="button" key={tag} className="vcom-practice-task" data-tag={tag} onClick={()=>startPractice(tag)}>
                  <span className="vcom-practice-index">0{i+1}</span>
                  <span><strong>{title}</strong><small>{detail}</small></span>
                  <ArrowUpRight size={15}/>
                </button>)}
            </div>
            <div className="vcom-sidebar-footer"><span>VETO / COMMUNITY</span><p>{t.sessionOnly}</p></div>
          </div>
        </aside>
      </div>
      <footer className="vcom-footer"><div><img src="/veto-mark.svg" alt="" width="25" height="25"/><strong>VETO</strong><span>COMMUNITY</span></div><p>{t.legal}</p><Link to="/veto-charts">{t.charts}<ArrowUpRight size={14}/></Link></footer>
    </div>
    {studioOpen&&<div className="vcom-modal-backdrop" onMouseDown={event=>{
      if(event.target===event.currentTarget){setStudioOpen(false);setStudioStep(0);}
    }}><section role="dialog" aria-modal="true" aria-labelledby="vcom-studio-title" className="vcom-modal vcom-studio">
      <div className="vcom-modal-head"><span>{t.studio}</span><button type="button" aria-label={t.close} onClick={()=>{
        setStudioOpen(false);setStudioStep(0);setNotice("");
      }}><X size={19}/></button></div>
      <div className="vcom-modal-content">
        <h2 id="vcom-studio-title" tabIndex={-1}>{t.studioTitle}</h2>
        <p>{t.studioText}</p>
        <nav className="vcom-studio-steps" aria-label={t.studio}>
          {([t.studioStepMarket,t.studioStepEvidence,t.studioStepReview] as string[]).map((label,index)=>
            <button type="button" key={label} aria-current={studioStep===index?"step":undefined}
              onClick={()=>{setStudioStep(index as 0|1|2);setNotice("");}}>
              <span>{index+1}</span><span>{label}</span>
            </button>)}
        </nav>
        {!community.user&&<div className="vcom-studio-auth">
          <span><LockKeyhole size={14}/>{t.signInRequired}</span>
          <Link className="vcom-auth-prompt" to="/login">{t.signInPrompt}<ArrowUpRight size={15}/></Link>
        </div>}
        <p className="vcom-studio-draft"><ShieldCheck size={14}/>{t.studioDraft}</p>
        {studioStep===0&&<div className="vcom-studio-pane">
          <label>{t.title}<input maxLength={140} value={form.title}
            onChange={e=>setForm({...form,title:e.target.value})} placeholder={t.titlePlaceholder}/></label>
          <div className="vcom-form-grid">
            <label>{t.symbol}<select value={form.symbol} onChange={e=>setForm({...form,symbol:e.target.value})}>
              {Array.from(new Set(["BTC","ETH","SOL",form.symbol])).map(x=><option key={x}>{x}</option>)}
            </select></label>
            <label>{t.horizon}<select value={form.timeframe}
              onChange={e=>setForm({...form,timeframe:e.target.value as CommunityTimeframe})}>
              {(["15m","1h","4h","1d"] as CommunityTimeframe[]).map(x=><option value={x} key={x}>{x.toUpperCase()}</option>)}
            </select></label>
          </div>
          <div className="vcom-form-direction"><span>{t.direction}</span>
            <div>{(["long","short","neutral"] as const).map(d=>
              <button type="button" key={d} aria-pressed={form.direction===d} onClick={()=>setForm({...form,direction:d})}>
                {d==="long"?t.bullish:d==="short"?t.bearish:t.neutral}
              </button>)}</div>
          </div>
          <div className="vcom-studio-tags">
            <div className="vcom-studio-tags-top"><strong><Tag size={15}/>{t.tagTitle}</strong><small>{form.researchTags.length} / {MAX_COMMUNITY_TAGS}</small></div>
            <p>{t.tagHint}</p>
            <div className="vcom-studio-tag-options">
              {COMMUNITY_RESEARCH_TAGS.map(item=><button type="button" key={item.id}
                data-tag={item.id} aria-pressed={form.researchTags.includes(item.id)}
                disabled={form.researchTags.length>=MAX_COMMUNITY_TAGS&&!form.researchTags.includes(item.id)}
                onClick={()=>toggleStudioTag(item.id)}>
                <span className="vcom-pill-spark" aria-hidden="true"/>{item[language]}
                {form.researchTags.includes(item.id)&&<Check size={13}/>}
              </button>)}
            </div>
          </div>
        </div>}
        {studioStep===1&&<div className="vcom-studio-pane">
          <label>{t.thesis}<textarea rows={5} maxLength={4000} value={form.thesis}
            onChange={e=>setForm({...form,thesis:e.target.value})} placeholder={t.thesisPlaceholder}/></label>
          <label>{t.risk}<textarea rows={3} maxLength={2000} value={form.risk}
            onChange={e=>setForm({...form,risk:e.target.value})} placeholder={t.riskPlaceholder}/></label>
          <div className="vcom-chart-editor">
            <div className="vcom-chart-editor-top"><strong><ImageIcon size={15}/>{t.chartAttach}</strong>
              {chartDraft&&<button type="button" onClick={removeChart}><X size={14}/>{t.chartRemove}</button>}</div>
            <p>{t.chartAttachHelp}</p>
            {chartDraft
              ? <figure className="vcom-chart-draft-preview"><img src={chartDraft.dataUrl} alt={t.chartAttach}/>
                <figcaption>{chartDraft.sourceType==="charts_capture"?t.chartSourceCapture:t.chartSourceLocal}
                  · {chartDraft.symbol} / {chartDraft.timeframe.toUpperCase()} · {t.unverified}</figcaption>
              </figure>
              :<label className="vcom-chart-file"><ImageIcon size={18}/>{t.chartChoose}
                <input type="file" accept="image/png,image/jpeg,image/webp"
                  disabled={busy} onChange={e=>{void selectImage(e.target.files?.[0]??null);e.target.value="";}}/>
              </label>}
            <small>{t.chartPrivate} {t.chartNoProof}</small>
          </div>
        </div>}
        {studioStep===2&&<div className="vcom-studio-review">
          <div className="vcom-eyebrow">{t.studioPreviewLabel}</div>
          <div className="vcom-studio-review-meta"><span>{form.symbol} · {form.timeframe.toUpperCase()}</span>
            <DirectionTag direction={form.direction} labels={t}/></div>
          <h3>{form.title.trim()||t.studioNotFilled}</h3>
          {form.researchTags.length>0&&<div className="vcom-idea-tags">
            {form.researchTags.map(tag=><span key={tag} data-tag={tag} className="vcom-research-tag">
              <span className="vcom-pill-spark" aria-hidden="true"/>{researchTagName(tag,language)}
            </span>)}
          </div>}
          <div><small>{t.premise}</small><p>{form.thesis.trim()||t.studioNotFilled}</p></div>
          <div><small>{t.invalidation}</small><p>{form.risk.trim()||t.studioNotFilled}</p></div>
          <div className="vcom-studio-readiness">
            <div className="vcom-studio-readiness-heading">
              <strong>{t.studioReadiness}</strong>
              <span aria-label={t.studioReadiness}>{studioChecks.filter(check=>check.ok).length} / 3</span>
            </div>
            <div className="vcom-studio-progress" aria-hidden="true"><span style={{width:`${studioChecks.filter(check=>check.ok).length/3*100}%`}}/></div>
            <ul>{studioChecks.map(check=><li key={check.label} className={check.ok?"done":"pending"}>
              {check.ok?<Check size={15}/>:<CircleHelp size={15}/>}<span>{check.label}</span>
            </li>)}</ul>
          </div>
          {chartDraft&&<figure className="vcom-chart-draft-preview vcom-review-image">
            <img src={chartDraft.dataUrl} alt={t.chartAttach}/>
            <figcaption>{chartDraft.sourceType==="charts_capture"?t.chartSourceCapture:t.chartSourceLocal}
              · {t.unverified}</figcaption>
          </figure>}
          <p className="vcom-studio-review-warning"><ShieldAlert size={15}/>{t.studioReviewWarning}</p>
        </div>}
        {notice&&<div role="status" className="vcom-inline-note">{notice}</div>}
        <div className="vcom-studio-actions">
          {studioStep>0&&<button type="button" className="vcom-secondary"
            onClick={()=>{setStudioStep(studioStep===2?1:0);setNotice("");}}>
            <ArrowLeft size={16}/>{t.studioBack}
          </button>}
          {studioStep<2?<button type="button" className="vcom-primary"
            onClick={()=>{setStudioStep(studioStep===0?1:2);setNotice("");}}>
            {t.studioNext}<ArrowRight size={16}/>
          </button>:community.user?<button className="vcom-primary vcom-form-submit"
            disabled={busy||!studioReady} type="button" onClick={()=>void submitIdea()}>
            <Plus size={17}/>{busy?t.waiting:t.publishPreview}
          </button>:<Link className="vcom-primary vcom-form-submit" to="/login">
            <LockKeyhole size={16}/>{t.signInPrompt}<ArrowUpRight size={14}/>
          </Link>}
        </div>
      </div>
    </section></div>}
    {selected&&<div className="vcom-modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)closeIdea();}}><section role="dialog" aria-modal="true" aria-labelledby="vcom-idea-title" className="vcom-modal vcom-detail">
      <div className="vcom-modal-head"><span>VETO / {t.details}</span><div className="vcom-detail-head-actions">{!selected.sample&&<button type="button" aria-label={t.share} onClick={()=>void copyIdeaLink()}><Copy size={17}/></button>}<button type="button" aria-label={t.close} onClick={closeIdea}><X size={19}/></button></div></div>
      <div className="vcom-modal-content"><div className="vcom-detail-meta"><span>{selected.symbol} / USD</span><DirectionTag direction={selected.direction} labels={t}/><span>{selected.timeframe}</span></div>
        <h2 id="vcom-idea-title">{selected.title[language]}</h2><p className="vcom-detail-author">{selected.author} · {selected.sample?t.example:t.published}{!selected.sample&&" · "+new Date(selected.published).toLocaleString(ru?"ru-RU":"en-US")}</p>
        {selected.researchTags.length>0&&<div className="vcom-idea-tags vcom-detail-tags">
          {selected.researchTags.map(tag=><span key={tag} data-tag={tag} className="vcom-research-tag"><span className="vcom-pill-spark" aria-hidden="true"/>{researchTagName(tag,language)}</span>)}
        </div>}
        {selected.sample
          ?<IdeaChart symbol={selected.symbol} label={t.chartNote} ru={ru}/>
          :community.snapshots[selected.id]
            ?<figure className="vcom-snapshot-detail">
              <img src={community.snapshots[selected.id]!.signedUrl} alt={t.chartAttach}/>
              <figcaption><ImageIcon size={14}/>{community.snapshots[selected.id]!.sourceType==="charts_capture"?t.chartSourceCapture:t.chartSourceLocal}
                · {t.chartCapturedAt} {new Date(community.snapshots[selected.id]!.capturedAt).toLocaleString(ru?"ru-RU":"en-US")}
                <span>{t.chartNoProof}</span></figcaption>
            </figure>
            :<div className="vcom-chart-missing"><ChartCandlestick size={19}/>{t.noChart}</div>}
          {!selected.sample&&selected.mine&&pendingSnapshotIdeaId===selected.id&&chartDraft&&!community.snapshots[selected.id]&&
            <button className="vcom-secondary vcom-snapshot-retry" type="button" disabled={busy}
              onClick={()=>void retryChartAttachment()}><ImageIcon size={15}/>{t.chartRetry}</button>}
        <div className="vcom-proof-points"><div><small>{t.premise}</small><p>{selected.thesis[language]}</p></div><div><small>{t.invalidation}</small><p>{selected.invalidation[language]}</p></div><div><small>{t.proof}</small><p>{t.noProof}</p></div></div>
        <div className="vcom-discussion"><h3>{challenge?t.challenge:t.discuss}</h3>{challenge&&<p className="vcom-challenge-prompt">{t.challengePrompt}</p>}
          {displayedComments.length===0
            ?<p className="vcom-empty-comments">{t.commentsEmpty}</p>
            :<div className="vcom-thread-list" aria-label={t.discussionThread}>
              {rootComments.map((comment,i)=><div className="vcom-thread" key={comment.id||i}>
                {commentNode(comment)}
                {repliesTo(comment.id).length>0&&<div className="vcom-thread-children">
                  {repliesTo(comment.id).map(reply=>commentNode(reply,true))}
                </div>}
              </div>)}
            </div>}
          {replyTarget&&<div className="vcom-reply-target">
            <MessageCircle size={15}/><span>{t.replyTo} <strong>{replyTarget.name}</strong></span>
            <button type="button" onClick={()=>setReplyTarget(null)} aria-label={t.cancelReply}><X size={15}/></button>
          </div>}
          <label htmlFor="vcom-comment">{t.response}</label><textarea id="vcom-comment" value={discussionDraft} onChange={e=>setDiscussionDraft(e.target.value)} rows={3} placeholder={t.responsePlaceholder}/>
          <button type="button" className="vcom-primary" disabled={busy||discussionDraft.trim().length<3} onClick={()=>void addComment()}><Send size={15}/>{busy?t.waiting:selected.sample?t.sendPreview:t.send}</button>
        </div>
        {!selected.sample&&<div className="vcom-report-area"><button type="button" onClick={()=>setReportOpen(!reportOpen)}><ShieldAlert size={15}/>{t.report}</button>{reportOpen&&<div><textarea rows={3} value={reportText} onChange={e=>setReportText(e.target.value)} placeholder={t.reportReason}/><button className="vcom-secondary" type="button" disabled={busy||reportText.trim().length<15} onClick={()=>void submitReport()}>{busy?t.waiting:t.report}</button></div>}</div>}
        {notice&&<p className="vcom-notice" role="status">{notice}</p>}
        <p className="vcom-detail-disclaimer">{t.detailNote} {selected.sample?t.previewText:""}</p>
      </div></section></div>}
    {profileOpen&&<div className="vcom-modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)setProfileOpen(false);}}><section role="dialog" aria-modal="true" aria-labelledby="vcom-profile-title" className="vcom-modal vcom-profile">
      <div className="vcom-modal-head"><span>VETO / {t.profileKicker}</span><button type="button" aria-label={t.close} onClick={()=>setProfileOpen(false)}><X size={19}/></button></div>
      <div className="vcom-modal-content"><div className="vcom-profile-avatar"><UserRound size={30}/></div><h2 id="vcom-profile-title">{profileAuthor||t.profileTitle}</h2><p>{t.profileText}</p>{!profileAuthor&&community.user&&<div className="vcom-profile-edit"><label>{t.profileName}<input maxLength={48} value={profileDraft} onChange={e=>setProfileDraft(e.target.value)}/></label><label>{t.profileBio}<textarea rows={3} maxLength={300} value={profileBio} onChange={e=>setProfileBio(e.target.value)}/></label><button className="vcom-primary" disabled={busy||profileDraft.trim().length<2} type="button" onClick={()=>void saveProfile()}>{busy?t.waiting:t.profileSave}</button></div>}{profileAuthorId&&profileAuthorId!==community.user?.id&&<button type="button" disabled={busy} className="vcom-secondary vcom-follow" onClick={()=>void changeFollow()}><Users size={15}/>{community.follows.includes(profileAuthorId)?t.following:t.follow}</button>}<div className="vcom-profile-list"><strong>{profileAuthor?t.feedTitle:t.mine}</strong>
        {profileIdeas.length===0?<p>{t.myIdeasEmpty}</p>:profileIdeas.map(idea=><button type="button" key={idea.id} onClick={()=>{setProfileOpen(false);openIdea(idea);}}>{idea.title[language]}<ArrowUpRight size={15}/></button>)}
        </div>{notice&&<p className="vcom-notice" role="status">{notice}</p>}</div>
    </section></div>}
  </div>;
}
