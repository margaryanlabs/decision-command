import { ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoHelixKineticStory } from "../veto-helix-kinetic-story";
import { VetoHelixOriginalMark } from "../veto-helix-original-mark";

type Props = { ru: boolean; onNavigate: (target: string) => void };

export function VetoGenesisAI({ ru, onNavigate }: Props) {
  return <section id="veto-ai-showcase" className="genesis-band genesis-ai" aria-labelledby="genesis-ai-title">
    <div className="genesis-shell genesis-ai-grid">
      <div>
        <p className="genesis-kicker">VETO AI</p>
        <h2 id="genesis-ai-title">{ru ? "Начните с вопроса." : "Start with a question."}</h2>
        <p>{ru ? "Спросите о рынке, гипотезе или макроконтексте. Доступ к диалогу определяется вашим аккаунтом."
          : "Ask about a market, challenge a thesis, or research the macro context. Dialogue access follows your VETO account."}</p>
        <a className="genesis-button" href={"/veto-ai" + (ru ? "?lang=ru" : "")} onClick={() => onNavigate("genesis_ai")}>
          {ru ? "Открыть VETO AI" : "Open VETO AI"}<ArrowUpRight size={17} aria-hidden="true"/>
        </a>
      </div>
      <figure className="genesis-ai-frame">
        <img src={`/assets/genesis/ai-workspace-${ru ? "ru" : "en"}.webp`} width={621} height={167} loading="lazy" decoding="async"
          alt={ru ? "Открытый интерфейс VETO AI с вопросами о рынке, гипотезах, памяти и макроконтексте."
            : "Public VETO AI workspace with prompts about markets, hypotheses, financial memory and macro context."}/>
        <figcaption>{ru ? "Открытый интерфейс VETO AI" : "Public VETO AI workspace"}</figcaption>
      </figure>
    </div>
  </section>;
}

export function VetoGenesisHelix({ ru, onNavigate }: Props) {
  const { locale } = useI18n();
  return <section id="veto-helix" className="genesis-band genesis-helix" aria-labelledby="genesis-helix-title">
    <div className="genesis-shell">
      <div className="genesis-helix-intro">
        <div>
          <p className="genesis-kicker">{ru ? "АЛГОРИТМИЧЕСКИЙ ТРЕЙДИНГ" : "ALGORITHMIC TRADING"}</p>
          <h2 id="genesis-helix-title">HELIX <span>Private.</span></h2>
          <p>{ru ? "Рыночные данные становятся гипотезой. Дальнейший шаг определяют стратегия и лимиты риска."
            : "Market observations become a thesis. Strategy and risk limits determine what happens next."}</p>
          <a className="genesis-link" href={localizedPublicHref("/helix-private", locale)} onClick={() => onNavigate("genesis_helix")}>
            {ru ? "Открыть HELIX Private" : "Discover HELIX Private"}<ArrowUpRight size={17} aria-hidden="true"/>
          </a>
        </div>
        <div className="genesis-helix-mark" aria-hidden="true"><VetoHelixOriginalMark/></div>
      </div>
      <VetoHelixKineticStory ru={ru} embedded/>
    </div>
  </section>;
}

export function VetoGenesisResearch({ ru, onNavigate }: Props) {
  const { locale } = useI18n();
  const workspaces = [
    ["VETO EYE", "/eye-lite", "eye", ru ? "Глобальные события, рыночный контекст и первоисточники." : "Global events, market context and original sources."],
    ["VETO Invest", "/invest", "invest", ru ? "Исследуйте компании и их финансовую отчётность." : "Research companies and read their financial statements."],
    ["VETO Portfolio", "/portfolio", "portfolio", ru ? "Изучайте распределение активов и портфельные сценарии." : "Study allocation and portfolio scenarios."],
  ] as const;
  return <section id="veto-research" className="genesis-band genesis-research" aria-labelledby="genesis-research-title">
    <div className="genesis-shell">
      <h2 id="genesis-research-title">{ru ? "За пределами одного рынка." : "Beyond one market."}</h2>
      <ul>{workspaces.map(([name, href, id, detail]) => <li key={id}>
        <a href={localizedPublicHref(href, locale)} onClick={() => onNavigate(`genesis_product_${id}`)}>
          <strong>{name}</strong><span>{detail}</span><ArrowUpRight size={18} aria-hidden="true"/>
        </a>
      </li>)}</ul>
    </div>
  </section>;
}

export function VetoGenesisTechnology({ ru }: Pick<Props, "ru">) {
  const { locale } = useI18n();
  return <section id="veto-technology" className="genesis-band genesis-technology" aria-labelledby="genesis-technology-title">
    <div className="genesis-shell genesis-technology-grid">
      <div className="genesis-instrument">
        <img src="/assets/genesis/instrument.webp" alt="" width={990} height={1238} loading="lazy" decoding="async"/>
      </div>
      <div className="genesis-technology-copy">
        <p className="genesis-kicker">VETO CORE <span aria-hidden="true">/</span> VETO LABS</p>
        <h2 id="genesis-technology-title">{ru ? "Метод открыт проверке." : "Inspect the method."}</h2>
        <dl>
          <div><dt>VETO CORE</dt><dd>{ru ? "Финансовые расчёты, проверка исходных данных и воспроизводимые результаты."
            : "Financial calculations, source validation and reproducible results."}</dd></div>
          <div><dt>VETO LABS</dt><dd>{ru ? "Количественные исследования, проверяемые гипотезы и документированные эксперименты."
            : "Quantitative research, testable hypotheses and documented experiments."}</dd></div>
        </dl>
        <a className="genesis-link" href={localizedPublicHref("/academy/evidence", locale)}>
          {ru ? "Изучить методологию" : "Explore the methodology"}<ArrowUpRight size={15} aria-hidden="true"/>
        </a>
      </div>
    </div>
  </section>;
}
