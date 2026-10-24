
import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, ArrowRight, BadgeCheck, BookOpen, Check, CircleAlert, Clipboard, Copy, ExternalLink, Fingerprint, LockKeyhole, Radar, Send, ShieldAlert, ShieldCheck, Sparkles, UserRound, X } from "lucide-react";
import { evaluateVetoOneCheck, buildVetoOneShareText, makeVetoOneShareUrl, type VetoOneCheck } from "@/domain/veto-one-miniapp";
import type { TradePreviewInput } from "@/domain/veto-trade-risk-preview";
import "./veto-one.css";

type Section = "check" | "pulse" | "verified" | "account";
type LoginState = "browser" | "checking" | "verified" | "unavailable";
type WebApp = {
  initData: string;
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
};
type Values = {
  side: "LONG" | "SHORT";
  entry: string;
  stop: string;
  target: string;
  position: string;
  equity: string;
  limit: string;
  costs: string;
};
declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}
const empty: Values = { side: "LONG", entry: "", stop: "", target: "", position: "", equity: "", limit: "1", costs: "" };
const sample: Values = { side: "LONG", entry: "100", stop: "97", target: "106", position: "1000", equity: "5000", limit: "1", costs: "0.2" };
const money = (n: number | null) => n === null ? "—" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n) + " $";
const pct = (n: number | null) => n === null ? "—" : n.toFixed(2) + "%";
const SECTIONS: { key: Section; label: string; icon: typeof Activity }[] = [
  { key: "check", label: "Проверка", icon: ShieldCheck },
  { key: "pulse", label: "Пульс", icon: Radar },
  { key: "verified", label: "Verified", icon: BadgeCheck },
  { key: "account", label: "Профиль", icon: UserRound },
];

function NumericInput({ id, label, value, onChange, hint }: {
  id: string; label: string; value: string; onChange: (next: string) => void; hint?: string;
}) {
  return <label className="vo-field" htmlFor={"vo-" + id}>
    <span>{label}</span>
    <input id={"vo-" + id} type="number" inputMode="decimal" min="0" step="any"
      value={value} onChange={(e) => onChange(e.currentTarget.value)} placeholder="0.00" />
    {hint && <small>{hint}</small>}
  </label>;
}

function Tile({ label, value, warning }: { label: string; value: string; warning?: boolean }) {
  return <div className={"vo-tile" + (warning ? " vo-tile--warning" : "")}>
    <span>{label}</span><strong>{value}</strong>
  </div>;
}

function useTelegramGuest() {
  const [status, setStatus] = useState<LoginState>("browser");
  useEffect(() => {
    let canceled = false;
    let script: HTMLScriptElement | null = null;
    const init = async () => {
      const tg = window.Telegram?.WebApp;
      if (!tg || canceled) return;
      try {
        tg.ready();
        tg.expand();
        tg.setHeaderColor?.("#0a0c10");
        tg.setBackgroundColor?.("#0a0c10");
      } catch { /* Browser preview is supported without Telegram chrome. */ }
      if (!tg.initData) { setStatus("browser"); return; }
      setStatus("checking");
      try {
        const response = await fetch("/api/telegram/session", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ initData: tg.initData }), cache: "no-store",
        });
        const payload: unknown = await response.json();
        if (!canceled) {
          const valid = !!payload && typeof payload === "object" && "verified" in payload && payload.verified === true && response.ok;
          setStatus(valid ? "verified" : "unavailable");
        }
      } catch { if (!canceled) setStatus("unavailable"); }
    };
    if (window.Telegram?.WebApp) { void init(); }
    else {
      script = document.createElement("script");
      script.src = "https://telegram.org/js/telegram-web-app.js?64";
      script.async = true;
      script.onload = () => { void init(); };
      script.onerror = () => { if (!canceled) setStatus("browser"); };
      document.head.appendChild(script);
    }
    return () => { canceled = true; script?.remove(); };
  }, []);
  return status;
}

