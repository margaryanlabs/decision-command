import { useEffect, useState, type FormEvent } from "react";
import { GenesisIntake } from "@/components/public/genesis-intake";
import { ArrowRight, ArrowUpRight, Check, ClipboardCopy, Compass, Download, Lightbulb, MessageSquareText, ShieldCheck, Sparkles, WandSparkles } from "lucide-react";

type Kind = "missing" | "feature" | "future";
type Proposal = { kind: Kind; problem: string; suggestion: string; author: string; updatedAt: string };
const STORAGE_KEY = "veto-genesis-private-idea-v1";
const KINDS: Array<{ key: Kind; number: string; en: string; ru: string; enQuestion: string; ruQuestion: string }> = [
  { key: "missing", number: "01", en: "What's missing?", ru: "Чего не хватает?", enQuestion: "Which trading problem still feels unsolved?", ruQuestion: "Какую проблему трейдеров никто нормально не решил?" },
  { key: "feature", number: "02", en: "Build this next", ru: "Что создать?", enQuestion: "What should VETO build or improve next?", ruQuestion: "Что VETO должен построить или улучшить?" },
  { key: "future", number: "03", en: "Imagine if...", ru: "А если бы...", enQuestion: "What should an intelligence system do that no tool does today?", ruQuestion: "Что должна уметь система, чего пока нет в других инструментах?" },
];
const EXAMPLES: Array<{titleRu:string;titleEn:string;problemRu:string;problemEn:string;solutionRu:string;solutionEn:string;kind:Kind}>=[
  {
    titleRu:"Объяснять отказ",titleEn:"Explain the refusal",kind:"missing",
    problemRu:"В большинстве терминалов непонятно, почему именно сейчас опасно входить в сделку.",
    problemEn:"Most terminals cannot explain exactly why entering right now is risky.",
    solutionRu:"Показывать три главные причины WAIT или VETO с источником и условием пересмотра.",
    solutionEn:"Show the top three reasons for WAIT or VETO, each with evidence and a reconsideration condition.",
  },
  {
    titleRu:"Ловить торговлю из злости",titleEn:"Catch revenge trading",kind:"feature",
    problemRu:"После убытка трейдер может резко увеличить риск, даже если рынок не изменился.",
    problemEn:"After a loss, traders may sharply increase risk even though the market has not changed.",
    solutionRu:"Добавить добровольное правило паузы, если серия убытков и размер сделки превышают личный порог.",
    solutionEn:"Offer an opt-in cooling-off rule when a losing streak and position size exceed a personal threshold.",
  },
  {
    titleRu:"Проверять план до рынка",titleEn:"Stress-test before entry",kind:"future",
    problemRu:"Люди оценивают идею только по потенциальной прибыли и недооценивают плохие сценарии.",
    problemEn:"People judge a trade by potential profit and underestimate bad scenarios.",
    solutionRu:"Прежде чем допустить сделку, VETO моделирует плохой сценарий и показывает возможные последствия для портфеля.",
    solutionEn:"Before permitting a trade, VETO simulates a bad scenario and illustrates possible portfolio consequences.",
  },
];

function downloadText(proposal: Proposal) {
  const text = [
    "VETO GENESIS / BUILD WITH US",
    "PRIVATE DRAFT - NOT SUBMITTED",
    "Category: " + proposal.kind,
    "Author: " + proposal.author,
    "Problem: " + proposal.problem,
    "Proposal: " + proposal.suggestion,
    "Last drafted: " + proposal.updatedAt,
    "",
    "This export is a personal local draft, not proof of a server submission.",
  ].join("\n");
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "veto-genesis-idea.txt";
  anchor.click();
  URL.revokeObjectURL(url);
}

