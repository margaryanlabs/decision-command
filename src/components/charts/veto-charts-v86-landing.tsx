import {useState} from "react";
import {Link} from "@tanstack/react-router";
import {
  Activity,ArrowRight,ArrowUpRight,Bookmark,Check,ChartCandlestick,
  Clock3,Database,Globe2,Layers3,LockKeyhole,ShieldCheck,
} from "lucide-react";
import "./veto-charts-v86-landing.css";
import {VetoV87MotionChart} from "./veto-charts-v87-motion-chart";
import "./veto-charts-v88-brand.css";
import "./veto-charts-v91-intelligence-brand.css";
import "./veto-charts-v92-cinematic.css";
import "./veto-charts-v93-chart-first.css";

const content={
  ru:{
    logIn:"Войти",signUp:"Регистрация",terminal:"Открыть терминал",
    navOverview:"Возможности",navMethod:"Как это работает",
    access:"ДОСТУПЕН ПУБЛИЧНЫЙ ПРОСМОТР ГРАФИКОВ",
    kicker:"VETO CHARTS / MARGARYAN LABS",
    lead:"ВИДЕТЬ ЦЕНУ — МАЛО.",
    leadAccent:"ВИДЬ СТРУКТУРУ.",
    intro:"График показывает движение. VETO помогает исследовать структуру, уровни и подтверждения. Перемещайся по истории, проверяй гипотезы и сохраняй свой анализ.",
    explore:"Исследовать графики",create:"Создать аккаунт",
    authNote:"Email-регистрация пока в тестировании: доставка кодов для всех адресов заработает после подключения SMTP. Графики можно открыть без аккаунта.",
    observed:"ЗАКРЫТЫЕ СВЕЧИ / ИЛЛЮСТРАЦИЯ ИНТЕРФЕЙСА",
    visual:"Схематичное изображение, не актуальные котировки.",
    data:"Подтверждение источника",layers:"Слои анализа",memory:"Исторический контекст",
    sectionKicker:"ONE RESEARCH WORKSPACE",sectionTitle:"От графика — к проверяемому решению.",
    sectionText:"Инструменты аналитики уже работают внутри терминала. Начните без регистрации, а аккаунт используйте для персональных настроек после подтверждения почты.",
    f1:"Рыночные данные",f1body:"Каталог рынков Hyperliquid, исторические свечи и статусы загрузки. Никаких выдуманных цен при недоступном источнике.",
    f2:"Структура и уровни",f2body:"Рыночная структура, зоны и объяснения наблюдаемых объектов прямо на графике.",
    f3:"Режим исследования",f3body:"Просматривай прошлые свечи и проверяй, какие уровни действительно были известны на тот момент.",
    f4:"Собственные линии",f4body:"Строй уровни и трендовые линии, отменяй изменения и храни рисунки локально.",
    f5:"Персональное пространство",f5body:"Избранные рынки и добровольная облачная копия настроек после входа в аккаунт.",
    f6:"Ответственный анализ",f6body:"Информация для исследований, не исполнение сделок и не гарантия доходности.",
    stepsTitle:"Начать просто",step1:"Открой график",step1b:"Без обязательной регистрации.",step2:"Проверь данные",step2b:"Исследуй свечи, уровни и объяснения.",step3:"Сохрани свою работу",step3b:"Создай аккаунт, когда доставка email-кодов будет готова.",
    finalKicker:"НЕ СИГНАЛ. ДОКАЗАТЕЛЬСТВО.",finalHead:"Смотри глубже, чем свеча.",
    finalBody:"VETO Charts — публичный аналитический инструмент. Обучающие исследования не заменяют самостоятельную оценку риска.",
    privacy:"Приватность",terms:"Условия",risk:"Риски",support:"Поддержка",
    beta:"EMAIL ACCESS · LIMITED BETA",
  },
  en:{
    logIn:"Sign in",signUp:"Create account",terminal:"Open terminal",
    navOverview:"Capabilities",navMethod:"How it works",
    access:"PUBLIC CHART VIEWING IS OPEN",
    kicker:"VETO CHARTS / MARGARYAN LABS",
    lead:"PRICE IS ONLY THE START.",
    leadAccent:"SEE THE STRUCTURE.",
    intro:"The chart shows movement. VETO helps you examine structure, levels and evidence. Replay history, challenge assumptions and keep your analysis.",
    explore:"Explore charts",create:"Create account",
    authNote:"Email registration remains in testing: sending verification codes to everyone requires custom SMTP. You can view charts without an account.",
    observed:"CLOSED CANDLES / INTERFACE ILLUSTRATION",
    visual:"Schematic visual, not a live price feed.",
    data:"Source verification",layers:"Analytical layers",memory:"Historical context",
    sectionKicker:"ONE RESEARCH WORKSPACE",sectionTitle:"From price charts to defensible decisions.",
    sectionText:"These research tools are already available inside the terminal. Start without registration; use an account for personal preferences once your email is confirmed.",
    f1:"Market data",f1body:"Hyperliquid market catalog, observed candles and honest feed status. No invented prices when a source is unavailable.",
    f2:"Structure and levels",f2body:"Market structure, evidence zones and explanations of observed chart objects.",
    f3:"Research mode",f3body:"Inspect past candles and verify which levels were actually knowable at that point.",
    f4:"Manual drawings",f4body:"Mark levels and trend lines, undo edits and keep drawings on your device.",
    f5:"Personal workspace",f5body:"Saved markets and optional cloud preferences once you have signed in.",
    f6:"Responsible research",f6body:"Information for research, not execution or promised returns.",
    stepsTitle:"Start in three steps",step1:"Open charts",step1b:"No required registration.",step2:"Verify evidence",step2b:"Explore candles, levels and explanations.",step3:"Keep your workspace",step3b:"Create an account when verification email delivery is ready.",
    finalKicker:"NOT A SIGNAL. EVIDENCE.",finalHead:"See beyond the candle.",
    finalBody:"VETO Charts is a public research tool. Educational analytics do not replace your own risk assessment.",
    privacy:"Privacy",terms:"Terms",risk:"Risk",support:"Support",
    beta:"EMAIL ACCESS · LIMITED BETA",
  }
} as const;

