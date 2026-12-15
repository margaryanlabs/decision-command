import { useState, useRef, useEffect } from "react";
import { ChevronDown, Menu, ArrowDown, ArrowUpRight, Pause, Play } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { VetoHelixOriginalMark } from "../../veto-helix-original-mark";
import { Logo, Modal, Action } from "./shared";
import { Context, useG, track } from "./context";
import { archive, initial } from "./archive";
import { Pulse } from "./Intelligence";
import { Trajectories } from "./Trajectories";
import { Discovery } from "./Discovery";
import { Engineering } from "./Engineering";
import { Membership } from "./Membership";
import "./genesis.css";

function Navigation() {
  const { t, ru, signed, url } = useG();
  const { setLocale } = useI18n();
  const [group, open] = useState(-1);
  const [mobile, show] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const outside = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) open(-1);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && group !== -1 && !mobile) {
        open(-1);
        toggle.current?.focus();
      }
    };
    document.addEventListener("focusin", outside);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("focusin", outside);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [group, mobile]);
  const close = () => {
    open(-1);
    show(false);
  };
  const login = (
    <a href={url(signed ? "/account" : "/login")}>
      {signed ? t("Account", "Кабинет") : t("Sign in", "Войти")}
    </a>
  );
  const languages = (
    <div className="g-lang">
      {["en", "ru"].map((l) => (
        <button
          key={l}
          lang={l}
          aria-pressed={ru === (l === "ru")}
          onClick={() => setLocale(l === "ru" ? "ru" : "en")}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
  const groups = [
    {
      title: t("Products", "Продукты"),
      items: [
        [
          "#capabilities",
          "Terminal",
          t("Professional charting & market intelligence", "Графики и анализ рынка"),
          <svg viewBox="0 0 180 90">
            {archive.slice(initial - 14, initial + 1).map((bar, j) => {
              const y = (n: number) => 86 - (n - 79400) / 30;
              const color = bar.close >= bar.open ? "#51c3a1" : "#e06d75";
              return (
                <g key={j} transform={"translate(" + (6 + 12 * j) + " 0)"} stroke={color}>
                  <line y1={y(bar.high)} y2={y(bar.low)} strokeWidth="1.2" />
                  <line y1={y(bar.open)} y2={y(bar.close)} strokeWidth="6" />
                </g>
              );
            })}
          </svg>,
        ],
        [
          "#veto-ai",
          "VETO AI",
          t("Financial intelligence & research", "Финансовые исследования"),
          <Pulse state="idle" />,
        ],
        [
          "#atlas",
          "ATLAS",
          t("Global financial observation", "Мировые события и рынки"),
          <svg viewBox="0 0 180 90">
            <path
              d="M30 20L90 45L150 70L150 20L90 45L30 70Z"
              fill="none"
              stroke="#bfc2ce"
              strokeWidth="1.2"
            />
            {[
              [30, 20],
              [30, 70],
              [150, 20],
              [150, 70],
              [90, 45],
            ].map(([x, y], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={i === 4 ? 14 : 6}
                fill={i === 4 ? "#681a2b" : "#ccced7"}
              />
            ))}
          </svg>,
        ],
        [
          "#veto-helix",
          "HELIX Private",
          t("Quantitative research & strategy engineering", "Количественные модели и стратегии"),
          <VetoHelixOriginalMark />,
        ],
      ],
    },
    { title: t("Markets", "Рынки"), to: "/markets" },
    {
      title: t("Technology", "Технологии"),
      items: [
        ["#core", "CORE", t("Intelligence architecture", "Архитектура системы")],
        ["#sentinel", "SENTINEL", t("Risk observation", "Наблюдение за риском")],
        ["#next", "VETO NEXT", t("Research directions", "Направления исследований")],
      ],
    },
    {
      title: t("Research", "Исследования"),
      items: [
        ["#labs", "VETO LABS", t("Published research", "Публикации")],
        [
          "/academy/evidence",
          t("Methodology", "Методология"),
          t("Reproduce a study", "Проверка результатов"),
        ],
        [
          "/academy/discovery",
          t("Model discovery", "Отбор моделей"),
          t("Holdout testing", "Отложенная выборка"),
        ],
      ],
    },
    { title: t("Pricing", "Тарифы"), to: "#veto-pricing" },
  ] as const;
  const menu = (
    <nav aria-label={t("Main menu", "Главное меню")}>
      {groups.map((g, i) =>
        "to" in g ? (
          <a key={i} href={url(g.to)} onClick={close}>
            {g.title}
          </a>
        ) : (
          <div key={i}>
            <button
              aria-expanded={group === i}
              onClick={(e) => {
                toggle.current = e.currentTarget;
                open(group === i ? -1 : i);
              }}
            >
              {g.title}
              <ChevronDown size={14} />
            </button>
            {group === i && (
              <div className="g-drop">
                {g.items.map(([href, name, desc, icon]) => (
                  <a href={url(href)} key={href} onClick={close}>
                    {icon && (
                      <div className={"g-mini mini-" + name.split(" ")[0]} aria-hidden>
                        {icon}
                      </div>
                    )}
                    <strong>
                      {name} <ArrowUpRight size={16} />
                    </strong>
                    <small>{desc}</small>
                  </a>
                ))}
              </div>
            )}
          </div>
        ),
      )}
    </nav>
  );
  const launch = (
    <Action primary href="/veto-charts">
      {t("Launch VETO", "Открыть VETO")}
    </Action>
  );
  return (
    <header ref={header} className="g-nav">
      <div className="g-wrap">
        <a href="#home" aria-label="VETO" onClick={close}>
          <Logo />
        </a>
        <div className="g-wide">{!mobile && menu}</div>
        <div className="g-account">
          <div className="g-wide">
            {languages}
            {login}
          </div>
          {launch}
          <button
            className="g-burger g-icon"
            aria-label={t("Menu", "Меню")}
            aria-expanded={mobile}
            onClick={(e) => {
              e.currentTarget.focus();
              open(-1);
              show(true);
            }}
          >
            <Menu />
          </button>
        </div>
        {mobile && (
          <Modal close={close} title="VETO" style="g-menu">
            {menu}
            <div className="g-row">
              {languages}
              {login}
            </div>
            {launch}
          </Modal>
        )}
      </div>
    </header>
  );
}

function Hero({ paused, pause }: { paused: boolean; pause: () => void }) {
  const { ru, t } = useG();
  return (
    <section className="g-hero" id="home" data-scene="01" aria-labelledby="g-title">
      <Trajectories />
      <div className="g-wrap">
        <div className="g-kicker">
          {t("The financial intelligence OS", "Операционная система финансового анализа")}
        </div>
        <h1 id="g-title">
          {ru ? (
            <>
              УВИДЕТЬ <br />
              БОЛЬШЕ,
              <br /> ЧЕМ ЦЕНУ
            </>
          ) : (
            <>
              SEE BEYOND <br />
              PRICE
            </>
          )}
          <span>.</span>
        </h1>
        <p className="g-belief">
          {t("Every decision needs evidence.", "Каждое решение требует доказательств.")}
        </p>
        <p className="g-summary">
          {t(
            "Professional charts. Financial intelligence. Quantitative research. One connected platform.",
            "Профессиональные графики, финансовый анализ и количественные исследования на одной платформе.",
          )}
        </p>
        <div className="g-actions">
          <Action primary href="/veto-charts">
            {t("Launch VETO", "Открыть VETO")}
          </Action>
          <a className="g-action" href="#capabilities">
            {t("Explore VETO", "Изучить VETO")}
            <ArrowDown size={17} />
          </a>
        </div>
      </div>
      <div className="g-wrap g-bottom">
        <a href="#capabilities">
          <ArrowDown size={16} />
          {t("Scroll to explore", "Листайте вниз")}
        </a>
        <div>
          <strong>01</strong>
          <i />
          17
          <button
            className="g-icon"
            aria-label={
              paused
                ? t("Play motion", "Включить анимацию")
                : t("Pause motion", "Приостановить анимацию")
            }
            onClick={pause}
          >
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        </div>
      </div>
    </section>
  );
}

export function GenesisIII({ initialClose }: { initialClose: 0 | 1 | 2 }) {
  const { locale } = useI18n();
  const [signed, setSigned] = useState(false);
  const [paused, freeze] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    let off: (() => void) | undefined;
    const id = setTimeout(() => {
      void import("@/lib/veto-charts-identity")
        .then(({ vetoChartsSupabase }) => {
          if (!el.isConnected) return;
          const auth = vetoChartsSupabase()?.auth;
          const sub = auth?.onAuthStateChange((_e, s) => setSigned(!!s)).data.subscription;
          off = () => sub?.unsubscribe();
        })
        .catch(() => setSigned(false));
    }, 650);
    const io =
      window.IntersectionObserver &&
      new IntersectionObserver((entries) =>
        entries.forEach((e) => e.target.classList.toggle("g-in", e.isIntersecting)),
      );
    el.querySelectorAll("[data-scene]").forEach((s) => io?.observe(s));
    return () => {
      io?.disconnect();
      clearTimeout(id);
      off?.();
    };
  }, []);
  return (
    <Context.Provider value={{ ru: locale === "ru", signed }}>
      <div
        className="g3"
        data-veto-contrast-optout=""
        data-paused={paused}
        lang={locale}
        ref={host}
        onClick={(e) => {
          const node = (e.target as Element).closest("button,a,summary");
          if (node) {
            const target = node.getAttribute("href")?.split("?")[0];
            track(
              target === "/register"
                ? "registration"
                : target === "/veto-charts"
                  ? "launch"
                  : target === "#veto-pricing"
                    ? "pricing"
                    : "scene_" +
                      (node.closest("[data-scene]")?.getAttribute("data-scene") ?? "navigation"),
            );
          }
        }}
      >
        <Navigation />
        <main>
          <Hero paused={paused} pause={() => freeze(!paused)} />
          <Discovery initialClose={initialClose} />
          <Engineering />
          <Membership />
        </main>
      </div>
    </Context.Provider>
  );
}