export function GenesisCoCreate({ru}:{ru:boolean}) {
  const [kind,setKind]=useState<Kind>("missing");
  const [problem,setProblem]=useState("");
  const [suggestion,setSuggestion]=useState("");
  const [author,setAuthor]=useState("");
  const [draft,setDraft]=useState<Proposal|null>(null);
  const [message,setMessage]=useState<"saved"|"copied"|"invalid"|"failed"|"">("");
  const selected=KINDS.find(x=>x.key===kind)!;
  useEffect(()=>{
    try {
      const saved=localStorage.getItem(STORAGE_KEY);
      if(!saved)return;
      const parsed:unknown=JSON.parse(saved);
      if(!parsed||typeof parsed!=="object")return;
      const p=parsed as Record<string,unknown>;
      if(!["missing","feature","future"].includes(String(p["kind"])) || typeof p["problem"]!=="string" || typeof p["suggestion"]!=="string" || typeof p["author"]!=="string" || typeof p["updatedAt"]!=="string")return;
      if(p["problem"].length>360 || p["suggestion"].length>600 || p["author"].length>60)return;
      const proposal=parsed as Proposal;
      setKind(proposal.kind);setProblem(proposal.problem);setSuggestion(proposal.suggestion);setAuthor(proposal.author);setDraft(proposal);
    } catch {/* Storage is optional. */}
  },[]);

  function useExample(example:typeof EXAMPLES[number]) {
    setKind(example.kind);
    setProblem(ru?example.problemRu:example.problemEn);
    setSuggestion(ru?example.solutionRu:example.solutionEn);
    setDraft(null);setMessage("");
    document.getElementById("vg-build-form")?.scrollIntoView({behavior:"smooth",block:"center"});
  }
  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const issue=problem.trim(),fix=suggestion.trim();
    if(issue.length<20||fix.length<20||issue.length>360||fix.length>600){setMessage("invalid");return;}
    const current:Proposal={kind,problem:issue,suggestion:fix,author:author.trim().slice(0,60)||(ru?"Анонимный автор":"Anonymous creator"),updatedAt:new Date().toISOString()};
    setDraft(current);
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(current));setMessage("saved");}
    catch{setMessage("failed");}
  }
  async function copyIdea() {
    if(!draft)return;
    const content=`VETO GENESIS / IDEA DRAFT\n\n${draft.problem}\n\n${draft.suggestion}\n\nBy ${draft.author}\n\nPrivate preview — not submitted. ${window.location.origin}/genesis`;
    try{
      if(navigator.share)await navigator.share({title:"VETO Genesis / Build with us",text:content});
      else if(navigator.clipboard)await navigator.clipboard.writeText(content);
      else throw Error("NO_SHARE");
      setMessage("copied");
    }catch(error){if(error instanceof DOMException&&error.name==="AbortError")return;setMessage("failed");}
  }

  return <section className="vg-build" id="genesis-build">
    <div className="vg-build-head">
      <div>
        <span className="vg-label">04 / BUILD WITH US</span>
        <h2>{ru?"Не просто следи за будущим VETO. Влияй на идеи.":"Don't just watch VETO evolve. Bring an idea."}</h2>
        <p>{ru?"Трейдеры знают свои проблемы лучше любого продуктового менеджера. Нам нужны не только красивые цитаты, но и конкретные вещи, которые стоит исправить или создать.":"Traders know their own frustrations. We want to hear not just memorable lessons, but concrete problems worth solving and ideas worth exploring."}</p>
      </div>
      <div className="vg-build-seal" aria-hidden="true"><WandSparkles size={28}/><span>OPEN<br/>IDEAS</span></div>
    </div>
    <div className="vg-build-questions" role="group" aria-label={ru?"Тип предложения":"Suggestion type"}>
      {KINDS.map(item=><button type="button" key={item.key} aria-pressed={kind===item.key} onClick={()=>{setKind(item.key);setDraft(null);setMessage("");}} className={kind===item.key?"vg-build-question vg-build-question-active":"vg-build-question"}>
        <span>{item.number} / {ru?item.ru:item.en}</span>
        <strong>{ru?item.ruQuestion:item.enQuestion}</strong>
        <ArrowUpRight size={18}/>
      </button>)}
    </div>
    <div className="vg-build-workspace">
      <form id="vg-build-form" className="vg-build-form" onSubmit={save}>
        <div className="vg-build-form-heading"><span className="vg-label">{ru?"НАПИШИ СВОЁ":"YOUR IDEA"}</span><span>{selected.number} / 03</span></div>
        <h3>{ru?selected.ruQuestion:selected.enQuestion}</h3>
        <label htmlFor="vg-build-problem">{ru?"Проблема или неудобство":"The problem or unmet need"} <small>{problem.length}/360</small></label>
        <textarea id="vg-build-problem" required minLength={20} maxLength={360} rows={4} value={problem} onChange={e=>{setProblem(e.target.value);setDraft(null);setMessage("");}} placeholder={ru?"Что сейчас мешает трейдерам? Опиши конкретную ситуацию.":"What is frustrating? Describe a concrete situation."}/>
        <label htmlFor="vg-build-solution">{ru?"Твоё предложение":"What would you change?"} <small>{suggestion.length}/600</small></label>
        <textarea id="vg-build-solution" required minLength={20} maxLength={600} rows={5} value={suggestion} onChange={e=>{setSuggestion(e.target.value);setDraft(null);setMessage("");}} placeholder={ru?"Какой инструмент, проверка или улучшение могли бы помочь?":"What feature, check or change could help?"}/>
        <label htmlFor="vg-build-author">{ru?"Имя или псевдоним (необязательно)":"Name or alias (optional)"}</label>
        <input id="vg-build-author" maxLength={60} value={author} onChange={e=>{setAuthor(e.target.value);setDraft(null);}} placeholder={ru?"Твой псевдоним":"Your alias"}/>
        <p className="vg-build-private"><ShieldCheck size={17}/>{ru?"Сейчас это личный черновик: он сохраняется только в твоём браузере. Никуда не отправляется и не участвует в реальном голосовании.":"This is a private draft saved only in your browser, not a submitted idea or a real vote."}</p>
        <button type="submit" className="vg-button vg-button-primary vg-build-save">{ru?"Сформировать предложение":"Create my proposal"} <ArrowRight size={17}/></button>
        {message==="invalid"&&<p className="vg-validation" role="alert">{ru?"Для обоих полей нужно минимум 20 символов.":"Please write at least 20 characters in both fields."}</p>}
        {message==="failed"&&<p className="vg-validation" role="status">{ru?"Не удалось сохранить или поделиться. Можно скопировать текст вручную.":"Could not save or share. You can manually copy your text."}</p>}
      </form>
      <div className="vg-build-output">
        <div className="vg-build-output-heading"><span className="vg-label">{ru?"КАК УВИДЯТ ТВОЮ ИДЕЮ":"HOW YOUR IDEA LOOKS"}</span><span>{ru?"ПРИВАТНЫЙ ЧЕРНОВИК":"PRIVATE DRAFT"}</span></div>
        <div className="vg-build-idea-card">
          <div className="vg-build-idea-top"><span>VETO / IDEA LAB</span><span>NOT SUBMITTED</span></div>
          <div className="vg-build-idea-symbol"><Compass size={25}/></div>
          <span className="vg-build-idea-kind">{(draft?KINDS.find(x=>x.key===draft.kind):selected)?.[ru?"ru":"en"]}</span>
          <h3>{draft?.problem||problem||(ru?"Каждый большой продукт начинается с одного неудобства.":"Every meaningful product begins with something missing.")}</h3>
          <div className="vg-build-idea-proposal"><span>{ru?"ПРЕДЛОЖЕНИЕ":"PROPOSED CHANGE"}</span><p>{draft?.suggestion||suggestion||(ru?"Как бы ты это исправил?":"What would you change?")}</p></div>
          <div className="vg-build-idea-foot"><span>{draft?.author||author||(ru?"Анонимный автор":"Anonymous creator")}</span><span>{ru?"НЕТ РЕЙТИНГА · НЕТ ГОЛОСОВ":"NO VOTES · NO RANK"}</span></div>
        </div>
        <div className="vg-build-output-actions">
          <button type="button" className="vg-button vg-button-ghost" disabled={!draft} onClick={copyIdea}><ClipboardCopy size={16}/>{ru?"Поделиться":"Share idea"}</button>
          <button type="button" className="vg-button vg-button-ghost" disabled={!draft} onClick={()=>draft&&downloadText(draft)}><Download size={16}/>{ru?"Скачать идею":"Export draft"}</button>
        </div>
        {message==="saved"&&<p role="status" className="vg-build-success"><Check size={15}/>{ru?"Черновик сохранён на этом устройстве. В команду VETO он пока не отправлен.":"Saved on this device. It has NOT been sent to VETO."}</p>}
        {message==="copied"&&<p role="status" className="vg-build-success"><Check size={15}/>{ru?"Готово. Теперь идеей можно поделиться.":"Ready to share."}</p>}
        <GenesisIntake ru={ru} draft={draft} />
        <div className="vg-build-method">
          <span className="vg-label">{ru?"ПЛАНИРУЕМЫЙ ПРОЦЕСС":"PROPOSED REVIEW PROCESS"}</span>
          <div className="vg-build-stages">
            {(ru?["Предложено","Рассматриваем","Исследуем","Выпущено"]:["Proposed","Reviewed","Researched","Shipped"]).map((stage,i)=><span key={stage}><b>{String(i+1).padStart(2,"0")}</b>{stage}</span>)}
          </div>
          <p>{ru?"Эти этапы обозначают возможное рассмотрение. Публичной очереди, голосов и обещания реализации нет. Статусы проверяются только в «Моих заявках», когда сервер доступен.":"These are possible internal review stages; there is no public voting or implementation promise. Verify actual status under My submissions when service is available."}</p>
        </div>
      </div>
    </div>
    <div className="vg-build-examples">
      <div className="vg-build-example-heading"><span className="vg-label">THOUGHT STARTERS / EXAMPLES ONLY</span><p>{ru?"Нужен пример? Выбери сценарий и перепиши его по-своему.":"Need a starting point? Pick an example, then make it your own."}</p></div>
      <div className="vg-build-example-grid">{EXAMPLES.map((idea,i)=><button key={i} type="button" onClick={()=>useExample(idea)}><span>{String(i+1).padStart(2,"0")} / IDEA EXAMPLE</span><strong>{ru?idea.titleRu:idea.titleEn}</strong><small>{ru?"Подставить пример":"Try example"} <ArrowUpRight size={14}/></small></button>)}</div>
    </div>
    <div className="vg-build-boundary"><MessageSquareText size={20}/><p>{ru?"Участие в обсуждении развития VETO бесплатно. Оплата Genesis Supporter — отдельная добровольная покупка, которая не даёт преимуществ при рассмотрении предложений.":"Suggesting changes is free. A future Genesis Supporter purchase will not influence idea review or guarantee features."}</p><Sparkles size={18}/></div>
  </section>;
}