export function VetoChartsLanding(){
  const [ru,setRu]=useState(()=>typeof navigator==="undefined"||
    navigator.language.toLowerCase().startsWith("ru"));
  const [showAllFeatures,setShowAllFeatures]=useState(false);
  const t=ru?content.ru:content.en;
  const cards=[
    {title:t.f1,description:t.f1body,Icon:Database,number:"01"},
    {title:t.f2,description:t.f2body,Icon:Layers3,number:"02"},
    {title:t.f3,description:t.f3body,Icon:Clock3,number:"03"},
    {title:t.f4,description:t.f4body,Icon:ChartCandlestick,number:"04"},
    {title:t.f5,description:t.f5body,Icon:Bookmark,number:"05"},
    {title:t.f6,description:t.f6body,Icon:ShieldCheck,number:"06"},
  ];
  return <div className="vc86-landing vc92-cinematic" data-v86-landing="true" data-v92-release="cinematic-rebuild" data-v93-experience="chart-first">
    <header className="vc86-header">
      <Link to="/" className="vc86-brand" aria-label="VETO Charts home">
        <img src="/veto-mark.svg" width={34} height={34} alt=""/>
        <span><strong>VETO</strong><small>CHARTS</small></span>
      </Link>
      <nav className="vc86-nav" aria-label={ru?"Основная навигация":"Main navigation"}>
        <a href="#capabilities">{t.navOverview}</a>
        <a href="#workflow">{t.navMethod}</a>
      </nav>
      <div className="vc86-head-actions">
        <button type="button" className="vc86-lang" onClick={()=>setRu(v=>!v)}
          aria-label={ru?"Switch to English":"Переключить на русский"}><Globe2 size={15}/>{ru?"RU":"EN"}</button>
        <Link to="/login" className="vc86-signin">{t.logIn}</Link>
        <Link to="/register" className="vc86-head-cta">{t.signUp}<ArrowUpRight size={15}/></Link>
      </div>
    </header>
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
            <b>V93 · CHART FIRST</b>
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
            <Link to="/register" className="vc86-cta-secondary">
              {t.create}<ArrowRight size={18}/>
            </Link>
          </div>
          <div className="vc92-hero-evidence" aria-label={ru?"Этапы аналитики":"Research steps"}>
            <span><b>01</b>{ru?"НАБЛЮДАЙ":"OBSERVE"}</span>
            <span><b>02</b>{ru?"ПРОВЕРЯЙ":"VERIFY"}</span>
            <span><b>03</b>{ru?"ОБЪЯСНЯЙ":"EXPLAIN"}</span>
          </div>
          <div className="vc86-email-note"><LockKeyhole size={16}/><span>{t.authNote}</span></div>
        </div>
        <div className="vc92-visual-shell">
          <div className="vc92-visual-topline">
            <span><i aria-hidden="true"/>{ru?"ИНТЕРАКТИВНАЯ ВИТРИНА":"INTERACTIVE SHOWCASE"}</span>
            <strong>V92 / CHART ENGINE</strong>
          </div>
          <VetoV87MotionChart ru={ru}/>
          <div className="vc92-visual-footer">
            <span>VETO // V93 RESEARCH VIEW</span>
            <span>{ru?"ДЕМО-ДАННЫЕ · НЕ КОТИРОВКИ":"ILLUSTRATIVE DATA · NOT LIVE QUOTES"}</span>
          </div>
        </div>
      </section>
      <div className="vc86-pillar-band">
        <span><ShieldCheck size={16}/>{t.data}</span>
        <span><Layers3 size={16}/>{t.layers}</span>
        <span><Clock3 size={16}/>{t.memory}</span>
      </div>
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
      <section id="workflow" className="vc86-workflow" aria-label={t.stepsTitle}>
        <div className="vc86-workflow-head"><span>RESEARCH FLOW</span><h2>{t.stepsTitle}</h2></div>
        <div className="vc86-steps">
          {[[t.step1,t.step1b],[t.step2,t.step2b],[t.step3,t.step3b]].map(([head,body],i)=>
            <div key={head}><small>0{i+1}</small><strong>{head}</strong><p>{body}</p></div>
          )}
        </div>
      </section>
      <section className="vc86-final">
        <div><small>{t.finalKicker}</small><h2>{t.finalHead}</h2><p>{t.finalBody}</p></div>
        <Link to="/veto-charts" className="vc86-cta-primary">{t.terminal}<ArrowUpRight size={19}/></Link>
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
