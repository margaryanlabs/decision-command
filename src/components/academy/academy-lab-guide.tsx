import type { AcademyLanguage } from "@/lib/academy-language";
import { ChevronDown, Info, ShieldCheck } from "lucide-react";
import "./academy-lab-guide.css";

export type AcademyLabKind =
  | "risk" | "money" | "bond" | "crypto" | "execution"
  | "strategy" | "monte" | "behavior" | "research";

type Guide = { idea:string; action:string; insight:string; term:string };
const GUIDES:Record<AcademyLabKind,Record<AcademyLanguage,Guide>> = {
  risk:{
    ru:{idea:"Риск — это не только размер депозита",action:"Измени депозит, плечо и движение цены.",insight:"Посмотри, сколько денег останется после убытка и комиссий.",term:"Экспозиция — размер позиции. Это не твои свободные деньги."},
    en:{idea:"Risk is bigger than the deposit",action:"Change deposit, leverage and the price move.",insight:"See what remains after losses and fees.",term:"Exposure means position size, not available cash."},
    hy:{idea:"Ռիսկը միայն ավանդի չափը չէ",action:"Փոխիր գումարը, լծակը և գնի փոփոխությունը։",insight:"Տես՝ ինչ է մնում կորուստներից ու վճարներից հետո։",term:"Էքսպոզիցիան դիրքի չափն է, ոչ ազատ գումարը։"}
  },
  money:{
    ru:{idea:"Деньги движутся по обе стороны баланса",action:"Выбери банковскую операцию и её сумму.",insight:"Сравни, что изменилось у каждого банка.",term:"Баланс показывает активы, долги и капитал."},
    en:{idea:"Every bank entry has two sides",action:"Choose a banking transaction and its amount.",insight:"Compare how each bank's accounts change.",term:"A balance sheet tracks assets, liabilities and equity."},
    hy:{idea:"Յուրաքանչյուր բանկային գրառում ունի երկու կողմ",action:"Ընտրիր գործողություն և գումար։",insight:"Համեմատիր բանկերի հաշվեկշիռների փոփոխությունը։",term:"Հաշվեկշիռը ցույց է տալիս ակտիվներ, պարտքեր և կապիտալ։"}
  },
  bond:{
    ru:{idea:"Ставка меняется — цена облигации тоже",action:"Измени доходность и срок облигации.",insight:"Сравни новую цену со старой.",term:"Дюрация — приблизительная чувствительность цены к ставке."},
    en:{idea:"Bond prices move when rates change",action:"Adjust yield and time to maturity.",insight:"Compare the new bond price with the old one.",term:"Duration approximates sensitivity to interest-rate changes."},
    hy:{idea:"Տոկոսադրույքը փոխվում է՝ գինն էլ է փոխվում",action:"Փոխիր եկամտաբերությունն ու մարման ժամկետը։",insight:"Համեմատիր պարտատոմսի գները։",term:"Դյուրացիան ցույց է տալիս գնի զգայունությունը տոկոսադրույքին։"}
  },
  crypto:{
    ru:{idea:"У криптовалюты есть своя механика",action:"Выбери Bitcoin, комиссию сети или токены.",insight:"Измени числа и посмотри, откуда берётся результат.",term:"UTXO — ещё не потраченный выход Bitcoin-транзакции."},
    en:{idea:"Crypto transactions have moving parts",action:"Choose Bitcoin, network fees or token supply.",insight:"Change values and see where the result comes from.",term:"A UTXO is an unspent Bitcoin transaction output."},
    hy:{idea:"Կրիպտոարժույթն ունի իր մեխանիկան",action:"Ընտրիր Bitcoin, ցանցի վճար կամ թոքեններ։",insight:"Փոխիր թվերն ու դիտիր արդյունքը։",term:"UTXO-ն Bitcoin-ի չծախսված գործարքային ելքն է։"}
  },
  execution:{
    ru:{idea:"Цена на графике — не всегда цена сделки",action:"Выбери сторону, объём и комиссию.",insight:"Проверь исполнение и влияние ликвидности.",term:"Проскальзывание — разница между ожидаемой и полученной ценой."},
    en:{idea:"A chart price is not an execution price",action:"Choose side, quantity and fees.",insight:"Check fills and how liquidity changes the outcome.",term:"Slippage is the gap between expected and execution prices."},
    hy:{idea:"Գրաֆիկի գինը միշտ չէ, որ գործարքի գինն է",action:"Ընտրիր կողմը, ծավալն ու վճարը։",insight:"Ստուգիր կատարումն ու իրացվելիության ազդեցությունը։",term:"Սլիպեջը սպասվող և իրականացման գների տարբերությունն է։"}
  },
  strategy:{
    ru:{idea:"Красивый бэктест ещё ничего не доказывает",action:"Измени комиссию, период и рыночный режим.",insight:"Проверь результат на данных вне подбора.",term:"OOS — проверка на периоде, который не использовали для настройки."},
    en:{idea:"A good backtest does not prove an edge",action:"Change fees, the split and market regime.",insight:"Check what happens on held-out data.",term:"OOS means data excluded from model selection."},
    hy:{idea:"Լավ բեքթեստը դեռ առավելություն չի ապացուցում",action:"Փոխիր վճարը, ժամանակահատվածն ու ռեժիմը։",insight:"Ստուգիր արդյունքը չօգտագործված տվյալների վրա։",term:"OOS-ը տվյալներ են, որոնք չեն օգտագործվել ընտրության ժամանակ։"}
  },
  monte:{
    ru:{idea:"Одна сделка не показывает риск серии",action:"Измени вероятность, долю риска и число попыток.",insight:"Посмотри, как распределяются итоговые капиталы.",term:"Monte Carlo — много повторений одной условной модели."},
    en:{idea:"One trade cannot show repeated risk",action:"Change probability, risk fraction and repetitions.",insight:"See the distribution of final capital.",term:"Monte Carlo repeats a hypothetical model many times."},
    hy:{idea:"Մեկ գործարքը չի ցույց տալիս ամբողջ ռիսկը",action:"Փոխիր հավանականությունն ու փորձերի քանակը։",insight:"Տես վերջնական կապիտալի բաշխումը։",term:"Monte Carlo-ն պայմանական մոդելի բազմաթիվ կրկնություններն են։"}
  },
  behavior:{
    ru:{idea:"Одинаковые цифры могут вызывать разный выбор",action:"Попробуй несколько способов описания одной ситуации.",insight:"Сравни решения и их денежные последствия.",term:"Фрейминг — влияние формулировки на восприятие риска."},
    en:{idea:"The same numbers can feel different",action:"Try different ways to describe the same situation.",insight:"Compare decisions and monetary consequences.",term:"Framing describes how wording affects perceived risk."},
    hy:{idea:"Նույն թվերը կարող են տարբեր ընտրություն առաջացնել",action:"Փորձիր նույն իրավիճակի տարբեր նկարագրություններ։",insight:"Համեմատիր ընտրություններն ու հետևանքները։",term:"Ֆրեյմինգը ձևակերպման ազդեցությունն է ռիսկի ընկալման վրա։"}
  },
  research:{
    ru:{idea:"Стратегию нужно проверять, а не угадывать",action:"Загрузи исторические свечи или свой CSV.",insight:"Сравни стратегию с обычным удержанием и расходами.",term:"Walk-forward — проверка на следующих периодах после настройки."},
    en:{idea:"Test a strategy instead of guessing",action:"Load historical closed candles or your own CSV.",insight:"Compare the model with buy-and-hold and costs.",term:"Walk-forward tests later windows after each training period."},
    hy:{idea:"Ռազմավարությունը պետք է ստուգել, ոչ գուշակել",action:"Բեռնիր պատմական մոմեր կամ քո CSV-ն։",insight:"Համեմատիր մոդելը պահելու ռազմավարության ու ծախսերի հետ։",term:"Walk-forward-ը ստուգում է հաջորդ ժամանակահատվածները։"}
  }
};
const SHARED:Record<AcademyLanguage,{short:string;one:string;two:string;model:string;detail:string;finePrint:string;important:string}> = {
  ru:{short:"ПРОСТЫМИ СЛОВАМИ",one:"ЧТО СДЕЛАТЬ",two:"ЧТО УВИДИШЬ",model:"Учебная модель · не торговый сигнал",detail:"Подробнее о лаборатории",finePrint:"Методика и ограничения",important:"Это учебный результат, а не прогноз доходности."},
  en:{short:"IN PLAIN LANGUAGE",one:"TRY THIS",two:"WHAT YOU WILL SEE",model:"Educational model · not a trading signal",detail:"About this laboratory",finePrint:"Method and limitations",important:"This is educational, not a return forecast."},
  hy:{short:"ՊԱՐԶ ԼԵԶՎՈՎ",one:"ԻՆՉ ԱՆԵԼ",two:"ԻՆՉ ԿՏԵՍՆԵՍ",model:"Ուսումնական մոդել · ոչ առևտրային ազդանշան",detail:"Լաբորատորիայի մասին",finePrint:"Մեթոդ և սահմանափակումներ",important:"Սա ուսումնական արդյունք է, ոչ եկամտի կանխատեսում։"}
};

