/** VETO Foundation: source-linked educational path; no trading authority or certificate. */
export type FoundationLocale = "ru" | "en" | "hy";
export type FoundationLessonId = "001" | "002" | "003" | "004" | "005" | "006" | "007" | "008" | "009";
export type FoundationCopy = {
  title: string;
  thesis: string;
  exercise: string;
  question: string;
  answers: [string,string,string];
  explanation: string;
};
export type FoundationLesson = {
  id: FoundationLessonId;
  chapters: readonly string[];
  lab: string;
  correct: 0|1|2;
  locale: Record<FoundationLocale,FoundationCopy>;
};
export const FOUNDATION_LESSONS: readonly FoundationLesson[] = [
  {
    "id": "001",
    "chapters": [
      "01",
      "02",
      "03",
      "04",
      "05",
      "06"
    ],
    "lab": "reality-lab",
    "correct": 1,
    "locale": {
      "ru": {
        "title": "Рынок и иллюзия лёгких денег",
        "thesis": "Отделяем заработанную прибыль от доказанного преимущества. Считаем капитал, комиссии, плечо и цену ошибки.",
        "exercise": "После глав 01–06 запиши условия, при которых разумнее не открывать сделку, а сохранить жизненно необходимые деньги.",
        "question": "Если на счёте $100, сколько нужно заработать в процентах, чтобы получить $1 000 прибыли за месяц без пополнений?",
        "answers": [
          "100%",
          "1 000%",
          "10%"
        ],
        "explanation": "Прибыль $1 000 на исходных $100 означает 1 000% за месяц. Это арифметика цели, не реалистичный план или обещание."
      },
      "en": {
        "title": "The illusion of easy trading income",
        "thesis": "Separate realized profit from demonstrated edge. Examine capital, fees, leverage, and the cost of mistakes.",
        "exercise": "After chapters 01–06, write down conditions where preserving essential funds is more rational than placing a trade.",
        "question": "Starting with $100, what monthly return is required to make $1,000 profit without deposits?",
        "answers": [
          "100%",
          "1,000%",
          "10%"
        ],
        "explanation": "$1,000 profit on $100 initial capital equals a 1,000% return. This calculation is not a viable return promise."
      },
      "hy": {
        "title": "Հեշտ եկամտի պատրանքը",
        "thesis": "Տարբերակիր փաստացի շահույթը և ապացուցված առավելությունը։ Ուսումնասիրիր կապիտալը, վճարները, լծակը և սխալի գինը։",
        "exercise": "01–06 գլուխներից հետո գրիր, թե երբ է ավելի խելամիտ պահպանել անհրաժեշտ գումարը, ոչ թե գործարք բացել։",
        "question": "Եթե սկզբնական կապիտալը $100 է, ի՞նչ ամսական եկամտաբերություն է անհրաժեշտ $1 000 շահույթի համար՝ առանց նոր մուտքերի։",
        "answers": [
          "100%",
          "1 000%",
          "10%"
        ],
        "explanation": "$1 000 շահույթը $100 սկզբնական գումարի վրա կազմում է 1 000%։ Սա հաշվարկ է, ոչ թե եկամտի խոստում։"
      }
    }
  },
  {
    "id": "002",
    "chapters": [
      "07",
      "08",
      "09"
    ],
    "lab": "money-lab",
    "correct": 0,
    "locale": {
      "ru": {
        "title": "Что такое деньги",
        "thesis": "Изучаем наличные, банковские депозиты, резервы и инфляцию без упрощения «деньги — это просто цифры».",
        "exercise": "После глав 07–09 воспроизведи в Money Lab выдачу кредита, межбанковский перевод и погашение основного долга.",
        "question": "Что происходит в упрощённом балансе банка при выдаче нового кредита с зачислением на счёт клиента?",
        "answers": [
          "Растут кредитный актив и депозитное обязательство банка",
          "Создаются только наличные деньги",
          "Уменьшаются все активы и обязательства"
        ],
        "explanation": "Банк признаёт кредит как актив, а новый депозит клиента — как обязательство. Реальные ограничения кредитования этим примером не исчерпываются."
      },
      "en": {
        "title": "What money actually is",
        "thesis": "Learn to distinguish banknotes, commercial bank deposits, reserves and inflation without mistaking them for identical claims.",
        "exercise": "After chapters 07–09, reproduce origination, interbank payment and principal repayment in Money Lab.",
        "question": "In a simplified bank balance sheet, what happens when a new loan is credited to a customer deposit?",
        "answers": [
          "The loan asset and deposit liability both increase",
          "Only cash banknotes are created",
          "All assets and liabilities fall"
        ],
        "explanation": "The loan is an asset and the new deposit a bank liability. This stylised example omits real lending constraints."
      },
      "hy": {
        "title": "Ի՞նչ է փողը",
        "thesis": "Տարբերակիր կանխիկը, բանկային ավանդները, պահուստները և գնաճը՝ առանց դրանց նույնականացնելու։",
        "exercise": "07–09 գլուխներից հետո Money Lab-ում դիտարկիր վարկի տրամադրումը, միջբանկային վճարումը և մայր գումարի մարումը։",
        "question": "Ի՞նչ է տեղի ունենում բանկի պարզեցված հաշվեկշռում, երբ նոր վարկը մուտքագրվում է հաճախորդի ավանդային հաշվին։",
        "answers": [
          "Աճում են վարկային ակտիվն ու ավանդային պարտավորությունը",
          "Ստեղծվում են միայն կանխիկ թղթադրամներ",
          "Բոլոր ակտիվներն ու պարտավորությունները նվազում են"
        ],
        "explanation": "Վարկը բանկի ակտիվն է, նոր ավանդը՝ պարտավորությունը։ Իրական վարկավորման սահմանափակումները ավելի բարդ են։"
      }
    }
  },
  {
    "id": "003",
    "chapters": [
      "10",
      "11",
      "12"
    ],
    "lab": "bond-lab",
    "correct": 2,
    "locale": {
      "ru": {
        "title": "Долг, облигации и долларовая ликвидность",
        "thesis": "Разбираем связь цены облигации с доходностью и отделяем макроэкономический механизм от предсказания BTC.",
        "exercise": "После глав 10–12 в Bond Lab увеличь требуемую доходность и сравни изменение цены короткой и длинной облигации.",
        "question": "При прочих равных, что происходит с ценой обычной облигации с фиксированным купоном при росте требуемой рыночной доходности?",
        "answers": [
          "Всегда растёт",
          "Не меняется по определению",
          "Обычно снижается"
        ],
        "explanation": "Фиксированные будущие выплаты дисконтируются по большей ставке, поэтому их текущая стоимость обычно уменьшается."
      },
      "en": {
        "title": "Debt, bonds and dollar liquidity",
        "thesis": "Study why bond prices move against yields and why macroeconomic mechanisms are not Bitcoin predictions.",
        "exercise": "After chapters 10–12, raise required yield in Bond Lab and compare short- versus long-maturity price sensitivity.",
        "question": "All else equal, what normally happens to a conventional fixed-coupon bond price when the market-required yield rises?",
        "answers": [
          "It must rise",
          "It is unchanged by definition",
          "It usually falls"
        ],
        "explanation": "Fixed future cash flows discounted at a higher required rate generally have a lower present value."
      },
      "hy": {
        "title": "Պարտք, պարտատոմսեր և դոլարային իրացվելիություն",
        "thesis": "Ուսումնասիրիր պարտատոմսի գնի և եկամտաբերության կապը՝ առանց մակրոտվյալը BTC կանխատեսում համարելու։",
        "exercise": "10–12 գլուխներից հետո Bond Lab-ում բարձրացրու պահանջվող եկամտաբերությունը և համեմատիր կարճ ու երկար ժամկետները։",
        "question": "Այլ հավասար պայմաններում ի՞նչ է սովորաբար լինում ֆիքսված կուպոնով պարտատոմսի գնի հետ, երբ պահանջվող շուկայական եկամտաբերությունն աճում է։",
        "answers": [
          "Պարտադիր աճում է",
          "Սահմանմամբ չի փոխվում",
          "Սովորաբար նվազում է"
        ],
        "explanation": "Ավելի բարձր զեղչման դրույքով նույն ապագա վճարումների ներկա արժեքը սովորաբար նվազում է։"
      }
    }
  },
  {
    "id": "004",
    "chapters": [
      "13",
      "14",
      "15"
    ],
    "lab": "crypto-lab",
    "correct": 0,
    "locale": {
      "ru": {
        "title": "Bitcoin, Ethereum и хранение активов",
        "thesis": "Разбираем UTXO, gas, разрешения токенов, обеспечение стейблкоинов и реальные права владельца.",
        "exercise": "После глав 13–15 проверь арифметику UTXO и gas в Crypto Lab; отдельно сравни продажу токена и погашение у эмитента.",
        "question": "Два Bitcoin UTXO дают 70 000 и 50 000 sat. Получателю идёт 90 000 sat, комиссия 2 000 sat. Какая сдача?",
        "answers": [
          "28 000 sat",
          "30 000 sat",
          "32 000 sat"
        ],
        "explanation": "70 000 + 50 000 − 90 000 − 2 000 = 28 000 sat. Здесь не моделируется реальное сетевое исполнение."
      },
      "en": {
        "title": "Bitcoin, Ethereum and custody",
        "thesis": "Study UTXOs, gas, token allowances, stablecoin backing and the holder's actual rights.",
        "exercise": "After chapters 13–15, verify UTXO and gas arithmetic in Crypto Lab; compare secondary-market sales with issuer redemption.",
        "question": "Two Bitcoin UTXOs hold 70,000 and 50,000 sats. You send 90,000 sats and pay 2,000 sats in fees. What is the change?",
        "answers": [
          "28,000 sats",
          "30,000 sats",
          "32,000 sats"
        ],
        "explanation": "70,000 + 50,000 − 90,000 − 2,000 = 28,000 sats. This is arithmetic, not a broadcast transaction."
      },
      "hy": {
        "title": "Bitcoin, Ethereum և պահառություն",
        "thesis": "Ուսումնասիրիր UTXO-ն, gas-ը, թոքենի թույլտվությունները, stablecoin-ի ապահովումը և սեփականատիրոջ իրավունքները։",
        "exercise": "13–15 գլուխներից հետո Crypto Lab-ում հաշվիր UTXO-ն ու gas-ը, համեմատիր վաճառքը և թողարկողի միջոցով մարումը։",
        "question": "Bitcoin-ի երկու UTXO-ն կազմում են 70 000 և 50 000 sat։ Ուղարկվում է 90 000 sat, վճարը՝ 2 000 sat։ Որքա՞ն է մնացորդը։",
        "answers": [
          "28 000 sat",
          "30 000 sat",
          "32 000 sat"
        ],
        "explanation": "70 000 + 50 000 − 90 000 − 2 000 = 28 000 sat։ Սա ուսումնական հաշվարկ է, ոչ իրական փոխանցում։"
      }
    }
  },
  {
    "id": "005",
    "chapters": [
      "16",
      "17",
      "18"
    ],
    "lab": "execution-lab",
    "correct": 2,
    "locale": {
      "ru": {
        "title": "Стакан, ликвидность и бессрочные фьючерсы",
        "thesis": "Изучаем цену исполнения, спред, maker/taker, funding и ограничения простой формулы плеча.",
        "exercise": "После глав 16–18 купи 6 условных единиц в синтетическом стакане Execution Lab и объясни, почему скриншот стакана не гарантирует исполнение.",
        "question": "Рыночная заявка на покупку в обычном стакане прежде всего потребляет…",
        "answers": [
          "Лимитные заявки покупателей (bid)",
          "Любые сделки по последней цене",
          "Доступные лимитные заявки продавцов (ask)"
        ],
        "explanation": "Рыночная покупка забирает доступную ликвидность со стороны ask. Реальные уровни могут измениться до исполнения."
      },
      "en": {
        "title": "Order books, liquidity and perpetuals",
        "thesis": "Understand execution price, spread, maker/taker, funding and the limits of simplistic leverage arithmetic.",
        "exercise": "After chapters 16–18, buy six toy units in Execution Lab and explain why a book snapshot cannot guarantee a fill.",
        "question": "A market buy order in a typical order book primarily consumes…",
        "answers": [
          "Resting bids",
          "Any trade at the last price",
          "Available resting asks"
        ],
        "explanation": "A market buy crosses against resting asks. Displayed depth may change before real execution."
      },
      "hy": {
        "title": "Պատվերների գիրք և ֆյուչերսներ",
        "thesis": "Հասկացիր կատարման գինը, սպրեդը, maker/taker-ը, funding-ը և լծակի պարզ հաշվարկի սահմանները։",
        "exercise": "16–18 գլուխներից հետո Execution Lab-ում փորձիր վեց պայմանական միավոր գնել և բացատրիր, թե ինչու գրքի պատկերը չի երաշխավորում կատարումը։",
        "question": "Շուկայական գնման պատվերը սովորական պատվերների գրքում հիմնականում օգտագործում է…",
        "answers": [
          "Գնորդների սահմանային հայտերը (bid)",
          "Ցանկացած գործարք՝ վերջին գնով",
          "Վաճառողների հասանելի սահմանային հայտերը (ask)"
        ],
        "explanation": "Շուկայական գնումը կատարվում է հասանելի ask հայտերի դեմ։ Իրական իրացվելիությունը կարող է փոխվել։"
      }
    }
  },
  {
    "id": "006",
    "chapters": [
      "19",
      "20",
      "21"
    ],
    "lab": "strategy-lab",
    "correct": 1,
    "locale": {
      "ru": {
        "title": "Индикаторы и честный бэктест",
        "thesis": "Отделяем прошлую цену от прогноза, выбор параметров — от независимой проверки, прибыль — от доказательства преимущества.",
        "exercise": "После глав 19–21 запусти Strategy Lab, заморозь параметры до просмотра OOS, затем объясни риск повторной подгонки.",
        "question": "Если RSI равен 75, какое утверждение методологически корректно?",
        "answers": [
          "Цена упадёт с вероятностью 75%",
          "RSI — преобразование исторических цен, не калиброванная вероятность падения",
          "Вероятность роста равна 25%"
        ],
        "explanation": "RSI не выдаёт сам по себе вероятностный прогноз. Для такого утверждения нужна отдельная проверенная модель."
      },
      "en": {
        "title": "Indicators and honest backtests",
        "thesis": "Separate past-price transformations from forecasts and model selection from genuinely independent validation.",
        "exercise": "After chapters 19–21, freeze parameters in Strategy Lab before looking at OOS; explain what repeated tuning does to independence.",
        "question": "If RSI is 75, which claim is methodologically sound?",
        "answers": [
          "Price will fall with 75% probability",
          "RSI transforms past-price data; it is not a calibrated chance of a decline",
          "The probability of a rise is 25%"
        ],
        "explanation": "RSI is not intrinsically a probability. Such a forecast needs a separately tested and calibrated model."
      },
      "hy": {
        "title": "Ինդիկատորներ և ազնիվ հետադարձ ստուգում",
        "thesis": "Տարբերակիր գների վերափոխումը կանխատեսումից, պարամետրերի ընտրությունը՝ անկախ ստուգումից։",
        "exercise": "19–21 գլուխներից հետո Strategy Lab-ում ընտրիր պարամետրերը միայն ուսուցման հատվածում և բացատրիր կրկնակի հարմարեցման վտանգը։",
        "question": "Եթե RSI-ն 75 է, ո՞ր պնդումն է մեթոդաբանական առումով ճիշտ։",
        "answers": [
          "Գինը 75% հավանականությամբ կնվազի",
          "RSI-ն անցյալ գների վերափոխում է, ոչ անկման ստուգված հավանականություն",
          "Աճի հավանականությունը 25% է"
        ],
        "explanation": "RSI-ն ինքնին հավանականություն չէ։ Այդպիսի պնդման համար անհրաժեշտ է առանձին ստուգված մոդել։"
      }
    }
  },
  {
    "id": "007",
    "chapters": [
      "22",
      "23",
      "24"
    ],
    "lab": "monte-carlo-lab",
    "correct": 0,
    "locale": {
      "ru": {
        "title": "Математика выживания",
        "thesis": "Считаем ожидание, просадки, размер риска и ограничения Monte Carlo без обещаний «безопасной доходности».",
        "exercise": "После глав 22–24 измени модельную вероятность и размер ставки в Monte Carlo Lab, сравни просадку и риск порога.",
        "question": "После потери 50% капитала какая доходность на оставшуюся сумму нужна, чтобы вернуться к исходному размеру?",
        "answers": [
          "100%",
          "50%",
          "25%"
        ],
        "explanation": "Со 100 после потери 50 остаётся 50; рост 50 до 100 требует +100%. Это показывает асимметрию просадок."
      },
      "en": {
        "title": "The mathematics of survival",
        "thesis": "Calculate expectancy, drawdowns, position size and Monte Carlo limitations without promises of safe returns.",
        "exercise": "After chapters 22–24, vary toy probability and stake size in Monte Carlo Lab; compare drawdown and threshold-hit frequency.",
        "question": "After losing 50% of capital, what gain on the remaining balance is needed to return to the starting amount?",
        "answers": [
          "100%",
          "50%",
          "25%"
        ],
        "explanation": "Losing half of 100 leaves 50; returning from 50 to 100 requires a 100% gain."
      },
      "hy": {
        "title": "Կապիտալի պահպանման մաթեմատիկա",
        "thesis": "Հաշվիր սպասվող արդյունքը, անկումը, դիրքի չափը և Monte Carlo-ի սահմանները՝ առանց երաշխիքների։",
        "exercise": "22–24 գլուխներից հետո Monte Carlo Lab-ում փոխիր պայմանական հավանականությունն ու ռիսկի չափը, համեմատիր անկումները։",
        "question": "Եթե կապիտալը նվազում է 50%-ով, մնացած գումարը քանի՞ տոկոսով պետք է աճի նախնական չափին վերադառնալու համար։",
        "answers": [
          "100%",
          "50%",
          "25%"
        ],
        "explanation": "100-ից 50 մնալու դեպքում կրկին 100 ստանալու համար անհրաժեշտ է 50-ի 100% աճ։"
      }
    }
  },
  {
    "id": "008",
    "chapters": [
      "25",
      "26",
      "27"
    ],
    "lab": "behavior-lab",
    "correct": 2,
    "locale": {
      "ru": {
        "title": "Психология финансовых решений",
        "thesis": "Исследуем FOMO, неприятие потерь, утопленные затраты и цену чрезмерной торговли без психологических диагнозов.",
        "exercise": "После глав 25–27 используй Behavior Lab: сравни два описания одинаковых исходов и решение без учёта безвозвратных расходов.",
        "question": "Уже потрачено 500 условных единиц. Будущие поступления 160, будущие расходы 120. Каков дополнительный будущий результат при указанных предпосылках?",
        "answers": [
          "−460",
          "−340",
          "+40"
        ],
        "explanation": "160 − 120 = +40 условных единиц. Уже понесённые безвозвратные 500 не меняют будущий дополнительный эффект."
      },
      "en": {
        "title": "Behavior under uncertainty",
        "thesis": "Explore FOMO, loss aversion, sunk costs and excessive turnover without profiling anyone's personality.",
        "exercise": "After chapters 25–27, compare equivalent outcome framings and a sunk-cost example in Behavior Lab.",
        "question": "A sunk expense of 500 units is irrecoverable. Future receipts are 160 and future costs 120. What is the incremental future net?",
        "answers": [
          "−460",
          "−340",
          "+40"
        ],
        "explanation": "160 − 120 = +40. The irrecoverable 500 does not alter that incremental future arithmetic."
      },
      "hy": {
        "title": "Որոշումների վարքագիծը",
        "thesis": "Ուսումնասիրիր FOMO-ն, կորուստներից խուսափումը, անշրջելի ծախսերն ու չափազանց հաճախակի առևտուրը՝ առանց անձնական գնահատականի։",
        "exercise": "25–27 գլուխներից հետո Behavior Lab-ում համեմատիր նույն արդյունքի տարբեր ձևակերպումները և անցյալ ծախսերի ազդեցությունը։",
        "question": "Անդառնալի անցյալ ծախսը 500 միավոր է։ Ապագա մուտքերը՝ 160, ծախսերը՝ 120։ Որքա՞ն է ապագա լրացուցիչ արդյունքը։",
        "answers": [
          "−460",
          "−340",
          "+40"
        ],
        "explanation": "160 − 120 = +40։ Անվերադարձ 500 միավորը չի փոխում ապագա լրացուցիչ հաշվարկը։"
      }
    }
  },
  {
    "id": "009",
    "chapters": [
      "28",
      "29",
      "30"
    ],
    "lab": "research-lab",
    "correct": 1,
    "locale": {
      "ru": {
        "title": "Научная проверка стратегии",
        "thesis": "Проверяем происхождение данных, временную доступность, walk-forward, издержки, OOS и ограничения вывода.",
        "exercise": "После глав 28–30 загрузи локальный CSV или используй демоданные Research Lab; объясни, что JSON-хеш не доказывает источник цены.",
        "question": "CSV прошёл проверку формата, а экспортированный JSON имеет корректный SHA-256. Что реально доказано?",
        "answers": [
          "Все цены подлинные и сделки были исполнимы",
          "Файл целостен относительно контрольной суммы; происхождение биржевых данных всё ещё не доказано",
          "Стратегия статистически прибыльна"
        ],
        "explanation": "Проверка формата и хеш обеспечивают лишь согласованность конкретных байтов; они не аутентифицируют биржу и не доказывают преимущество."
      },
      "en": {
        "title": "Reproducible strategy research",
        "thesis": "Trace data provenance and availability, walk-forward splits, costs, OOS results and inference limits.",
        "exercise": "After chapters 28–30, use local CSV or the explicit demo in Research Lab; explain why a JSON digest cannot verify price origin.",
        "question": "A CSV passes format checks and an exported JSON matches its SHA-256. What has actually been established?",
        "answers": [
          "All prices are authentic and executable",
          "The local file matches its integrity digest, not that its exchange provenance is authentic",
          "The strategy is statistically profitable"
        ],
        "explanation": "A checksum detects changes relative to its digest; it does not authenticate exchange identity or prove a trading edge."
      },
      "hy": {
        "title": "Վերարտադրելի հետազոտություն",
        "thesis": "Ստուգիր տվյալների ծագումը, հասանելիության ժամանակը, walk-forward-ը, ծախսերը և անկախ գնահատման սահմանները։",
        "exercise": "28–30 գլուխներից հետո Research Lab-ում օգտագործիր տեղական CSV կամ ցուցադրական տվյալներ և բացատրիր JSON հեշի սահմանը։",
        "question": "CSV-ն անցել է ձևաչափի ստուգումը, JSON-ի SHA-256-ը համընկնում է։ Ի՞նչն է իսկապես հաստատված։",
        "answers": [
          "Բոլոր գները իսկական են, գործարքները՝ իրագործելի",
          "Ֆայլը համապատասխանում է ստուգիչ գումարին, բայց բորսայական ծագումը հաստատված չէ",
          "Ռազմավարության շահութաբերությունը գիտականորեն ապացուցված է"
        ],
        "explanation": "Ստուգիչ գումարը կարող է ցույց տալ բայթերի համապատասխանությունը, ոչ թե տվյալների սկզբնաղբյուրի իսկությունը կամ եկամտաբերությունը։"
      }
    }
  }
] as FoundationLesson[];
