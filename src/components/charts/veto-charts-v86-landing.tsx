import {useEffect,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {useI18n} from "@/lib/i18n";
import {Link} from "@tanstack/react-router";
import {
  Activity,ArrowRight,ArrowUpRight,Bookmark,Check,ChartCandlestick,
  Clock3,Database,Globe2,Layers3,LockKeyhole,ShieldCheck,BookOpen,Bot,Users,CreditCard,
} from "lucide-react";
import "./veto-charts-v86-landing.css";
import {VetoV87MotionChart} from "./veto-charts-v87-motion-chart";
import "./veto-charts-v88-brand.css";
import "./veto-charts-v91-intelligence-brand.css";
import "./veto-charts-v92-cinematic.css";
import "./veto-charts-v93-chart-first.css";
import "./veto-charts-v106-landing-rebuild.css";
import "./veto-charts-v107-research-motion.css";
import "./veto-charts-v108-intelligence-ui.css";
import "./veto-charts-v109-cinematic-research.css";
import "./veto-charts-v171-ecosystem.css";

const content={
  ru:{
    logIn:"Войти",signUp:"Регистрация",terminal:"Открыть терминал",
    navOverview:"Возможности",navMethod:"Как это работает",
    access:"ДОСТУПЕН ПУБЛИЧНЫЙ ПРОСМОТР ГРАФИКОВ",
    kicker:"VETO CHARTS / MARGARYAN LABS",
    lead:"РЫНОК НЕ ОБЯЗАН БЫТЬ ПОНЯТНЫМ.",
    leadAccent:"АНАЛИЗ ОБЯЗАН.",
    intro:"VETO соединяет график, структуру рынка, доказательства и проверяемые сценарии. Не угадывай следующее движение — исследуй то, что известно.",
    explore:"Открыть графики",create:"Создать аккаунт",
    authNote:"Вход по email с одноразовым кодом. После подтверждения откроется ваш личный кабинет.",
    observed:"ЗАКРЫТЫЕ СВЕЧИ / ИЛЛЮСТРАЦИЯ ИНТЕРФЕЙСА",
    visual:"Схематичное изображение, не актуальные котировки.",
    data:"Подтверждение источника",layers:"Слои анализа",memory:"Исторический контекст",
    sectionKicker:"ONE RESEARCH WORKSPACE",sectionTitle:"Не ещё один график. Инструмент исследования.",
    sectionText:"Инструменты аналитики уже работают внутри терминала. Начните без регистрации, а аккаунт используйте для персональных настроек после подтверждения почты.",
    f1:"Рыночные данные",f1body:"Каталог рынков Hyperliquid, исторические свечи и статусы загрузки. Никаких выдуманных цен при недоступном источнике.",
    f2:"Структура и уровни",f2body:"Рыночная структура, зоны и объяснения наблюдаемых объектов прямо на графике.",
    f3:"Режим исследования",f3body:"Просматривай прошлые свечи и проверяй, какие уровни действительно были известны на тот момент.",
    f4:"Собственные линии",f4body:"Строй уровни и трендовые линии, отменяй изменения и храни рисунки локально.",
    f5:"Персональное пространство",f5body:"Избранные рынки и добровольная облачная копия настроек после входа в аккаунт.",
    f6:"Ответственный анализ",f6body:"Информация для исследований, не исполнение сделок и не гарантия доходности.",
    stepsTitle:"Начать просто",step1:"Открой график",step1b:"Без обязательной регистрации.",step2:"Проверь данные",step2b:"Исследуй свечи, уровни и объяснения.",step3:"Сохрани свою работу",step3b:"Подтверди email и открой личный кабинет.",
    finalKicker:"НЕ СИГНАЛ. ДОКАЗАТЕЛЬСТВО.",finalHead:"Войди в рынок подготовленным.",
    finalBody:"VETO Charts — публичный аналитический инструмент. Обучающие исследования не заменяют самостоятельную оценку риска.",
    privacy:"Приватность",terms:"Условия",risk:"Риски",support:"Поддержка",
    beta:"EMAIL ACCESS · LIMITED BETA",
  },
  en:{
    logIn:"Sign in",signUp:"Create account",terminal:"Open terminal",
    navOverview:"Capabilities",navMethod:"How it works",
    access:"PUBLIC CHART VIEWING IS OPEN",
    kicker:"VETO CHARTS / MARGARYAN LABS",
    lead:"THE MARKET OWES NO CLARITY.",
    leadAccent:"YOUR ANALYSIS DOES.",
    intro:"One research workspace for candles, market structure, evidence and conditional scenarios. Do not guess the next move. Verify what is known.",
    explore:"Open charts",create:"Create account",
    authNote:"Sign in using a one-time email code. Your personal dashboard opens after verification.",
    observed:"CLOSED CANDLES / INTERFACE ILLUSTRATION",
    visual:"Schematic visual, not a live price feed.",
    data:"Source verification",layers:"Analytical layers",memory:"Historical context",
    sectionKicker:"ONE RESEARCH WORKSPACE",sectionTitle:"Not another chart. A research instrument.",
    sectionText:"These research tools are already available inside the terminal. Start without registration; use an account for personal preferences once your email is confirmed.",
    f1:"Market data",f1body:"Hyperliquid market catalog, observed candles and honest feed status. No invented prices when a source is unavailable.",
    f2:"Structure and levels",f2body:"Market structure, evidence zones and explanations of observed chart objects.",
    f3:"Research mode",f3body:"Inspect past candles and verify which levels were actually knowable at that point.",
    f4:"Manual drawings",f4body:"Mark levels and trend lines, undo edits and keep drawings on your device.",
    f5:"Personal workspace",f5body:"Saved markets and optional cloud preferences once you have signed in.",
    f6:"Responsible research",f6body:"Information for research, not execution or promised returns.",
    stepsTitle:"Start in three steps",step1:"Open charts",step1b:"No required registration.",step2:"Verify evidence",step2b:"Explore candles, levels and explanations.",step3:"Keep your workspace",step3b:"Confirm your email to access your dashboard.",
    finalKicker:"NOT A SIGNAL. EVIDENCE.",finalHead:"Go to market with evidence.",
    finalBody:"VETO Charts is a public research tool. Educational analytics do not replace your own risk assessment.",
    privacy:"Privacy",terms:"Terms",risk:"Risk",support:"Support",
    beta:"EMAIL ACCESS · LIMITED BETA",
  }
} as const;

export function VetoChartsLanding(){
 const existingUserOnly=import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_ONLY"]==="true"||
   import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_QA"]==="true";
 const memberLink=(signedIn:boolean)=>signedIn?"/account":existingUserOnly?"/login":"/register";
  const {locale,setLocale}=useI18n();
  const ru=locale==="ru";
  const [showAllFeatures,setShowAllFeatures]=useState(false);
  const [activeMethod,setActiveMethod]=useState(0);
  const [signedIn,setSignedIn]=useState(false);
  useEffect(()=>{
    const auth=vetoChartsSupabase();
    if(!auth)return;
    let live=true;
    void auth.auth.getUser().then(({data,error})=>{
      if(live)setSignedIn(!!data.user&&!error);
    }).catch(()=>{if(live)setSignedIn(false);});
    const {data:{subscription}}=auth.auth.onAuthStateChange((_event,session)=>{
      if(live)setSignedIn(!!session?.user);
    });
    return()=>{live=false;subscription.unsubscribe();};
  },[]);
  const t=ru?content.ru:content.en;
  const cards=[
    {title:t.f1,description:t.f1body,Icon:Database,number:"01"},
    {title:t.f2,description:t.f2body,Icon:Layers3,number:"02"},
    {title:t.f3,description:t.f3body,Icon:Clock3,number:"03"},
    {title:t.f4,description:t.f4body,Icon:ChartCandlestick,number:"04"},
    {title:t.f5,description:t.f5body,Icon:Bookmark,number:"05"},
    {title:t.f6,description:t.f6body,Icon:ShieldCheck,number:"06"},
  ];
  const walkthrough=[
    {
      code:"SOURCE",head:ru?"Свеча и источник":"Candle and source",
      short:ru?"Сначала данные, затем интерпретация":"Data before interpretation",
      detail:ru
        ?"Терминал запрашивает историю Hyperliquid и показывает закрытые свечи, выбранный рынок и таймфрейм. Если источник недоступен, нельзя подменять его красивой выдуманной ценой."
        :"The terminal requests Hyperliquid history and shows closed candles, market and timeframe. An unavailable source must never be replaced by attractive invented prices.",
      proof:ru?"Что проверить: статус данных и границу последней закрытой свечи.":"Inspect: source status and the latest closed-candle boundary.",
      limit:ru?"Что неизвестно: следующая цена и направление будущего движения.":"Unknown: the next price and future direction.",
    },
    {
      code:"STRUCTURE",head:ru?"Структура и доказательство":"Structure and evidence",
      short:ru?"Откуда взялся уровень?":"Where did this level come from?",
      detail:ru
        ?"AutoCharts привязывает рыночные объекты к опорным свечам. Для объяснения уровня важны его тип, момент появления и исходные наблюдения — не просто цветная линия."
        :"AutoCharts ties observed objects to anchor candles. A defensible level needs its type, known-at time and originating observations, not just a colored line.",
      proof:ru?"Что проверить: опорные свечи и момент подтверждения.":"Inspect: anchor candles and when confirmation became available.",
      limit:ru?"Что неизвестно: выдержит ли уровень следующее касание.":"Unknown: whether the level will hold on the next test.",
    },
    {
      code:"CONDITIONAL",head:ru?"Сценарий и отмена":"Condition and invalidation",
      short:ru?"Проверяй гипотезу, не угадывай результат":"Test the hypothesis, don't predict outcomes",
      detail:ru
        ?"Сценарий описывает условия наблюдения и отмены гипотезы. При просмотре истории VETO отделяет известное на тот момент от последующих событий."
        :"A scenario expresses observed conditions and invalidation. During history review VETO separates what was known then from subsequent events.",
      proof:ru?"Что проверить: подтверждение, отмену и доказательства.":"Inspect: confirmation, invalidation and evidence.",
      limit:ru?"Чего это не даёт: гарантии прибыли или готового сигнала BUY/SELL.":"It does not promise financial results or provide a BUY/SELL signal.",
    },
  ];
  const method=walkthrough[activeMethod]??walkthrough[0]!;
  return <div className="vc86-landing vc92-cinematic" data-v86-landing="true" data-v92-release="cinematic-rebuild" data-v93-experience="chart-first" data-v106-landing="editorial-rebuild">
    <header className="vc86-header">
      <Link to="/" className="vc86-brand" aria-label="VETO Charts home">
        <img src="/veto-mark.svg" width={34} height={34} alt=""/>
        <span><strong>VETO</strong><small>CHARTS</small></span>
      </Link>
      <nav className="vc86-nav" aria-label={ru?"Основная навигация VETO Charts":"VETO Charts main navigation"}>
        <Link to="/veto-charts"><ChartCandlestick size={15}/>{ru?"Графики":"Charts"}</Link>
        <Link to="/eye-lite"><Globe2 size={15}/>Eye Lite</Link>
        <a href="/account?view=bots"><Bot size={15}/>Paper Bot</a>
        <Link to="/academy"><BookOpen size={15}/>{ru?"Академия":"Academy"}</Link>
        <Link to="/community"><Users size={15}/>{ru?"Сообщество":"Community"}</Link>
        <Link to="/pricing"><CreditCard size={15}/>{ru?"Тарифы":"Pricing"}</Link>
      </nav>
      <div className="vc86-head-actions">
        <Link to="/eye-lite" className="vc86-eye-lite-link" aria-label={ru?"Открыть VETO Eye Lite":"Open VETO Eye Lite"}><Globe2 size={15} aria-hidden="true"/><span>Eye Lite</span></Link>
        <button type="button" className="vc86-lang" onClick={()=>setLocale(ru?"en":"ru")}
          aria-label={ru?"Switch to English":"Переключить на русский"}><Globe2 size={15}/>{ru?"RU":"EN"}</button>
        <Link to={signedIn?"/account":"/login"} className="vc86-signin">{signedIn?(ru?"Кабинет":"Dashboard"):t.logIn}</Link>
        <Link to={memberLink(signedIn)} className="vc86-head-cta">{signedIn?(ru?"Мой профиль":"My account"):existingUserOnly?t.logIn:t.signUp}<ArrowUpRight size={15}/></Link>
      </div>
    </header>
    <nav className="vc156-mobile-nav" aria-label={ru?"Разделы VETO Charts":"VETO Charts sections"}>
      <Link to="/veto-charts"><ChartCandlestick size={14}/>{ru?"Графики":"Charts"}</Link>
      <Link to="/eye-lite"><Globe2 size={14}/>Eye Lite</Link>
      <a href="/account?view=bots"><Bot size={14}/>Paper Bot</a>
      <Link to="/academy"><BookOpen size={14}/>{ru?"Академия":"Academy"}</Link>
      <Link to="/community"><Users size={14}/>{ru?"Сообщество":"Community"}</Link>
      <Link to="/pricing"><CreditCard size={14}/>{ru?"Тарифы":"Pricing"}</Link>
    </nav>
    <main>
      <section className="vc86-hero vc92-hero" aria-labelledby="vc86-main-heading">
        <div className="vc92-scene" aria-hidden="true">
          <span className="vc92-orbital vc92-orbital-a"/>
          <span className="vc92-orbital vc92-orbital-b"/>
          <span className="vc92-orbital vc92-orbital-c"/>
          <span className="vc92-scene-line"/>
          <span className="vc92-scene-cross">+</span>
        </div>
        <div className="vc86-hero-copy vc92-hero-copy">
          <div className="vc92-release-rail">
            <span className="vc92-beacon" aria-hidden="true"/>
            <span>VETO / MARKET INTELLIGENCE</span>
            <b>RESEARCH · EVIDENCE FIRST</b>
          </div>
          <div className="vc88-brand-symbol vc92-wordmark" aria-label="VETO">
            VET<span>O</span><small>CHARTS <i/> ANALYTICAL TERMINAL</small>
          </div>
          <div className="vc86-kicker"><span className="vc86-live-dot"/>{t.kicker}</div>
          <h1 id="vc86-main-heading"><span>{t.lead}</span><em>{t.leadAccent}</em></h1>
          <p className="vc86-intro">{t.intro}</p>
          <div className="vc86-actions vc92-actions">
            <Link to="/veto-charts" className="vc86-cta-primary">
              {t.explore}<ArrowUpRight size={20}/>
            </Link>
            <Link to={memberLink(signedIn)} className="vc86-cta-secondary">
              {signedIn?(ru?"Личный кабинет":"Dashboard"):existingUserOnly?t.logIn:t.create}<ArrowRight size={18}/>
            </Link>
          </div>
          <div className="vc92-hero-evidence vc106-hero-evidence" aria-label={ru?"Этапы аналитики":"Research steps"}>
            <span><b>01</b>{ru?"НАБЛЮДАЙ":"OBSERVE"}</span>
            <span><b>02</b>{ru?"ПРОВЕРЯЙ":"VERIFY"}</span>
            <span><b>03</b>{ru?"ОБЪЯСНЯЙ":"EXPLAIN"}</span>
          </div>
          <div className="vc86-email-note"><LockKeyhole size={16}/><span>{existingUserOnly?(ru?"Регистрация новых аккаунтов пока закрыта. Уже зарегистрированные пользователи могут войти по email-коду.":"New registrations are temporarily closed. Existing members can sign in with an email code."):t.authNote}</span></div>
        </div>
        <div className="vc92-visual-shell vc106-visual-shell">
          <div className="vc92-visual-topline">
            <span><i aria-hidden="true"/>{ru?"ИНТЕРАКТИВНАЯ ВИТРИНА":"INTERACTIVE SHOWCASE"}</span>
            <strong>CHARTS / INTERACTIVE EVIDENCE</strong>
          </div>
          <VetoV87MotionChart ru={ru}/>
          <div className="vc92-visual-footer">
            <span>VETO // RESEARCH PREVIEW</span>
            <span>{ru?"ДЕМО-ДАННЫЕ · НЕ КОТИРОВКИ":"ILLUSTRATIVE DATA · NOT LIVE QUOTES"}</span>
          </div>
        </div>
      </section>
      <div className="vc86-pillar-band">
        <span><ShieldCheck size={16}/>{t.data}</span>
        <span><Layers3 size={16}/>{t.layers}</span>
        <span><Clock3 size={16}/>{t.memory}</span>
      </div>

      <section id="ecosystem" className="vc171-ecosystem" aria-labelledby="vc171-ecosystem-heading" data-vc171-ecosystem="true">
        <div className="vc171-ecosystem-heading">
          <div className="vc171-eyebrow"><span aria-hidden="true" className="vc171-orbit-dot"/> VETO / CONNECTED RESEARCH WORKSPACE <span className="vc171-heading-index">02 / 06</span></div>
          <div className="vc171-heading-row">
            <div>
              <h2 id="vc171-ecosystem-heading">{ru?"Не пять отдельных страниц.":"Not five separate pages."}<em>{ru?"Одна система.":"One workflow."}</em></h2>
              <p>{ru?"От наблюдения рынка до проверки гипотезы, виртуальной сделки и собственного вывода. Откройте нужный инструмент — каждый раздел работает самостоятельно.":"From market observation to challenging a hypothesis, forward paper and your own review. Open the tool you need — each product room stands on its own."}</p>
            </div>
            <Link to="/account" className="vc171-my-veto">{ru?"Моё пространство":"My workspace"}<ArrowUpRight size={17} aria-hidden="true"/></Link>
          </div>
        </div>

        <div className="vc171-ecosystem-grid">
          <Link to="/veto-charts" className="vc171-room vc171-room--terminal" aria-label={ru?"Открыть VETO Charts":"Open VETO Charts"}>
            <span className="vc171-room-top"><span className="vc171-room-id">01 / MARKET DESK</span><span className="vc171-room-icon"><ChartCandlestick size={19}/></span></span>
            <div className="vc171-room-copy"><span className="vc171-room-kicker">CHARTS / MARKET STRUCTURE</span><h3>VETO Charts</h3>
              <p>{ru?"Рыночный контекст, структура, сценарии, качество данных и риск — внутри одного терминала.":"Market context, structure, scenarios, source quality and risk — in one terminal."}</p></div>
            <div className="vc171-terminal-diagram" aria-hidden="true">
              <div className="vc171-diagram-header"><span className="vc171-diagram-light"/><span>DECISION SYSTEM</span><i>RESEARCH MODE</i></div>
              <div className="vc171-diagram-steps"><span><b>01</b>OBSERVE</span><i/><span><b>02</b>CHALLENGE</span><i/><span><b>03</b>DECIDE</span></div>
              <div className="vc171-diagram-trace"><span/><span/><span/><span/><span/></div>
              <div className="vc171-diagram-footer"><span>PROOF / NOT PREDICTION</span><ShieldCheck size={16}/></div>
            </div>
            <span className="vc171-room-bottom"><span>{ru?"Открыть терминал":"Explore terminal"}</span><ArrowUpRight size={18}/></span>
          </Link>

          <a href="/account?view=bots" className="vc171-room vc171-room--paper" aria-label={ru?"Открыть Paper Bot":"Open Paper Bot"}>
            <span className="vc171-room-top"><span className="vc171-room-id">02 / FORWARD LAB</span><span className="vc171-room-icon"><Bot size={19}/></span></span>
            <div className="vc171-room-copy"><span className="vc171-room-kicker">PAPER / NEVER LIVE ORDERS</span><h3>Paper Bot</h3>
              <p>{ru?"Серверные виртуальные наблюдения, стратегии, риск-контроль и журнал решений.":"Server-recorded virtual observations, strategies, risk controls and a decision ledger."}</p></div>
            <div className="vc171-paper-flow" aria-hidden="true">
              <span><ShieldCheck size={15}/> RISK GATE</span><span className="vc171-flow-connector"/><span><Bot size={15}/> PAPER</span><span className="vc171-flow-connector"/><span><BookOpen size={15}/> REVIEW</span>
            </div>
            <span className="vc171-room-bottom"><span>{ru?"К Paper-лаборатории":"Explore Paper Lab"}</span><ArrowUpRight size={18}/></span>
          </a>

          <Link to="/eye-lite" className="vc171-room vc171-room--eye" aria-label="Open VETO Eye Lite">
            <span className="vc171-room-top"><span className="vc171-room-id">03 / WORLD CONTEXT</span><span className="vc171-room-icon"><Globe2 size={19}/></span></span>
            <div className="vc171-room-copy"><span className="vc171-room-kicker">OFFICIAL SOURCES</span><h3>Eye Lite</h3>
              <p>{ru?"События мира, ссылки на первоисточники и аккуратный рыночный контекст.":"Global events, source references and carefully qualified market context."}</p></div>
            <div className="vc171-eye-orbit" aria-hidden="true"><span/><span/><Globe2 size={46}/><i/><i/></div>
            <span className="vc171-room-bottom"><span>{ru?"Исследовать события":"Explore context"}</span><ArrowUpRight size={18}/></span>
          </Link>

          <Link to="/academy" className="vc171-room vc171-room--academy" aria-label={ru?"Открыть Академию":"Open Academy"}>
            <span className="vc171-room-top"><span className="vc171-room-id">04 / LEARNING DESK</span><span className="vc171-room-icon"><BookOpen size={19}/></span></span>
            <div className="vc171-room-copy"><span className="vc171-room-kicker">UNDERSTAND BEFORE ACTING</span><h3>Academy</h3>
              <p>{ru?"Книга, уроки и практические лаборатории финансовой грамотности и риска.":"A book, structured lessons and hands-on finance and risk labs."}</p></div>
            <div className="vc171-academy-steps" aria-hidden="true"><span>01 / READ</span><span>02 / LEARN</span><span>03 / TEST</span></div>
            <span className="vc171-room-bottom"><span>{ru?"Открыть Академию":"Enter Academy"}</span><ArrowUpRight size={18}/></span>
          </Link>

          <Link to="/community" className="vc171-room vc171-room--community" aria-label={ru?"Открыть Сообщество":"Open Community"}>
            <span className="vc171-room-top"><span className="vc171-room-id">05 / IDEA NETWORK</span><span className="vc171-room-icon"><Users size={19}/></span></span>
            <div className="vc171-room-copy"><span className="vc171-room-kicker">IDEAS UNDER REVIEW</span><h3>Community</h3>
              <p>{ru?"Гипотезы участников, аргументы, проверка и дискуссии без обещаний прибыли.":"Member hypotheses, evidence, challenges and discussion without profit promises."}</p></div>
            <div className="vc171-community-network" aria-hidden="true"><span>HYPOTHESIS</span><span>EVIDENCE</span><span>CHALLENGE</span></div>
            <span className="vc171-room-bottom"><span>{ru?"В сообщество":"Explore community"}</span><ArrowUpRight size={18}/></span>
          </Link>
        </div>

        <div className="vc171-ecosystem-trust">
          <span><ShieldCheck size={16} aria-hidden="true"/>{ru?"Проверяемые источники":"Verifiable sources"}</span>
          <span><LockKeyhole size={16} aria-hidden="true"/>{ru?"Данные аккаунта отдельно":"Separate account data"}</span>
          <span><BookOpen size={16} aria-hidden="true"/>{ru?"Виртуальная торговля ≠ реальная":"Paper trades ≠ real orders"}</span>
          <Link to="/pricing">{ru?"Сравнить тарифы":"Compare plans"}<ArrowRight size={15}/></Link>
        </div>
      </section>
      <section id="capabilities" className="vc86-section">
        <div className="vc86-section-head">
          <span>{t.sectionKicker}</span>
          <h2>{t.sectionTitle}</h2>
          <p>{t.sectionText}</p>
        </div>
        <div id="vc86-feature-grid" className="vc86-cards" data-expanded={showAllFeatures}>{cards.map(item=>
          <article className="vc86-card" key={item.number}>
            <div className="vc86-card-top"><item.Icon size={22}/><small>{item.number} / VETO</small></div>
            <h3>{item.title}</h3>
            <p>{item.description}</p>
            <div className={`vc106-card-art vc106-card-art-${item.number}`} aria-hidden="true"><span/><i/><b/></div>
          </article>
        )}</div>
        <button type="button" className="vc86-features-toggle" aria-expanded={showAllFeatures}
          aria-controls="vc86-feature-grid" onClick={()=>setShowAllFeatures(v=>!v)}>
          {showAllFeatures
            ?(ru?"Свернуть возможности":"Show fewer features")
            :(ru?"Показать все 6 возможностей":"Explore all 6 capabilities")}
          <ArrowRight size={16}/>
        </button>
      </section>
      <section id="workflow" className="vc106-process" aria-label={ru?"Как VETO связывает данные и выводы":"How VETO links data and evidence"}>
        <div className="vc106-process-head">
          <small>THE EVIDENCE CHAIN / 001</small>
          <h2>{ru?"От свечи к обоснованию.":"From observation to evidence."}</h2>
          <p>{ru
            ?"Каждый этап можно проверить. Сценарии остаются условными: VETO не рисует будущее как свершившийся факт."
            :"Every stage is inspectable. Scenarios remain conditional; VETO does not draw the future as fact."}</p>
        </div>
        <div className="vc106-process-grid">
          {walkthrough.map((item,i)=>
            <button type="button" className="vc106-process-step" key={item.code}
              aria-pressed={activeMethod===i} aria-controls="vc107-method-detail"
              onClick={()=>setActiveMethod(i)}>
              <small>0{i+1} / {item.code}</small>
              <strong>{item.head}</strong><p>{item.short}</p>
              <div className="vc106-process-track" aria-hidden="true"><span/></div>
            </button>
          )}
        </div>
        <div className="vc107-method-detail" id="vc107-method-detail"
          data-v107-method={method.code}>
          <div className="vc107-method-copy" key={method.code}>
            <span>{ru?"ЛОГИКА ИССЛЕДОВАНИЯ":"RESEARCH METHODOLOGY"} / {method.code}</span>
            <h3>{method.head}</h3>
            <p>{method.detail}</p>
          </div>
          <div className="vc107-method-checks">
            <div><Check size={16} aria-hidden="true"/><span>{method.proof}</span></div>
            <div><ShieldCheck size={16} aria-hidden="true"/><span>{method.limit}</span></div>
            <Link to="/veto-charts" className="vc107-method-cta">
              {ru?"Проверить в терминале":"Inspect in terminal"}<ArrowUpRight size={16}/>
            </Link>
          </div>
        </div>
      </section>
      <section className="vc86-final vc106-final">
        <div><small>{t.finalKicker}</small><h2>{t.finalHead}</h2><p>{t.finalBody}</p></div>
        <div className="vc106-final-actions">
          <Link to="/veto-charts" className="vc86-cta-secondary">{t.terminal}<ArrowUpRight size={19}/></Link>
          <Link to={memberLink(signedIn)} className="vc86-cta-primary">{signedIn?(ru?"Мой кабинет":"Dashboard"):existingUserOnly?t.logIn:t.create}<ArrowRight size={19}/></Link>
        </div>
      </section>
    </main>
    <footer className="vc86-footer">
      <div className="vc86-footer-brand"><Activity size={17}/> VETO CHARTS <span>© MARGARYAN LABS</span></div>
      <nav aria-label={ru?"Юридические ссылки":"Legal links"}>
        <Link to="/privacy">{t.privacy}</Link>
        <Link to="/terms">{t.terms}</Link>
        <Link to="/risk-disclosure">{t.risk}</Link>
        <Link to="/support">{t.support}</Link>
      </nav>
      <span className="vc86-beta"><Check size={13}/>{t.beta}</span>
    </footer>
  </div>;
}