export function AcademyLabIntro({lab,language,details}:{lab:AcademyLabKind;language:AcademyLanguage;details:string}){
  const t=GUIDES[lab][language],s=SHARED[language];
  return <div className="veto-academy-lab-guide">
    <div className="veto-academy-lab-guide__top">
      <div><span className="veto-academy-lab-guide__eyebrow">{s.short}</span><p className="veto-academy-lab-guide__headline">{t.idea}</p></div>
      <span className="veto-academy-lab-guide__trust"><ShieldCheck size={14}/>{s.model}</span>
    </div>
    <div className="veto-academy-lab-guide__steps">
      <div><span>01 / {s.one}</span><p>{t.action}</p></div>
      <div><span>02 / {s.two}</span><p>{t.insight}</p></div>
    </div>
    <p className="veto-academy-lab-guide__term"><Info size={15}/>{t.term}</p>
    <details className="veto-academy-lab-guide__details">
      <summary>{s.detail}<ChevronDown size={15}/></summary>
      <p>{details}</p>
    </details>
  </div>;
}

export function AcademyLabFinePrint({language,text}:{language:AcademyLanguage;text:string}){
  const t=SHARED[language];
  return <div className="veto-academy-lab-guide__fineprint">
    <div className="veto-academy-lab-guide__notice"><ShieldCheck size={16}/>{t.important}</div>
    <details>
      <summary>{t.finePrint}<ChevronDown size={15}/></summary>
      <p>{text}</p>
    </details>
  </div>;
}

export function AcademyLabMore({language,text}:{language:AcademyLanguage;text:string}){
  return <details className="veto-academy-lab-guide__details">
    <summary>{SHARED[language].finePrint}<ChevronDown size={15}/></summary>
    <p>{text}</p>
  </details>;
}
