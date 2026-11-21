import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import {useEffect,useRef,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {useI18n} from "@/lib/i18n";
import {Link} from "@tanstack/react-router";
import {
  Activity,ArrowRight,ArrowUpRight,Bookmark,Check,ChartCandlestick,
  Clock3,Database,Globe2,Layers3,LockKeyhole,ShieldCheck,BookOpen,Bot,Users,CreditCard,ScanLine,GitCompare,Route,ClipboardList,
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
import {VetoProductArt} from "./veto-product-art";
import "./veto-landing-editorial.css";

const chartsProductSite=import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true";
const btcDecisionComparison=chartLinkForMarketContext("BTC","4h","changes")??"/veto-charts";

const content={
  ru:{
    logIn:"Войти",signUp:"Регистрация",terminal:"Открыть терминал",
    kicker:"Trading Intelligence & Execution Platform",
    lead:"Пойми рынок.",challenge:"Проверь решение.",
    leadAccent:"Контролируй исполнение.",
    intro:"Анализируйте рынки, проверяйте гипотезы, управляйте риском и измеряйте результат торговых решений.",
    create:"Создать аккаунт",
    sectionKicker:"Профессиональный терминал",sectionTitle:"VETO Charts",
    sectionText:"Инструменты аналитики уже работают внутри терминала. Начните без регистрации, а аккаунт используйте для персональных настроек после подтверждения почты.",
    f1:"Рыночные данные",f1body:"Каталог рынков Hyperliquid, исторические свечи и статусы загрузки. Никаких выдуманных цен при недоступном источнике.",
    f2:"Структура и уровни",f2body:"Рыночная структура, зоны и объяснения наблюдаемых объектов прямо на графике.",
    f3:"Режим исследования",f3body:"Просматривай прошлые свечи и проверяй, какие уровни действительно были известны на тот момент.",
    f4:"Собственные линии",f4body:"Строй уровни и трендовые линии, отменяй изменения и храни рисунки локально.",
    f5:"Персональное пространство",f5body:"Избранные рынки и добровольная облачная копия настроек после входа в аккаунт.",
    f6:"Ответственный анализ",f6body:"Информация для исследований, не исполнение сделок и не гарантия доходности.",
    finalKicker:"НЕ СИГНАЛ. ДОКАЗАТЕЛЬСТВО.",finalHead:"Войди в рынок подготовленным.",
    finalBody:"Откройте терминал или сохраните рабочее пространство в аккаунте.",
    privacy:"Приватность",terms:"Условия",risk:"Риски",support:"Поддержка",
    beta:"EMAIL ACCESS · LIMITED BETA",
  },
  en:{
    logIn:"Sign in",signUp:"Create account",terminal:"Open terminal",
    kicker:"Trading Intelligence & Execution Platform",
    lead:"Understand the market.",challenge:"Challenge the decision.",
    leadAccent:"Control the execution.",
    intro:"Analyze markets, test hypotheses, control risk and measure the outcomes of automated trading strategies.",
    create:"Create account",
    sectionKicker:"Professional market terminal",sectionTitle:"VETO Charts",
    sectionText:"These research tools are already available inside the terminal. Start without registration; use an account for personal preferences once your email is confirmed.",
    f1:"Market data",f1body:"Hyperliquid market catalog, observed candles and honest feed status. No invented prices when a source is unavailable.",
    f2:"Structure and levels",f2body:"Market structure, evidence zones and explanations of observed chart objects.",
    f3:"Research mode",f3body:"Inspect past candles and verify which levels were actually knowable at that point.",
    f4:"Manual drawings",f4body:"Mark levels and trend lines, undo edits and keep drawings on your device.",
    f5:"Personal workspace",f5body:"Saved markets and optional cloud preferences once you have signed in.",
    f6:"Responsible research",f6body:"Information for research, not execution or promised returns.",
    finalKicker:"NOT A SIGNAL. EVIDENCE.",finalHead:"Go to market with evidence.",
    finalBody:"Open the terminal or create an account to save your workspace.",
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
    },{rootMargin:"0px 0px -7% 0px",threshold:0});
    // Avoid hiding already-visible content after hydration.
    for(const panel of panels){
      const box=panel.getBoundingClientRect();
      if(box.top<window.innerHeight*.95&&box.bottom>0)
        panel.setAttribute("data-veto-visible","true");
      else observer.observe(panel);
    }
    host.setAttribute("data-veto-motion","ready");
    return()=>{observer.disconnect();host.removeAttribute("data-veto-motion");};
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
      code:"OBSERVE",Icon:ScanLine,art:"field",
      label:ru?"Наблюдай":"Observe",head:ru?"Начните с источника.":"Start with the source.",
      detail:ru?"Выберите рынок и таймфрейм. Терминал показывает закрытые свечи Hyperliquid и состояние источника."
        :"Choose a market and timeframe. The terminal shows closed Hyperliquid candles and the current feed status.",
      proof:ru?"Проверьте границу последней закрытой свечи.":"Check where the last closed candle ends.",
      limit:ru?"Данные с задержкой требуют дополнительной проверки.":"Stale data needs additional verification.",
    },
    {
      code:"CHALLENGE",Icon:GitCompare,art:"layers",
      label:ru?"Проверяй":"Challenge",head:ru?"Проверьте гипотезу с обеих сторон.":"Challenge both sides of the thesis.",
      detail:ru?"AutoCharts привязывает рыночные уровни к опорным свечам. Сравните аргументы за гипотезу и против неё."
        :"AutoCharts ties market levels to anchor candles. Compare the observations that support the thesis with those that weaken it.",
      proof:ru?"Отметьте опорные свечи и момент подтверждения.":"Identify the anchor candles and when confirmation appeared.",
      limit:ru?"Задайте условие, при котором гипотеза теряет силу.":"Define the condition that invalidates the thesis.",
    },
    {
      code:"DECIDE",Icon:ShieldCheck,art:"network",
      label:ru?"Решай":"Decide",head:ru?"Решение проходит проверку риска.":"Put risk before the decision.",
      detail:ru?"Сопоставьте доказательства, условие входа и риск-бюджет. Статус WAIT фиксирует, что условия ещё не выполнены."
        :"Review the evidence, entry condition and risk budget together. WAIT records that the required conditions have yet to be met.",
      proof:ru?"Сверьте условия подтверждения и отмены решения.":"Check the decision’s confirmation and invalidation conditions.",
      limit:ru?"Дождитесь подтверждения, если данных недостаточно.":"Wait for confirmation where evidence is incomplete.",
    },
    {
      code:"EXECUTE",Icon:Route,art:"lanes",to:"/charts-bots",
      label:ru?"Исполняй":"Execute",head:ru?"Выберите режим исполнения.":"Select the execution mode.",
      detail:ru?"Paper Trading проверяет стратегию на виртуальном капитале. Для Live Trading требуются подтверждённое подключение биржи и допуск."
        :"Paper Trading evaluates a strategy with virtual capital. Live Trading requires a verified exchange connection and authorization.",
      proof:ru?"Проверьте стратегию и виртуальный капитал до запуска.":"Review the strategy and virtual capital before starting.",
      limit:ru?"Текущее состояние Live Trading — исполнение отключено.":"Current Live Trading status is execution disabled.",
    },
    {
      code:"MEASURE",Icon:ClipboardList,art:"layers",to:"/account",
      label:ru?"Измеряй":"Measure",head:ru?"Сверьте решение с результатом.":"Review the outcome against the decision.",
      detail:ru?"Используйте журнал и историю симуляций, чтобы разобрать отдельные решения, исполнения и торговые издержки."
        :"Use the journal and simulation history to review individual decisions, fills and trading costs.",
      proof:ru?"Сравните исходную гипотезу с наблюдаемым результатом.":"Compare the original thesis with the observed outcome.",
      limit:ru?"Оцените размер выборки, прежде чем делать выводы.":"Check the sample size before drawing performance conclusions.",
    },
  ] as const;
  const method=walkthrough[activeMethod]??walkthrough[0]!;
  return <div ref={landingRef} className="vi-platform-landing vc86-landing vc92-cinematic" data-v86-landing="true" data-v92-release="cinematic-rebuild" data-v93-experience="chart-first" data-v106-landing="editorial-rebuild" data-v208-visual="true" data-v209-visual="true">
    {!chartsProductSite&&<><header className="vc86-header">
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
      <Link to="/charts-bots"><Bot size={17}/>{ru?"Боты":"Bots"}</Link>
      <Link to="/eye-lite"><Globe2 size={17}/>Eye Lite</Link>
      <Link to="/academy"><BookOpen size={17}/>{ru?"Академия":"Academy"}</Link>
      <Link to="/community"><Users size={17}/>{ru?"Сообщество":"Community"}</Link>
      <Link to="/pricing"><CreditCard size={17}/>{ru?"Тарифы":"Pricing"}</Link>
    </nav></>}
    <main>
      <section className="vc86-hero vc92-hero" aria-labelledby="vc86-main-heading">
        <div className="vc86-hero-copy vc92-hero-copy">
          <div className="vc86-kicker">{t.kicker}</div>
          <h1 id="vc86-main-heading"><span>{t.lead}</span><span>{t.challenge}</span><em>{t.leadAccent}</em></h1>
          <p className="vc86-intro">{t.intro}</p>
          <div className="vc86-actions vc92-actions">
            <Link to="/veto-charts" className="vc86-cta-primary">{ru?"Открыть графики":"Open Charts"}<ArrowUpRight size={19}/></Link>
            <a href="#workflow" className="vc86-cta-secondary">{ru?"Как это работает":"How it works"}<ArrowRight size={19}/></a>
          </div>
          <div className="vi-hero-field" aria-hidden="true"><VetoProductArt kind="field"/></div>
        </div>
        <div className="vc92-visual-shell vc106-visual-shell">
          <div className="vc92-visual-topline">
            <span>{ru?"ИНТЕРАКТИВНЫЙ ГРАФИК":"INTERACTIVE CHART"}</span>
            <span className="vi-chart-demo-label">{ru?"ДЕМО-ДАННЫЕ · НЕ КОТИРОВКИ":"ILLUSTRATIVE DATA · NOT LIVE QUOTES"}</span>
          </div>
          <VetoV87MotionChart ru={ru}/>
        </div>
      </section>
      <section id="workflow" className="vc106-process" data-veto-reveal="workflow" aria-label={ru?"Как VETO связывает данные и выводы":"How VETO links data and evidence"}>
        <div className="vc106-process-head">
          <h2>{ru?"Как VETO работает с торговым решением":"The decision workflow"}</h2>
          <p>{ru?"От первой рыночной свечи до разбора результата. Выберите этап, чтобы увидеть, что стоит проверить."
            :"From the first candle to the outcome review. Select a stage to see what to verify."}</p>
        </div>
        <div className="vc106-process-grid" role="group" aria-label={ru?"Этапы решения":"Decision stages"}>
          {walkthrough.map((item,i)=>
            <button type="button" className="vc106-process-step" key={item.code}
              aria-pressed={activeMethod===i} aria-controls="vc107-method-detail"
              onClick={()=>setActiveMethod(i)}>
              <item.Icon size={19} aria-hidden="true"/><strong>{item.label}</strong>
            </button>
          )}
        </div>
        <div className="vc107-method-detail" id="vc107-method-detail"
          data-v107-method={method.code} aria-live="polite">
          <div className="vc107-method-copy" key={method.code}>
            <h3>{method.head}</h3>
            <p>{method.detail}</p>
            <div className="vc107-method-checks">
              <div><Check size={16} aria-hidden="true"/><span>{method.proof}</span></div>
              <div><ShieldCheck size={16} aria-hidden="true"/><span>{method.limit}</span></div>
            </div>
            {"to" in method ? <Link to={method.to} className="vc107-method-cta">
              {method.to==="/account"?(ru?"Открыть кабинет":"Open Command Center"):(ru?"Открыть VETO Bots":"Open VETO Bots")}<ArrowUpRight size={16}/>
            </Link> : <Link to="/veto-charts" className="vc107-method-cta">
              {ru?"Проверить в терминале":"Inspect in terminal"}<ArrowUpRight size={16}/>
            </Link>}
          </div>
          <VetoProductArt key={method.art} kind={method.art}/>
        </div>
      </section>
      <section id="capabilities" className="vc86-section" data-veto-reveal="capabilities">
        <div className="vc86-section-head">
          <span>{t.sectionKicker}</span>
          <h2>{t.sectionTitle}</h2>
          <p>{t.sectionText}</p>
        </div>
        <div id="vc86-feature-grid" className="vc86-cards" data-expanded={showAllFeatures}>{cards.map(item=>
          <article className="vc86-card" key={item.number}>
            <div className="vc86-card-top"><item.Icon size={22}/></div>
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
      {/* Final product narrative: live features are links, research states are not fictional live trades. */}
      <section id="veto-decision" className="vc-final-decision" data-veto-reveal="decision" aria-labelledby="vc-final-decision-title">
        <div className="vc-final-decision-copy">
          <span className="vc-final-eyebrow">VETO / DECISION INTELLIGENCE</span>
          <h2 id="vc-final-decision-title">{ru?"Одна свеча за уровнем. Почему VETO ждёт?":"One close beyond the level. Why did VETO wait?"}</h2>
          <p>{ru
            ?"На историческом срезе BTC первая свеча закрылась ниже поддержки. Следующая вернулась выше уровня. Условие двух последовательных закрытий не выполнилось."
            :"In this historical BTC snapshot, the first candle closed below support. The next closed back above it. The two-close confirmation rule was not met."}</p>
          <div className="vc-final-actions">
            <a href={localizedPublicHref(btcDecisionComparison,ru?"ru":"en")}>
              {ru?"Сравнить последние закрытия BTC 4H":"Compare recent BTC 4H closes"}<ArrowUpRight size={17}/>
            </a>
            <Link to="/risk-check">{ru?"Проверить риск":"Explore risk checks"}<ShieldCheck size={17}/></Link>
          </div>
        </div>
        <div className="vc-final-decision-card">
          <header><span>BTC · 4H · HYPERLIQUID</span><small>{ru?"ИСТОРИЯ":"HISTORICAL"} · 2026-10-28 12:00 UTC</small></header>
          <div className="vc-final-wait"><Activity size={22}/><strong>WAIT / NO TRADE</strong></div>
          <p>{ru?"Условие на исторических свечах. Сделка не моделировалась.":"Condition evaluated on recorded candles. No trade was simulated."}</p>
          <dl>
            <div><dt>{ru?"Рыночный срез":"Market snapshot"}</dt><dd>{ru?"Диапазон · последнее закрытие 81 303":"Range · last close 81,303"}</dd></div>
            <div><dt>{ru?"Гипотеза":"Hypothesis"}</dt><dd>{ru?"Для пробоя нужны два закрытия ниже 80 981":"Break requires two closes below 80,981"}</dd></div>
            <div><dt>{ru?"Первое закрытие":"First close"}</dt><dd>{ru?"80 535 · ниже уровня":"80,535 · below the level"}</dd></div>
            <div><dt>{ru?"Что произошло дальше":"What happened next"}</dt><dd>{ru?"81 579 · возврат выше уровня. WAIT сохранился.":"81,579 · back above the level. WAIT remained."}</dd></div>
          </dl>

        </div>
      </section>
      <section id="veto-paper-helix" className="vc-final-private" data-veto-reveal="paper-helix" aria-labelledby="vc-final-private-title">
        <div className="vc-final-section-heading">

          <h2 id="vc-final-private-title">{ru?"Торговая автоматизация.":"Trading automation."}</h2>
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
            <div className="vc-final-card-foot"><span>DECISION / EXECUTION / OUTCOME</span><a href={localizedPublicHref("/charts-bots", ru ? "ru" : "en")}>{ru?"Открыть ботов":"Open bots"}<ArrowRight size={16}/></a></div>
          </article>
          <article className="vc-final-private-card vc-final-private-card-helix">
            <span className="vc-final-card-label"><Bot size={17}/> HELIX PRIVATE <b>TRADING BOT</b></span>
            <h3>{ru?"HELIX Private — торговый бот с контролем риска.":"HELIX Private — a trading bot with risk controls."}</h3>
            <p>{ru?"HELIX оценивает режим рынка, проверяет гипотезу и сверяет предполагаемую позицию с лимитами. Сейчас доступно превью. Реальное исполнение отключено.":"HELIX evaluates market regime, tests a hypothesis and checks proposed exposure against limits. Preview available. Live execution is disabled."}</p>
            <div className="vc208-helix-preview">
              <div className="vc208-helix-art"><VetoProductArt kind="helix"/></div>
              <div className="vc208-helix-logic" aria-label={ru?"Учебный пример решения HELIX":"Illustrative HELIX decision"}>
                <div><small>{ru?"ПРИМЕР":"EXAMPLE"}</small><span>{ru?"Цена в диапазоне, пробой проверяется":"Price in range; break under review"}</span></div>
                <div><small>{ru?"РИСК":"RISK"}</small><span>{ru?"Размер позиции выше разрешённого лимита":"Proposed size exceeds the mandate"}</span></div>
                <div><small>WAIT</small><span>{ru?"Бот пропускает вход":"Bot skips the entry"}</span></div>
              </div>
            </div>
            <div className="vc-final-card-foot"><span>{ru?"ПРИВАТНЫЙ ТОРГОВЫЙ БОТ · ПРЕВЬЮ":"PRIVATE TRADING BOT · PREVIEW"}</span><a href={localizedPublicHref("/helix-private", ru ? "ru" : "en")}>{ru?"Открыть HELIX Private":"Open HELIX Private"}<ArrowRight size={16}/></a></div>
          </article>
        </div>
      </section>
      <section id="veto-platform" className="vc-final-platform" data-veto-reveal="platform" aria-labelledby="vc-final-platform-title">
        <div className="vc-final-section-heading">

          <h2 id="vc-final-platform-title">{ru?"Каждый инструмент — часть одного решения.":"Every instrument belongs to the same decision."}</h2>
        </div>
        <div className="vc-final-platform-grid">
          {[
            {name:"VETO COMMAND CENTER",href:"/account",caption:ru?"Результаты, тариф и процессы":"Performance, membership and activity",Icon:Bookmark},
            {name:"EYE LITE",href:"/eye-lite",caption:ru?"Источники, новости, глобальный контекст":"Sources, headlines, global context",Icon:Globe2},
            {name:"STRATEGY LAB",href:"/account?view=quant",caption:ru?"Проверка гипотез и исследовательский статус":"Hypothesis testing and research status",Icon:Layers3},
            {name:"RISK FIREWALL",href:"/risk-check",caption:ru?"Ограничения капитала и объяснимый отказ":"Capital constraints and explainable refusal",Icon:ShieldCheck},
            {name:"EXCHANGE COMMAND",href:"/account?view=exchange",caption:ru?"Состояния подключений и ограничения доступа":"Connection status and execution boundaries",Icon:Database},
            {name:"JOURNAL / MEMORY",href:"/account?view=journal",caption:ru?"Решения, исполнения и история наблюдений":"Decisions, modeled executions and history",Icon:BookOpen},
            {name:"ACADEMY",href:"/academy",caption:ru?"Обучение и исследования без обещаний прибыли":"Education and research without return promises",Icon:Bookmark},
            {name:"WATCH CENTER",href:"/account?view=watch",caption:ru?"Условия рынков, наблюдения и предупреждения":"Market conditions, monitoring and alerts",Icon:Clock3},
            {name:"COMMUNITY",href:"/community",caption:ru?"Обсуждения, исследовательские примеры и правила":"Discussion, research examples and community rules",Icon:Users},
          ].map(({name,href,caption,Icon})=><a key={name} className="vc-final-platform-link" href={localizedPublicHref(href, ru ? "ru" : "en")}>
            <Icon size={21} aria-hidden="true"/><span><strong>{name}</strong><small>{caption}</small></span><ArrowUpRight size={17} aria-hidden="true"/>
          </a>)}
        </div>
        <div className="vc-final-pricing-strip">
          <div><span className="vc-final-eyebrow">ACCESS / PRICING</span><h3>{ru?"Free, Plus, Pro и отдельное членство HELIX":"Free, Plus, Pro and separate HELIX membership"}</h3>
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
      <div className="vc86-footer-brand"><Activity size={17}/> VETO INTELLIGENCE <span>© MARGARYAN LABS</span></div>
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
