import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, Download, Feather,
  Fingerprint, Heart, LockKeyhole, Quote, Share2, ShieldCheck, Sparkles, Users2,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useI18n } from "@/lib/i18n";
import "../veto-genesis.css";
import "../veto-genesis-evolution.css";
import { GenesisCoCreate } from "@/components/public/genesis-co-create";
import { GenesisPublicGallery } from "@/components/public/genesis-public-gallery";
import { GenesisLivingOrb } from "@/components/public/genesis-living-orb";
import { GenesisMotionCard } from "@/components/public/genesis-motion-card";
import { GenesisStarCeremony } from "@/components/public/genesis-star-ceremony";
import "../genesis-cinematic-hero.css";

export const Route = createFileRoute("/genesis")({
  head: () => ({
    meta: [
      { title: "VETO GENESIS — The First 10,000" },
      { name: "description", content: "The first 10,000 voices behind VETO. Leave the lesson, rule or belief you wish you had known earlier. Preview your card for free." },
      { property: "og:title", content: "VETO GENESIS — Some lessons cost more than money." },
      { property: "og:description", content: "Your hardest lesson. A generation of better decisions. Explore the first VETO Genesis concept." },
    ],
  }),
  component: GenesisPage,
});

type Category = "lesson" | "rule" | "belief" | "advice";
type DraftCard = { category: Category; message: string; author: string };

const EXAMPLES: Array<{ category: Category; ru: string; en: string }> = [
  {
    category: "lesson",
    ru: "Я потерял больше денег, пытаясь отыграться, чем на самой неудачной сделке.",
    en: "I lost more trying to win it back than I did on the losing trade itself.",
  },
  {
    category: "rule",
    ru: "Если я не могу объяснить риск до входа, я не имею права открывать сделку.",
    en: "If I cannot explain the risk before entering, I have no reason to take the trade.",
  },
  {
    category: "belief",
    ru: "Сильный инвестор не тот, кто всегда прав, а тот, кто способен пережить свою неправоту.",
    en: "A strong investor is not always right. They survive being wrong.",
  },
  {
    category: "advice",
    ru: "Начни с того, сколько готов потерять. Возможность заработать подождёт.",
    en: "Start with what you can afford to lose. The chance to make money can wait.",
  },
];

function categoryName(category: Category, ru: boolean) {
  if (category === "lesson") return ru ? "Урок" : "The lesson";
  if (category === "rule") return ru ? "Правило" : "The rule";
  if (category === "advice") return ru ? "Совет" : "The advice";
  return ru ? "Убеждение" : "The belief";
}

function exportPng(card: DraftCard) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const context = canvas.getContext("2d");
  if (!context) return false;
  context.fillStyle = "#0d1015";
  context.fillRect(0, 0, 1080, 1350);
  context.fillStyle = "#171b21";
  context.fillRect(50, 50, 980, 1250);
  context.strokeStyle = "#454044";
  context.lineWidth = 2;
  context.strokeRect(50, 50, 980, 1250);
  context.fillStyle = "#f07063";
  context.fillRect(100, 100, 70, 7);
  context.textBaseline = "top";
  context.font = "700 35px Arial, sans-serif";
  context.fillStyle = "#f6f2ec";
  context.fillText("VETO / GENESIS", 100, 147);
  context.font = "24px Arial, sans-serif";
  context.fillStyle = "#b2a7a3";
  context.fillText("THE FIRST 10,000  ·  CONCEPT PREVIEW", 100, 214);
  context.strokeStyle = "#393d46";
  context.beginPath();
  context.moveTo(100, 275);
  context.lineTo(980, 275);
  context.stroke();
  context.fillStyle = "#f07063";
  context.font = "700 25px Arial, sans-serif";
  context.fillText(categoryName(card.category, false).toUpperCase(), 100, 332);
  context.fillStyle = "#f8f3ed";
  context.font = "600 56px Arial, sans-serif";
  const words = card.message.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const proposal = line ? line + " " + word : word;
    if (context.measureText(proposal).width > 842 && line) {
      lines.push(line);
      line = word;
    } else {
      line = proposal;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 11).forEach((value, i) => context.fillText(value, 100, 424 + 73 * i));
  context.strokeStyle = "#393d46";
  context.beginPath();
  context.moveTo(100, 1139);
  context.lineTo(980, 1139);
  context.stroke();
  context.font = "26px Arial, sans-serif";
  context.fillStyle = "#f0e8e1";
  context.fillText(card.author || "Anonymous", 100, 1172);
  context.font = "23px Arial, sans-serif";
  context.fillStyle = "#a5a9b2";
  context.fillText("PREVIEW · NOT REGISTERED OR PAID", 100, 1230);
  const anchor = document.createElement("a");
  anchor.download = "veto-genesis-preview.png";
  anchor.href = canvas.toDataURL("image/png");
  anchor.click();
  return true;
}

function GenesisPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [category, setCategory] = useState<Category>("lesson");
  const [message, setMessage] = useState("");
  const [author, setAuthor] = useState("");
  const [card, setCard] = useState<DraftCard | null>(null);
  const [ceremonySequence, setCeremonySequence] = useState(0);
  const [ceremonyOpen, setCeremonyOpen] = useState(false);
  const closeCeremony = useCallback(() => setCeremonyOpen(false), []);
  const [feedback, setFeedback] = useState("");
  const [expandedExample, setExpandedExample] = useState(0);
  const prompt: Record<Category, { ru: string; en: string }> = {
    lesson: { ru: "Какой урок стоил тебе дороже всего?", en: "Which lesson cost you the most?" },
    rule: { ru: "Какое правило ты больше никогда не нарушишь?", en: "Which rule will you never break again?" },
    belief: { ru: "Во что ты веришь, даже если остальные не согласны?", en: "What do you believe even when others disagree?" },
    advice: { ru: "Что бы ты посоветовал себе в самом начале?", en: "What would you tell yourself at the beginning?" },
  };
  const valid = message.trim().length >= 20 && message.trim().length <= 280;
  const copied = feedback === "copied";
  const copy = {
    nav: ru ? "Коллекция" : "The collection",
    create: ru ? "Создать карточку" : "Create your card",
    story: ru ? "История проекта" : "Our story",
    intro: ru ? "VETO GENESIS / СОЗВЕЗДИЕ МЫШЛЕНИЯ" : "VETO GENESIS / THE CONSTELLATION OF MINDS",
    heroA: ru ? "Некоторые идеи" : "Some ideas",
    heroB: ru ? "переживают рынки." : "outlive markets.",
    desc: ru ? "Рынки меняются. Настоящие принципы остаются. Исследуй идеи выдающихся инвесторов и трейдеров, а затем зажги собственную звезду — мысль, которую стоит передать дальше." : "Markets change. Great principles endure. Explore the thinking of extraordinary investors and traders — then illuminate your own idea, something worth passing on.",
    primary: ru ? "Зажечь свою звезду" : "Light your star",
    secondary: ru ? "Исследовать созвездие" : "Explore the constellation",
    nonLaunch: ru ? "ПРЕДПРОСМОТР · ВЗНОСЫ НЕ ПРИНИМАЮТСЯ" : "CONCEPT PREVIEW · PAYMENTS NOT OPEN",
    howTitle: ru ? "Не очередная цитата. Твой след." : "Not another quote. Your mark.",
    howBody: ru ? "Можно поделиться опытом, а можно предложить то, чего не хватает рынку. Оба способа бесплатны. Genesis — будущая коллекция первых сторонников продукта." : "Share a lesson worth remembering or propose something the market still needs. Both paths are free. Genesis may later recognize early supporters.",
    editorHeading: ru ? "Один опыт, который стоит передать дальше." : "One thing worth passing on.",
    editorIntro: ru ? "Выбери вопрос, ответь своими словами и получи карточку." : "Choose a question. Give your answer. Make a card.",
    fieldName: ru ? "Имя или псевдоним" : "Name or alias",
    fieldMessage: ru ? "Твоя мысль" : "Your thought",
    privacy: ru ? "Этот прототип ничего не публикует. Имя и текст используются только для предпросмотра в браузере." : "This prototype does not publish anything. Your name and words are used only to preview the card in your browser.",
    save: ru ? "Создать мою карточку" : "Make my preview card",
    preview: ru ? "Моя карточка" : "Your card",
    pending: ru ? "ЛИЧНОЕ · ПРЕДПРОСМОТР" : "PERSONAL · PREVIEW ONLY",
    anon: ru ? "Анонимный участник" : "Anonymous contributor",
    copy: ru ? "Поделиться текстом" : "Share the message",
    png: ru ? "Сохранить PNG" : "Save PNG",
    generic: ru ? "Напиши хотя бы 20 символов, чтобы создать карточку." : "Write at least 20 characters to make a card.",
    examples: ru ? "Что люди могли бы оставить" : "What people could leave",
    examplesDesc: ru ? "Примеры форматов, а не реальные участники или оплаченные места." : "Concept examples, not real members or paid places.",
    genesis: ru ? "Стать частью первого поколения." : "Be part of the first generation.",
    fund: ru ? "Genesis — будущая возможность поддержать коммерческую разработку VETO. Идеи предлагаются бесплатно: поддержка не покупает голосов, обещаний реализации или место в roadmap. Это не инвестиция и не обещание прибыли." : "Genesis may fund commercial VETO development. Ideas are free to propose; support never buys votes, promised implementation or roadmap priority. No equity or profit promise.",
    support: ru ? "Поддержать создание VETO" : "Support the making of VETO",
    supporter: ru ? "Genesis Supporter" : "Genesis Supporter",
    patron: ru ? "Founding Member" : "Founding Member",
    label: ru ? "Концепция участия" : "Planned offering",
    notYet: ru ? "Скоро · оплата закрыта" : "Coming later · no payments",
    planned: ru ? "Пока нельзя купить: нет подтверждённой оплаты и выдачи статуса." : "Not available for purchase until verified payment and membership issuance are ready.",
    built: ru ? "Создано на базе VETO Decision Intelligence. Не является инвестиционным советом." : "Part of VETO Decision Intelligence. Not investment advice.",
  };

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    if (!valid) {
      setFeedback("invalid");
      return;
    }
    setCard({ category, message: message.trim(), author: author.trim().slice(0, 50) || (ru ? "Анонимный участник" : "Anonymous contributor") });
    setCeremonySequence(prev => prev + 1);
    setCeremonyOpen(true);
    // Bring the actual star-birth scene into view instead of leaving users looking at a form.
    requestAnimationFrame(() => document.getElementById("genesis-heading")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "center",
    }));
  }

  async function shareCard() {
    if (!card) return;
    const content = card.message + "\n— " + card.author + "\nVETO GENESIS (concept preview): " + window.location.origin + "/genesis";
    try {
      if (navigator.share) await navigator.share({ title: "VETO GENESIS", text: content });
      else if (navigator.clipboard) await navigator.clipboard.writeText(content);
      else throw new Error("SHARE_UNAVAILABLE");
      setFeedback("copied");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback("share-failed");
    }
  }

  return <div className="vg-page">
    <PublicNav />
    <div className="vg-subnav">
      <Link to="/" className="vg-back"><ArrowLeft size={15} /> VETO</Link>
      <span className="vg-wordmark">GENESIS<span className="vg-point">.</span></span>
      <nav aria-label="Genesis sections">
        <a href="#genesis-gallery">{copy.nav}</a>
        <a href="#genesis-build">{ru ? "Создать с нами" : "Build with us"}</a>
        <a href="#genesis-mission">{copy.story}</a>
      </nav>
    </div>

    <main>
      <section className="vg-hero" aria-labelledby="genesis-heading">
        <div className="vg-hero-copy">
          <span className="vg-eyebrow"><span className="vg-red-dot" /> {copy.intro}</span>
          <h1 id="genesis-heading">{copy.heroA}<br/><em className="vg-hero-heading-accent">{copy.heroB}</em></h1>
          <p>{copy.desc}</p>
          <div className="vg-actions">
            <a href="#genesis-create" className="vg-button vg-button-primary">{copy.primary}<ArrowRight size={18}/></a>
            <a href="#genesis-minds" className="vg-button vg-button-ghost">{copy.secondary}<ArrowUpRight size={17}/></a>
          </div>
          <div className="vg-hero-manifesto">
            <span>THE IDEA / 01</span>
            <p>{ru ? <>Мы помним не каждую сделку. <strong>Мы помним решения, которые изменили нас.</strong></> : <>We don't remember every trade. <strong>We remember the decisions that changed us.</strong></>}</p>
          </div>
          <div className="vg-hero-meta"><span><LockKeyhole size={13}/>{copy.nonLaunch}</span></div>
        </div>
        <GenesisLivingOrb ru={ru} personalStar={card} />
        <a href="#genesis-mission" className="vg-hero-scroll">{ru ? "ОТКРЫТЬ ИСТОРИЮ" : "DISCOVER THE STORY"} <ArrowDown size={15}/></a>
        {ceremonyOpen && <GenesisStarCeremony key={ceremonySequence}
          star={card} sequence={ceremonySequence} ru={ru} onClose={closeCeremony} />}
      </section>

      <section className="vg-entry-paths" aria-label={ru ? "Выберите, как участвовать" : "Choose how to participate"}>
        <a className="vg-entry-path vg-entry-path-story" href="#genesis-create"><span className="vg-label">01 / LEAVE YOUR MARK</span><h2>{ru ? "Поделись тем, что понял." : "Share what you learned."}</h2><p>{ru ? "Уроки, советы, правила и мысли, которые другие захотят сохранить." : "Lessons, advice, rules and ideas worth saving and sharing."}</p><span className="vg-path-action">{ru ? "Создать свою карточку" : "Make your card"} <ArrowUpRight size={17}/></span></a>
        <a className="vg-entry-path vg-entry-path-build" href="#genesis-build"><span className="vg-label">02 / BUILD WITH US</span><h2>{ru ? "Помоги построить VETO." : "Help shape VETO."}</h2><p>{ru ? "Чего не хватает трейдерам? Какую проблему нам стоит решить? Предложи свою идею." : "What do traders actually need? Which problem should we solve? Propose an idea."}</p><span className="vg-path-action">{ru ? "Предложить улучшение" : "Suggest an improvement"} <ArrowUpRight size={17}/></span></a>
      </section>

      <section className="vg-intro" id="genesis-mission">
        <span className="vg-label">01 / THE IDEA</span>
        <div><h2>{copy.howTitle}</h2><p>{copy.howBody}</p></div>
        <div className="vg-three"><span><Feather size={21}/>{ru ? "Напиши одну честную мысль" : "Write one honest thought"}</span><span><Fingerprint size={21}/>{ru ? "Создай свою карточку" : "Make your own card"}</span><span><Users2 size={21}/>{ru ? "Передай вопрос другому" : "Pass the question along"}</span></div>
      </section>

      <section className="vg-create" id="genesis-create">
        <div className="vg-section-head"><div><span className="vg-label">02 / LEAVE YOUR MARK</span><h2>{copy.editorHeading}</h2><p>{copy.editorIntro}</p></div><span className="vg-side-stamp">ONE IDEA. ONE HUMAN.</span></div>
        <div className="vg-create-grid">
          <form className="vg-editor" onSubmit={submit}>
            <div className="vg-editor-top"><span className="vg-label">{ru ? "Выбери формат" : "Choose your form"}</span><span>01 — 04</span></div>
            <div className="vg-categories" role="group" aria-label={ru ? "Категория" : "Category"}>
              {(["lesson", "rule", "belief", "advice"] as Category[]).map((entry) => <button key={entry} type="button" aria-pressed={category === entry} className={category === entry ? "vg-category active" : "vg-category"} onClick={() => { setCategory(entry); setCard(null); }}>{categoryName(entry, ru)}</button>)}
            </div>
            <p className="vg-question-focus"><Quote size={15}/>{prompt[category][ru ? "ru" : "en"]}</p>
            <label htmlFor="vg-message">{copy.fieldMessage}</label>
            <textarea id="vg-message" maxLength={280} minLength={20} rows={5} value={message} onChange={(event) => { setMessage(event.target.value); setCard(null); setFeedback(""); }} placeholder={ru ? "Я понял слишком поздно, что..." : "I learned too late that..."} required/>
            <div className="vg-editor-counter"><span>{ru ? "20–280 символов" : "20–280 characters"}</span><span>{message.length}/280</span></div>
            <label htmlFor="vg-author">{copy.fieldName}</label>
            <input id="vg-author" type="text" maxLength={50} value={author} onChange={event => { setAuthor(event.target.value); setCard(null); }} placeholder={copy.anon} autoComplete="nickname"/>
            <p className="vg-local-note"><ShieldCheck size={15}/>{copy.privacy}</p>
            <button type="submit" className="vg-button vg-button-primary vg-editor-submit">{copy.save}<ArrowRight size={18}/></button>
            {feedback === "invalid" && <p role="alert" className="vg-validation">{copy.generic}</p>}
          </form>

          <div className="vg-card-column" id="genesis-preview">
            <div className="vg-preview-heading"><span className="vg-label">{copy.preview}</span><span className="vg-preview-status"><span />{copy.pending}</span></div>
            <article className="vg-collectible" aria-label={copy.preview}>
              <div className="vg-collectible-top"><span className="vg-collectible-brand">VETO<span> / GENESIS</span></span><span>PREVIEW / 0000</span></div>
              <span className="vg-collectible-kind">{categoryName(card?.category || category, false).toUpperCase()}</span>
              <Quote size={27} className="vg-quote"/>
              <blockquote>{card?.message || message || EXAMPLES[expandedExample]?.[ru ? "ru" : "en"]}</blockquote>
              <div className="vg-card-foot"><span>{card?.author || author || copy.anon}</span><span>NOT REGISTERED</span></div>
            </article>
            <div className="vg-share-actions">
              <button type="button" onClick={shareCard} disabled={!card} className="vg-button vg-button-ghost"><Share2 size={17}/>{copy.copy}</button>
              <button type="button" onClick={() => card && exportPng(card)} disabled={!card} className="vg-button vg-button-ghost"><Download size={17}/>{copy.png}</button>
            </div>
            {copied && <p className="vg-feedback" role="status"><Check size={14}/>{ru ? "Готово. Текст можно отправить друзьям." : "Ready to share with friends."}</p>}
            {feedback === "share-failed" && <p className="vg-validation" role="status">{ru ? "Функция отправки недоступна. Сохраните PNG вместо неё." : "Sharing is unavailable. Try saving your PNG instead."}</p>}
            {card&&<a href="#genesis-heading" className="vg-your-star-jump"><Sparkles size={15}/>{ru?"Найти мою звезду на сфере":"Find my star in the globe"}<ArrowUpRight size={15}/></a>}
            <p className="vg-watermark">{ru ? "Номер Genesis присваивается только после будущей подтверждённой покупки. Эта карточка — бесплатный личный предпросмотр." : "A Genesis number would only be assigned after a future verified purchase. This is a free private preview."}</p>
          </div>
        </div>
        {card&&<div id="genesis-motion" className="vg-motion-anchor"><GenesisMotionCard star={card} ru={ru}/></div>}
      </section>

      <GenesisCoCreate ru={ru} />
      <GenesisPublicGallery ru={ru} />

      <section className="vg-examples" id="genesis-collection">
        <div className="vg-section-head"><div><span className="vg-label">05 / WORDS THAT STAY</span><h2>{copy.examples}</h2><p>{copy.examplesDesc}</p></div><span className="vg-side-stamp">EXAMPLE COLLECTION</span></div>
        <div className="vg-example-grid">{EXAMPLES.map((item, index) => <button type="button" onClick={() => setExpandedExample(index)} className={expandedExample === index ? "vg-example vg-example-selected" : "vg-example"} key={item.category}>
          <span>{String(index + 1).padStart(2, "0")} / {categoryName(item.category, false).toUpperCase()}</span>
          <strong>“{ru ? item.ru : item.en}”</strong>
          <small>CONCEPT EXAMPLE <ArrowUpRight size={14}/></small>
        </button>)}</div>
      </section>

      <section className="vg-founders">
        <div className="vg-founders-heading"><span className="vg-label">06 / THE FOUNDING COLLECTION</span><h2>{copy.genesis}</h2><p>{copy.fund}</p></div>
        <div className="vg-tier-grid">
          <article className="vg-tier"><div className="vg-tier-label"><Heart size={18}/> {copy.label}</div><h3>{copy.supporter}</h3><div className="vg-tier-price">$9 <small>{ru ? "разово, планируется" : "one-time, planned"}</small></div><p>{ru ? "Уникальный номер после подтверждённого взноса, персональная страница и карточка первого поколения." : "A unique number after verified payment, a public founding page and a first-generation card."}</p><button disabled type="button">{copy.notYet}<LockKeyhole size={15}/></button></article>
          <article className="vg-tier"><div className="vg-tier-label"><Sparkles size={18}/> {copy.label}</div><h3>{copy.patron}</h3><div className="vg-tier-price">$29 <small>{ru ? "разово, планируется" : "one-time, planned"}</small></div><p>{ru ? "Статус раннего участника, публичная карточка и участие в опросах о развитии VETO. Без обещаний прибыли." : "Early supporter status, a public card and a voice in future product surveys. No promise of profits."}</p><button disabled type="button">{copy.notYet}<LockKeyhole size={15}/></button></article>
        </div>
        <p className="vg-founders-disclaimer"><ShieldCheck size={16}/>{copy.planned}</p>
      </section>

      <footer className="vg-footer"><span>VETO <span>/</span> GENESIS</span><p>{copy.built}</p><div><Link to="/live">{ru ? "VETO LIVE" : "VETO LIVE"}<ArrowUpRight size={14}/></Link><Link to="/pricing">VETO PRO<ArrowUpRight size={14}/></Link></div></footer>
    </main>
  </div>;
}
