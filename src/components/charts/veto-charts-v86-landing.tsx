import {useState} from "react";
import {Link} from "@tanstack/react-router";
import {
  Activity,ArrowRight,ArrowUpRight,Bookmark,Check,ChartCandlestick,
  Clock3,Database,Globe2,Layers3,LockKeyhole,ShieldCheck,
} from "lucide-react";
import "./veto-charts-v86-landing.css";

const content={
  ru:{
    logIn:"Войти",signUp:"Регистрация",terminal:"Открыть терминал",
    navOverview:"Возможности",navMethod:"Как это работает",
    access:"ДОСТУПЕН ПУБЛИЧНЫЙ ПРОСМОТР ГРАФИКОВ",
    kicker:"VETO CHARTS / MARGARYAN LABS",
    lead:"Рынок не обязан быть понятным.",
    leadAccent:"Анализ — обязан.",
    intro:"Проверяй цену, структуру и исторические рыночные уровни в одном исследовательском терминале. Каждый вывод должен опираться на наблюдаемые данные, а не на обещания прибыли.",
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
    lead:"Markets don't have to be clear.",
    leadAccent:"Research should be.",
    intro:"Verify prices, structure and historical market levels in one research terminal. Every conclusion should rest on observable evidence, not promises of profit.",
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

const CANDLE_DATA=[
  [82,65,53,74],[97,72,66,82],[112,82,76,99],[127,94,86,108],
  [142,102,78,92],[157,94,88,121],[172,119,108,139],
  [187,136,114,126],[202,126,108,112],[217,118,92,101],
  [232,104,96,133],[247,131,113,151],[262,148,127,136],
  [277,138,113,124],[292,129,105,146],[307,146,135,170],
  [322,168,146,157],[337,160,142,181],
] as const;

function V86ChartIllustration({ru}:{ru:boolean}){
  return <div className="vc86-visual" aria-label={ru?"Схема интерфейса анализа":"Analytical interface illustration"}>
    <div className="vc86-visual-top">
      <div className="vc86-visual-logo"><ChartCandlestick size={16}/> MARKET STRUCTURE</div>
      <div className="vc86-visual-status"><span/> OBSERVED ONLY</div>
    </div>
    <div className="vc86-visual-info">
      <div><small>VETO / RESEARCH</small><strong>Chart Intelligence</strong></div>
      <span className="vc86-visual-chip">DEMO VISUAL</span>
    </div>
    <svg className="vc86-chart" viewBox="0 0 420 246" preserveAspectRatio="xMidYMid meet"
      role="img" aria-label={ru?"Схема японских свечей, не реальные цены":"Schematic candlestick illustration, not live prices"}>
      <defs>
        <linearGradient id="vc86graphglow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eac69f" stopOpacity=".24"/>
          <stop offset="1" stopColor="#eac69f" stopOpacity="0"/>
        </linearGradient>
      </defs>
      {[52,100,148,196].map(y=><line key={y} x1="22" y1={y} x2="400" y2={y}
        stroke="#71808a" strokeOpacity=".16"/>)}
      {[52,120,188,256,324,392].map(x=><line key={x} x1={x} y1="24" x2={x} y2="213"
        stroke="#71808a" strokeOpacity=".11"/>)}
      <path d="M23 185Q100 171 139 166T215 120T303 93T397 56V215H23Z"
        fill="url(#vc86graphglow)"/>
      <path d="M23 185Q100 171 139 166T215 120T303 93T397 56"
        fill="none" stroke="#d9ad87" strokeWidth="1.4" strokeDasharray="5 6" opacity=".62"/>
      {CANDLE_DATA.map(([x,open,low,close],i)=>{
        const rising=close>=open;
        const col=rising?"#d9b08c":"#638a92";
        const top=Math.min(open,close);
        return <g key={x}>
          <line x1={x} x2={x} y1={210-Math.max(open,close)-15} y2={210-low+10}
            stroke={col} strokeWidth="1.4"/>
          <rect x={x-4.4} y={210-Math.max(open,close)} width="8.8"
            height={Math.max(2,Math.abs(open-close))}
            rx="1.3" fill={col} opacity={i>13?1:.85}/>
        </g>;
      })}
      <line x1="18" x2="398" y1="93" y2="93" stroke="#d6a98e" strokeWidth="1"
        strokeDasharray="3 5" opacity=".45"/>
      <text x="26" y="83" fill="#be9e88" fontSize="9" letterSpacing="1.5">OBSERVED LEVEL</text>
    </svg>
    <div className="vc86-visual-bottom">
      <span><i className="vc86-dot"/> SOURCE CHECK</span>
      <span>TIME MACHINE</span>
      <span>STRUCTURE</span>
    </div>
    <p className="vc86-visual-disclaimer">{ru?"Схематичная визуализация · не реальные котировки":"Illustrative schematic · not live quotes"}</p>
  </div>;
}

export function VetoChartsLanding(){
  const [ru,setRu]=useState(()=>typeof navigator==="undefined"||
    navigator.language.toLowerCase().startsWith("ru"));
  const t=ru?content.ru:content.en;
  const cards=[
    {title:t.f1,description:t.f1body,Icon:Database,number:"01"},
    {title:t.f2,description:t.f2body,Icon:Layers3,number:"02"},
    {title:t.f3,description:t.f3body,Icon:Clock3,number:"03"},
    {title:t.f4,description:t.f4body,Icon:ChartCandlestick,number:"04"},
    {title:t.f5,description:t.f5body,Icon:Bookmark,number:"05"},
    {title:t.f6,description:t.f6body,Icon:ShieldCheck,number:"06"},
  ];
  return <div className="vc86-landing" data-v86-landing="true">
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
      <section className="vc86-hero" aria-labelledby="vc86-main-heading">
        <div className="vc86-hero-copy">
          <div className="vc86-kicker"><span className="vc86-live-dot"/>{t.kicker}</div>
          <div className="vc86-live-line">{t.access}</div>
          <h1 id="vc86-main-heading">{t.lead}<br/><em>{t.leadAccent}</em></h1>
          <p className="vc86-intro">{t.intro}</p>
          <div className="vc86-actions">
            <Link to="/veto-charts" className="vc86-cta-primary">
              {t.explore}<ArrowUpRight size={19}/>
            </Link>
            <Link to="/register" className="vc86-cta-secondary">
              {t.create}<ArrowRight size={17}/>
            </Link>
          </div>
          <div className="vc86-email-note"><LockKeyhole size={16}/><span>{t.authNote}</span></div>
        </div>
        <V86ChartIllustration ru={ru}/>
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
        <div className="vc86-cards">{cards.map(item=>
          <article className="vc86-card" key={item.number}>
            <div className="vc86-card-top"><item.Icon size={22}/><small>{item.number} / VETO</small></div>
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </article>
        )}</div>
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