export function VetoOneMiniApp() {
  const [section, setSection] = useState<Section>("check");
  const [values, setValues] = useState<Values>(empty);
  const [result, setResult] = useState<VetoOneCheck | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [example, setExample] = useState(false);
  const login = useTelegramGuest();

  const input = useMemo<TradePreviewInput>(() => {
    const data: TradePreviewInput = {
      side: values.side, entry: Number(values.entry), stop: Number(values.stop),
      positionUsd: Number(values.position),
    };
    if (values.target.trim()) data.target = Number(values.target);
    if (values.equity.trim()) data.accountEquityUsd = Number(values.equity);
    if (values.limit.trim() && values.equity.trim()) data.maxAccountRiskPct = Number(values.limit);
    if (values.costs.trim()) data.estimatedRoundTripCostPct = Number(values.costs);
    return data;
  }, [values]);
  const update = (name: keyof Values, value: string) => {
    setValues((previous) => ({ ...previous, [name]: value }));
    setResult(null);
    setError("");
    setCopied(false);
    setExample(false);
  };
  const check = () => {
    const evaluation = evaluateVetoOneCheck(input);
    if (!evaluation || !values.entry.trim() || !values.stop.trim() || !values.position.trim()) {
      setResult(null);
      setError("Проверь цены, направление стопа и размер позиции. Все суммы должны быть положительными.");
      return;
    }
    setResult(evaluation);
    setError("");
  };
  const shareText = result ? buildVetoOneShareText(result) : "";
  const share = () => {
    if (!result) return;
    try {
      const url = makeVetoOneShareUrl(window.location.origin + "/telegram", shareText);
      if (window.Telegram?.WebApp?.openTelegramLink) window.Telegram.WebApp.openTelegramLink(url);
      else window.open(url, "_blank", "noopener,noreferrer");
    } catch { setError("Не удалось открыть Telegram. Скопируй резюме и поделись вручную."); }
  };
  const copy = async () => {
    if (!result) return;
    try { await navigator.clipboard.writeText(shareText); setCopied(true); }
    catch { setError("Не удалось скопировать. Проверь разрешение буфера обмена."); }
  };

  return <main className="veto-one" lang="ru">
    <div className="vo-shell">
      <header className="vo-header">
        <div className="vo-brand"><img src="/veto-mark.svg" width="38" height="38" alt="" />
          <div><strong>VETO <b>ONE</b></strong><span>DECISION INTELLIGENCE</span></div>
        </div>
        <div className="vo-status"><span className="vo-dot" /> {login === "verified" ? "TELEGRAM VERIFIED" : login === "checking" ? "ПРОВЕРКА" : "GUEST MODE"}</div>
      </header>

      {section === "check" && <div className="vo-view" key="check">
        <div className="vo-hero">
          <div className="vo-eyebrow"><Sparkles size={14}/> THE DECISION STANDARD</div>
          <h1>Не каждый трейд <em>заслуживает риск.</em></h1>
          <p>Проверь гипотетическую сделку до решения. Один понятный анализ вместо десятков разрозненных показателей.</p>
        </div>
        <section className="vo-panel vo-check" aria-label="Риск-калькулятор VETO">
          <div className="vo-section-head"><div><span className="vo-kicker">01 / VETO CHECK</span><h2>Проверка сценария</h2></div><ShieldCheck size={23}/></div>
          <div className="vo-switch" role="group" aria-label="Направление позиции">
            <button type="button" aria-pressed={values.side === "LONG"} onClick={() => update("side","LONG")} className={values.side === "LONG" ? "active" : ""}>LONG</button>
            <button type="button" aria-pressed={values.side === "SHORT"} onClick={() => update("side","SHORT")} className={values.side === "SHORT" ? "active" : ""}>SHORT</button>
          </div>
          <div className="vo-fields">
            <NumericInput id="entry" label="Цена входа" value={values.entry} onChange={v=>update("entry",v)}/>
            <NumericInput id="stop" label="Стоп-цена" value={values.stop} onChange={v=>update("stop",v)}/>
            <NumericInput id="target" label="Цель · необязательно" value={values.target} onChange={v=>update("target",v)}/>
            <NumericInput id="position" label="Объём позиции, $" value={values.position} onChange={v=>update("position",v)} hint="Не маржа, а полная стоимость позиции"/>
            <NumericInput id="equity" label="Капитал, $" value={values.equity} onChange={v=>update("equity",v)}/>
            <NumericInput id="limit" label="Личный лимит риска, %" value={values.limit} onChange={v=>update("limit",v)}/>
            <NumericInput id="costs" label="Расходы туда-обратно, %" value={values.costs} onChange={v=>update("costs",v)} hint="Твоя оценка комиссий; не котировка биржи"/>
          </div>
          {error && <p className="vo-error" role="alert"><CircleAlert size={16}/>{error}</p>}
          <button type="button" className="vo-primary" onClick={check}><ShieldCheck size={17}/> Проверить мой риск <ArrowRight size={18}/></button>
          <button type="button" className="vo-sample" onClick={() => {setValues(sample);setResult(null);setError("");setCopied(false);setExample(true);}}>Заполнить учебный пример</button>
          {example && <p className="vo-example">Учебные числа, не текущие рыночные цены.</p>}
        </section>
        {result && <section className="vo-panel vo-result" aria-live="polite" aria-label="Результат проверки">
          <div className="vo-section-head"><div><span className="vo-kicker">02 / RISK READOUT</span><h2>{result.headline}</h2></div>{result.status==="RISK_WARNING" ? <ShieldAlert className="vo-warning-icon"/> : <ShieldCheck className="vo-warning-icon"/>}</div>
          <span className="vo-verdict">{result.status === "RISK_WARNING" ? "RISK LIMIT REVIEW" : "REVIEW REQUIRED"} · НЕ ДОПУСК К СДЕЛКЕ</span>
          <div className="vo-metrics">
            <Tile label="Дистанция стопа" value={pct(result.preview.stopDistancePct)}/>
            <Tile label="Потенциальный убыток" value={money(result.preview.estimatedStopLossUsd)}/>
            <Tile label="Риск капитала с расходами" value={pct(result.preview.accountRiskIncludingCostsPct)} warning={result.status === "RISK_WARNING"}/>
            <Tile label="Потенциальный R:R" value={result.preview.riskRewardRatio === null ? "—" : result.preview.riskRewardRatio.toFixed(2)}/>
          </div>
          <ul className="vo-notes">{result.notes.map(note => <li key={note}><CircleAlert size={14}/><span>{note}</span></li>)}</ul>
          <div className="vo-share">
            <button type="button" onClick={share} className="vo-primary vo-primary--secondary"><Send size={17}/> Поделиться проверкой</button>
            <button type="button" onClick={() => {void copy();}} className="vo-copy" aria-label="Скопировать результат">{copied ? <Check size={17}/> : <Copy size={17}/>}</button>
          </div>
          <p className="vo-footnote">Карточка содержит только результаты расчёта без твоего капитала и размера позиции. Не является подтверждённым сигналом, доходностью или рекомендацией.</p>
        </section>}
        <div className="vo-how"><LockKeyhole size={16}/><span>Без подключения биржи, API-ключей и отправки ордеров. Расчёт выполняется в браузере.</span></div>
      </div>}

      {section === "pulse" && <section className="vo-view vo-tab" aria-labelledby="vo-pulse-title">
        <div className="vo-eyebrow"><Radar size={15}/> VETO PULSE</div><h1 id="vo-pulse-title">Только то, <em>что важно.</em></h1>
        <p>Рыночные уведомления потребуют разрешённых для Mini Apps источников и свежих подтверждённых наблюдений.</p>
        <div className="vo-panel vo-feature"><Activity size={30}/><h2>Лента пока не подключена</h2><p>Мы не отображаем придуманные сигналы, котировки или статус LIVE. Исторические и криптовалютные модули большого VETO не копируются сюда автоматически.</p><span>ЗАПЛАНИРОВАНО / НЕТ ПУБЛИЧНЫХ ДАННЫХ</span></div>
      </section>}

      {section === "verified" && <section className="vo-view vo-tab" aria-labelledby="vo-verified-title">
        <div className="vo-eyebrow"><BadgeCheck size={15}/> VETO VERIFIED</div><h1 id="vo-verified-title">Прозрачность вместо <em>скриншотов.</em></h1>
        <p>Авторам сообществ — неизменяемые результаты и публичные квитанции с датами, условиями и полным учётом неудачных сценариев.</p>
        <div className="vo-panel vo-feature"><Fingerprint size={30}/><h2>Проверка результатов ещё не запущена</h2><p>Здесь не будет фальшивых рейтингов или вымышленных авторов. VERIFIED станет доступен только после серверного журнала событий, защиты от редактирования и расчёта результатов с учётом расходов.</p><span>ПРОЕКТИРУЕТСЯ / НЕ ВЕРИФИЦИРОВАНО</span></div>
      </section>}

      {section === "account" && <section className="vo-view vo-tab" aria-labelledby="vo-account-title">
        <div className="vo-eyebrow"><UserRound size={15}/> MY VETO</div><h1 id="vo-account-title">Твой риск. <em>Твои правила.</em></h1>
        <div className="vo-panel vo-feature">
          <LockKeyhole size={29}/><h2>{login === "verified" ? "Telegram-подпись проверена" : "Гостевой режим"}</h2>
          <p>{login === "verified"
            ? "Сервер проверил подпись Telegram. Это не создаёт платную подписку и не открывает доступ к приватным данным VETO."
            : login === "unavailable" ? "Telegram-подпись не проверена. Личный кабинет и платные функции недоступны; бесплатный расчёт риска работает автономно."
            : "Для проверки риска регистрация не нужна. Личные данные, сделки и биржевые ключи не сохраняются."}</p>
          <span>PRIVATE BY DEFAULT · NO TRADING EXECUTION</span>
        </div>
        <div className="vo-panel vo-guide"><BookOpen size={19}/><div><h2>Как работает VETO CHECK</h2><p>Мы используем существующую детерминированную модель риска VETO. Числа вводишь ты, а не торговый алгоритм. Расчёт не учитывает маржинальные правила конкретной биржи, гэпы, реальную ликвидность и исполнение.</p></div></div>
      </section>}

      <nav className="vo-bottom" aria-label="Навигация VETO ONE">{SECTIONS.map(item => {
        const Icon = item.icon;
        return <button type="button" key={item.key} onClick={() => {setSection(item.key);setError("");window.scrollTo?.({top:0,behavior:"smooth"});}} aria-current={section === item.key ? "page" : undefined} className={section === item.key ? "active" : ""}>
          <Icon size={20}/><span>{item.label}</span>
        </button>;
      })}</nav>
    </div>
  </main>;
}
