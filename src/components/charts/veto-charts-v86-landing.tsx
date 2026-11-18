import {useEffect,useRef,useState} from "react";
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
import "./veto-charts-v208-visual-polish.css";
import "./veto-charts-v209-landing-command.css";

const content={
  ru:{
    logIn:"Войти",signUp:"Регистрация",terminal:"Открыть терминал",
    navOverview:"Возможности",navMethod:"Как это работает",
    access:"ДОСТУПЕН ПУБЛИЧНЫЙ ПРОСМОТР ГРАФИКОВ",
    kicker:"VETO CHARTS / MARGARYAN LABS",
    lead:"РЫНОК НЕ ОБЯЗАН БЫТЬ ПОНЯТНЫМ.",
    leadAccent:"АНАЛИЗ ОБЯЗАН.",
    intro:"Рыночные данные. Проверяемые гипотезы. Risk Firewall. Paper-журнал. Один путь от наблюдения к решению — без выдуманных сигналов.",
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
    intro:"Observed markets. Testable hypotheses. Risk Firewall. Paper history. One disciplined journey from evidence to decision — without manufactured signals.",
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
  const landingRef=useRef<HTMLDivElement|null>(null);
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
  // Observe once and reveal meaningful sections only when seen. No new
  // animations, layout work, or subscriptions on reduced-motion devices.
  // The default SSR/older-browser state is fully visible and functional.
  useEffect(()=>{
    const host=landingRef.current;
    if(!host||typeof IntersectionObserver==="undefined")return;
    if(typeof window.matchMedia==="function"&&
       window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const panels=Array.from(host.querySelectorAll<HTMLElement>("[data-veto-reveal]"));
    if(!panels.length)return;
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        entry.target.setAttribute("data-veto-visible","true");
        observer.unobserve(entry.target);
      }
    },{rootMargin:"0px 0px -7% 0px",threshold:[0,.08,.18]});
    // Avoid hiding already-visible content after hydration.
    for(const panel of panels){
      const box=panel.getBoundingClientRect();
      if(box.top<window.innerHeight*.95&&box.bottom>0)
        panel.setAttribute("data-veto-visible","true");
      else observer.observe(panel);
    }
    host.setAttribute("data-veto-motion","ready");
    return()=>observer.disconnect();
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
  return <div ref={landingRef} className="vc86-landing vc92-cinematic" data-v86-landing="true" data-v92-release="cinematic-rebuild" data-v93-experience="chart-first" data-v106-landing="editorial-rebuild" data-v208-visual="true" data-v209-visual="true">
    <header className="vc86-header">
      <Link to="/" className="vc86-brand" aria-label="VETO Charts home">
        <img src="/veto-mark.svg" width={34} height={34} alt=""/>
        <span><strong>VETO</strong><small>CHARTS</small></span>
      </Link>
      <div className="vc86-head-actions">
        <Link to="/eye-lite" className="vc86-eye-lite-link" aria-label={ru?"Открыть VETO Eye Lite":"Open VETO Eye Lite"}><Globe2 size={15} aria-hidden="true"/><span>Eye Lite</span></Link>
        <button type="button" className="vc86-lang" onClick={()=>setLocale(ru?"en":"ru")}
          aria-label={ru?"Switch to English":"Переключить на русский"}><Globe2 size={15}/>{ru?"RU":"EN"}</button>
        <Link to={signedIn?"/account":"/login"} className="vc86-signin">{signedIn?(ru?"Кабинет":"Dashboard"):t.logIn}</Link>
        <Link to={memberLink(signedIn)} className="vc86-head-cta">{signedIn?(ru?"Мой профиль":"My account"):existingUserOnly?t.logIn:t.signUp}<ArrowUpRight size={15}/></Link>
      </div>
    </header>
    <nav className="vc156-mobile-nav vc-final-mobile-nav" aria-label={ru?"Основные разделы VETO Charts":"Primary VETO Charts sections"}>
      <Link to="/veto-charts"><ChartCandlestick size={17}/>{ru?"Терминал":"Terminal"}</Link>
      <a href="/account?view=bots"><Bot size={17}/>{ru?"Боты":"Bots"}</a>
      <Link to="/eye-lite"><Globe2 size={17}/>Eye Lite</Link>
      <Link to="/academy"><BookOpen size={17}/>{ru?"Академия":"Academy"}</Link>
      <Link to="/community"><Users size={17}/>{ru?"Сообщество":"Community"}</Link>
      <Link to="/pricing"><CreditCard size={17}/>{ru?"Тарифы":"Pricing"}</Link>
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
      <section id="capabilities" className="vc86-section" data-veto-reveal="capabilities">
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
      <section id="workflow" className="vc106-process" data-veto-reveal="workflow" aria-label={ru?"Как VETO связывает данные и выводы":"How VETO links data and evidence"}>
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
      {/* Final product narrative: live features are links, research states are not fictional live trades. */}
      <section id="veto-decision" className="vc-final-decision" data-veto-reveal="decision" aria-labelledby="vc-final-decision-title">
        <div className="vc-final-decision-copy">
          <span className="vc-final-eyebrow">VETO / DECISION INTELLIGENCE</span>
          <h2 id="vc-final-decision-title">{ru?"Что делать, когда рынок не даёт достаточно доказательств?":"What if the market does not offer enough evidence?"}</h2>
          <p>{ru
            ?"VETO отделяет рыночные наблюдения от торгового решения. Сначала достоверность источника, затем гипотеза и контраргументы, после — риск. Отсутствие подтверждения означает WAIT, а не выдуманную возможность."
            :"VETO separates observations from a trading decision. First verify the source, then test the hypothesis and counterarguments, then assess risk. No confirmation means WAIT, not a manufactured opportunity."}</p>
          <div className="vc-final-chain" aria-label={ru?"Последовательность принятия решения":"Decision review sequence"}>
            <span>01 / {ru?"РЫНОК":"MARKET"}</span><span>02 / {ru?"ГИПОТЕЗА":"THESIS"}</span>
            <span>03 / {ru?"ДОКАЗАТЕЛЬСТВА":"EVIDENCE"}</span><span>04 / {ru?"РИСК":"RISK"}</span>
            <span>05 / {ru?"РЕШЕНИЕ":"DECISION"}</span>
          </div>
          <div className="vc-final-actions">
            <Link to="/veto-charts">{ru?"Открыть Decision / Evidence":"Open Decision / Evidence"}<ArrowUpRight size={17}/></Link>
            <Link to="/risk-check">{ru?"Проверить риск":"Explore risk checks"}<ShieldCheck size={17}/></Link>
          </div>
        </div>
        <div className="vc-final-decision-card">
          <header><span>VETO / DECISION CARD</span><small>{ru?"ОБРАЗЕЦ · НЕ LIVE":"ILLUSTRATION · NOT LIVE"}</small></header>
          <div className="vc-final-wait"><Activity size={22}/><strong>WAIT / NO TRADE</strong></div>
          <p>{ru?"Без подтверждения источника, условий гипотезы и ограничения риска VETO не допускает вход.":"If source, thesis conditions or risk authority are not verified, VETO withholds execution."}</p>
          <div className="vc209-gate-head">
            <small>DECISION GATE · 04 CHECKS</small>
            <b>{ru?"ОТКАЗ В ПРИМЕРЕ":"EXAMPLE: WITHHELD"}</b>
          </div>
          <div className="vc209-gate-line" aria-label={ru?"Четыре этапа проверки торгового решения":"Four decision qualification stages"}>
            <div className="vc209-gate-stage"><small>01 / SOURCE</small><strong>{ru?"Источник":"Source"}</strong><span>{ru?"Проверить данные":"Verify data"}</span></div>
            <div className="vc209-gate-stage"><small>02 / THESIS</small><strong>{ru?"Гипотеза":"Thesis"}</strong><span>{ru?"Проверить аргументы":"Challenge thesis"}</span></div>
            <div className="vc209-gate-stage"><small>03 / TRIGGER</small><strong>{ru?"Подтверждение":"Confirmation"}</strong><span>{ru?"Нужны условия":"Conditions required"}</span></div>
            <div className="vc209-gate-stage"><small>04 / RISK</small><strong>Risk Firewall</strong><span>{ru?"Допуск не выдан":"Not authorized"}</span></div>
          </div>
          <div className="vc209-gate-result"><ShieldCheck size={21} aria-hidden="true"/><span><strong>WAIT / NO TRADE</strong><small>{ru?"Нет допуска — нет исполнения. Иллюстрация логики, не текущий сигнал.":"No admission, no execution. Logic illustration, not a live signal."}</small></span></div>
          <dl>
            <div><dt>{ru?"За гипотезу":"For the thesis"}</dt><dd>{ru?"Требуется проверенный рыночный контекст":"Verified market context required"}</dd></div>
            <div><dt>{ru?"Против":"Counterargument"}</dt><dd>{ru?"Нет доказанного преимущества":"No demonstrated edge"}</dd></div>
            <div><dt>{ru?"Условие подтверждения":"Confirmation"}</dt><dd>{ru?"Источники, закрытая свеча и Risk Firewall":"Sources, closed candle, Risk Firewall"}</dd></div>
            <div><dt>{ru?"Отмена":"Invalidation"}</dt><dd>{ru?"При недостоверных данных — не открывать позицию":"Do not open a position on unreliable data"}</dd></div>
          </dl>
          <footer>{ru?"Это схема логики, не текущий анализ BTC и не сигнал.":"Conceptual decision logic, not current BTC research or a signal."}</footer>
        </div>
      </section>
      <section id="veto-paper-helix" className="vc-final-private" data-veto-reveal="paper-helix" aria-labelledby="vc-final-private-title">
        <div className="vc-final-section-heading">
          <span className="vc-final-eyebrow">DECISION → EXECUTION → REVIEW</span>
          <h2 id="vc-final-private-title">{ru?"Два уровня торговой системы VETO.":"Two layers of the VETO trading system."}</h2>
          <p>{ru?"VETO Bot связывает решение с исполнением и разбором результата. HELIX — отдельный приватный автономный торговый бот с интеллектуальным движком и контролем биржевого исполнения.":"VETO Bot connects decisions to execution and outcome review. HELIX is a distinct private autonomous trading bot with an intelligence engine and exchange execution controls."}</p>
        </div>
        <div className="vc-final-private-grid">
          <article className="vc-final-private-card">
            <span className="vc-final-card-label"><Bot size={17}/> VETO BOT <b>EXECUTION FLOW</b></span>
            <h3>{ru?"От решения — к исполнению и результату.":"From decision to execution and review."}</h3>
            <p>{ru?"Система связывает проверенное решение, режим исполнения, риск-бюджет и журнал результата. Симуляция доступна в существующем боте; реальный режим требует отдельного подтверждённого подключения и допуска.":"VETO connects a qualified decision, execution mode, risk budget and outcome review. Simulation runs in the existing bot; real execution requires verified exchange connection and explicit authorization."}</p>
            <div className="vc209-execution-track" aria-label={ru?"Схема решения, режима исполнения и результата":"Decision, execution mode and outcome workflow"}>
              <div className="vc209-exec-node"><small>01 / DECISION</small><strong>{ru?"Проверить решение":"Qualify decision"}</strong><span>{ru?"Гипотеза и риск":"Thesis and risk"}</span></div>
              <div className="vc209-exec-arrow"><ArrowRight size={16} aria-hidden="true"/></div>
              <div className="vc209-exec-node"><small>02 / EXECUTION</small><strong>{ru?"Выбор режима":"Execution mode"}</strong>
                <div className="vc209-exec-modes">
                  <div><span>SIMULATION</span><small>{ru?"СЕЙЧАС":"CURRENT"}</small></div>
                  <div><span>LIVE TRADING</span><small>{ru?"ПОД ДОПУСКОМ":"GATED"}</small></div>
                </div>
              </div>
              <div className="vc209-exec-arrow"><ArrowRight size={16} aria-hidden="true"/></div>
              <div className="vc209-exec-node"><small>03 / OUTCOME</small><strong>{ru?"Результат и журнал":"Outcome review"}</strong><span>{ru?"Риск, издержки, история":"Risk, costs, history"}</span></div>
            </div>
            <div className="vc209-exec-note"><ShieldCheck size={15} aria-hidden="true"/>{ru?"Текущий бот выполняет симуляцию. LIVE-ордера не активированы.":"Current bot operates in simulation. LIVE orders are not enabled."}</div>
            <div className="vc-final-card-foot"><span>DECISION / EXECUTION / OUTCOME</span><a href="/account?view=bots">{ru?"Открыть ботов":"Open bots"}<ArrowRight size={16}/></a></div>
          </article>
          <article className="vc-final-private-card vc-final-private-card-helix">
            <span className="vc-final-card-label"><Bot size={17}/> HELIX PRIVATE <b>TRADING BOT</b></span>
            <h3>{ru?"HELIX. Торговый бот нового уровня.":"HELIX. Private intelligent trading bot."}</h3>
            <p>{ru?"HELIX проектируется как автономный торговый бот с собственным интеллектом: анализ режима рынка, проверка гипотез, Risk Mandate, расчёт позиции и контролируемое Live-исполнение через подключённые биржи. Реальный режим допускается только после проверки подключения и разрешения владельца.":"HELIX is built as an autonomous trading bot with regime intelligence, hypothesis challenge, Risk Mandate, position sizing and controlled Live execution through connected exchanges. Real-money execution requires verified connections and explicit owner authorization."}</p>
            <div className="vc208-helix-preview">
              <div className="vc208-helix-art" aria-hidden="true">
                <svg viewBox="0 0 230 100" focusable="false" aria-hidden="true">
                  <path className="vc208-strand-a" d="M7 76 C42 76 42 22 80 22 S116 76 154 76 S192 22 223 22"/>
                  <path className="vc208-strand-b" d="M7 22 C42 22 42 76 80 76 S116 22 154 22 S192 76 223 76"/>
                  <path className="vc208-rung" d="M26 63V35 M57 38V60 M80 22V76 M110 59V39 M136 63V35 M154 22V76 M185 40V59 M212 65V33"/>
                </svg>
              </div>
              <div className="vc208-helix-logic" aria-label={ru?"Архитектура HELIX":"HELIX architecture"}>
                <div><small>01 / REGIME</small><span>{ru?"Контекст рынка":"Market context"}</span></div>
                <div><small>02 / CHALLENGE</small><span>{ru?"Проверка гипотез":"Hypothesis review"}</span></div>
                <div><small>03 / MANDATE</small><span>{ru?"Границы риска":"Risk limits"}</span></div>
              </div>
            </div>
            <div className="vc209-helix-pipeline" aria-label={ru?"Архитектура HELIX: интеллект, решение, риск, биржа":"HELIX bot architecture: intelligence, decision, risk and exchange"}>
              <div><small>01 / INTELLIGENCE</small><strong>{ru?"Режим рынка":"Market regime"}</strong></div>
              <div><small>02 / DECISION</small><strong>{ru?"Проверка идеи":"Thesis challenge"}</strong></div>
              <div><small>03 / RISK CONTROL</small><strong>Risk Mandate</strong></div>
              <div><small>04 / LIVE ENGINE</small><strong>{ru?"Контроль ордеров":"Order control"}</strong></div>
            </div>
            <span className="vc208-helix-note">{ru?"HELIX PRIVATE · $149/МЕС. — ПРЕДЛАГАЕМАЯ ЦЕНА · LIVE И ОПЛАТА ПОКА НЕ ВКЛЮЧЕНЫ":"HELIX PRIVATE · $149/MO PROPOSED · LIVE AND BILLING NOT YET ENABLED"}</span>
            <div className="vc-final-card-foot"><span>{ru?"ПРИВАТНЫЙ ТОРГОВЫЙ БОТ · ПРЕВЬЮ":"PRIVATE TRADING BOT · PREVIEW"}</span><a href="/pricing#vc-money-helix-title">{ru?"Подробнее о HELIX":"Discover HELIX"}<ArrowRight size={16}/></a></div>
          </article>
        </div>
      </section>
      <section id="veto-platform" className="vc-final-platform" data-veto-reveal="platform" aria-labelledby="vc-final-platform-title">
        <div className="vc-final-section-heading">
          <span className="vc-final-eyebrow">THE VETO PLATFORM</span>
          <h2 id="vc-final-platform-title">{ru?"Каждый инструмент — часть одного решения.":"Every instrument belongs to the same decision."}</h2>
          <p>{ru?"Выбери направление. Каждая ссылка открывает существующий раздел, а недоступные функции обозначаются в самом продукте.":"Explore a working section. Access restrictions and research-only functions remain explicit within the product."}</p>
        </div>
        <div className="vc-final-platform-grid">
          {[
            {name:"EYE LITE",href:"/eye-lite",caption:ru?"Источники, новости, глобальный контекст":"Sources, headlines, global context",Icon:Globe2},
            {name:"STRATEGY LAB",href:"/account?view=quant",caption:ru?"Проверка гипотез и исследовательский статус":"Hypothesis testing and research status",Icon:Layers3},
            {name:"RISK FIREWALL",href:"/risk-check",caption:ru?"Ограничения капитала и объяснимый отказ":"Capital constraints and explainable refusal",Icon:ShieldCheck},
            {name:"EXCHANGE COMMAND",href:"/account?view=exchange",caption:ru?"Состояния подключений и ограничения доступа":"Connection status and execution boundaries",Icon:Database},
            {name:"JOURNAL / MEMORY",href:"/account?view=journal",caption:ru?"Решения, исполнения и история наблюдений":"Decisions, modeled executions and history",Icon:BookOpen},
            {name:"ACADEMY",href:"/academy",caption:ru?"Обучение и исследования без обещаний прибыли":"Education and research without return promises",Icon:Bookmark},
            {name:"WATCH CENTER",href:"/account?view=watch",caption:ru?"Условия рынков, наблюдения и предупреждения":"Market conditions, monitoring and alerts",Icon:Clock3},
            {name:"COMMUNITY",href:"/community",caption:ru?"Обсуждения, исследовательские примеры и правила":"Discussion, research examples and community rules",Icon:Users},
          ].map(({name,href,caption,Icon})=><a key={name} className="vc-final-platform-link" href={href}>
            <Icon size={21} aria-hidden="true"/><span><strong>{name}</strong><small>{caption}</small></span><ArrowUpRight size={17} aria-hidden="true"/>
          </a>)}
        </div>
        <div className="vc-final-pricing-strip">
          <div><span className="vc-final-eyebrow">ACCESS / PRICING</span><h3>{ru?"Free, Plus, Pro — что доступно именно сейчас?":"Free, Plus, Pro — what is actually available?"}</h3>
            <p>{ru?"Проверяй доступность каждого тарифа перед оплатой. Research и HELIX Private не принимают реальные платежи до отдельного запуска.":"Check each plan's availability before checkout. Research and HELIX Private do not accept payments before separate launch approval."}</p></div>
          <Link to="/pricing">{ru?"Сравнить тарифы":"Compare plans"}<ArrowRight size={18}/></Link>
        </div>
      </section>
      <section className="vc86-final vc106-final" data-veto-reveal="final">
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
