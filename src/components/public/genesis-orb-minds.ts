/**
 * Editorial interpretations of established investing and trading philosophies.
 * NOT verbatim quotations or endorsements. No claims of direct participation in Genesis.
 * The globe's dot positions and the featured editorial index are illustrative only.
 */
export type GenesisMindCategory = "trader" | "investor" | "risk" | "macro";
export type GenesisMind = {
  id: string;
  name: string;
  category: GenesisMindCategory;
  dotIndex: number;
  role: { ru: string; en: string };
  principle: { ru: string; en: string };
  explanation: { ru: string; en: string };
  connection: { ru: string; en: string };
};

export const GENESIS_MINDS: readonly GenesisMind[] = [
  {
    id:"livermore",name:"Jesse Livermore",category:"trader",dotIndex:9,
    role:{ru:"Легендарный биржевой спекулянт",en:"Pioneering market speculator"},
    principle:{ru:"Важнее поймать движение, чем торговать каждое колебание.",en:"The large move matters more than every small fluctuation."},
    explanation:{ru:"Его торговую философию часто связывают с терпением и удержанием позиции при подтверждённом тренде.",en:"His trading philosophy is associated with patience and staying with a confirmed trend."},
    connection:{ru:"VETO может помогать отличать изменение режима от кратковременного шума.",en:"VETO can help separate a genuine regime change from short-term noise."}
  },
  {
    id:"buffett",name:"Warren Buffett",category:"investor",dotIndex:31,
    role:{ru:"Инвестор и руководитель Berkshire Hathaway",en:"Investor and Berkshire Hathaway leader"},
    principle:{ru:"Не подменяй оценку бизнеса азартом движения цены.",en:"Don't confuse business value with the excitement of price action."},
    explanation:{ru:"Долгосрочное мышление и дисциплина цены — характерные темы его инвестиционного подхода.",en:"Long-term thinking and price discipline are central themes of his approach."},
    connection:{ru:"VETO отделяет качество аргумента от краткосрочного импульса рынка.",en:"VETO separates the strength of evidence from market momentum."}
  },
  {
    id:"munger",name:"Charlie Munger",category:"risk",dotIndex:56,
    role:{ru:"Инвестор, сторонник междисциплинарного мышления",en:"Investor and advocate of multidisciplinary thinking"},
    principle:{ru:"Сначала избегай очевидных ошибок, потом ищи выдающиеся решения.",en:"Avoid preventable mistakes before hunting exceptional decisions."},
    explanation:{ru:"Инверсия, поведенческие искажения и осторожность помогают оценивать решения трезво.",en:"Inversion, cognitive biases and restraint are useful ways to assess decisions."},
    connection:{ru:"VETO должен показывать причины не входить в сделку, а не только аргументы за неё.",en:"VETO should explain when not to trade, not only why to enter."}
  },
  {
    id:"soros",name:"George Soros",category:"macro",dotIndex:83,
    role:{ru:"Макроинвестор",en:"Macro investor"},
    principle:{ru:"Ошибка неизбежна; важно быстрее пересматривать ошибочное убеждение.",en:"Being wrong is inevitable; revising a broken thesis matters."},
    explanation:{ru:"Его подход подчёркивает изменчивость убеждений и обратную связь между ожиданиями и рынком.",en:"His approach explores changing beliefs and feedback between expectations and markets."},
    connection:{ru:"В VETO гипотеза должна иметь условие отмены и проверяемые основания.",en:"In VETO every thesis should have evidence and a clear invalidation condition."}
  },
  {
    id:"dalio",name:"Ray Dalio",category:"macro",dotIndex:108,
    role:{ru:"Основатель Bridgewater Associates",en:"Founder of Bridgewater Associates"},
    principle:{ru:"Не ставь всё на один сценарий мира.",en:"Don't build a portfolio that survives only one version of the future."},
    explanation:{ru:"Системные принципы, диверсификация и разные экономические среды — важные темы его подхода.",en:"Systematic rules, diversification and different economic environments are recurring ideas in his approach."},
    connection:{ru:"VETO может сравнивать риски портфеля в нескольких макроэкономических режимах.",en:"VETO can examine portfolio exposure across multiple macro regimes."}
  },
  {
    id:"druckenmiller",name:"Stanley Druckenmiller",category:"macro",dotIndex:131,
    role:{ru:"Макротрейдер и управляющий капиталом",en:"Macro trader and capital manager"},
    principle:{ru:"Размер позиции должен соответствовать качеству идеи и риску ошибки.",en:"Position size should reflect conviction and the risk of being wrong."},
    explanation:{ru:"Оценка возможного исхода недостаточна без дисциплины капитала и момента входа.",en:"An outlook means little without disciplined sizing and timing."},
    connection:{ru:"VETO должен сопоставлять уверенность, доказательства и допустимый риск.",en:"VETO should align conviction, supporting evidence and risk limits."}
  },
  {
    id:"tudor-jones",name:"Paul Tudor Jones",category:"risk",dotIndex:151,
    role:{ru:"Трейдер и управляющий хедж-фондом",en:"Trader and hedge-fund manager"},
    principle:{ru:"Сначала защити капитал. Возможности появятся снова.",en:"Protect the downside first; opportunities will return."},
    explanation:{ru:"Контроль убытка и асимметрия риска важнее необходимости постоянно быть правым.",en:"Loss control and risk asymmetry matter more than the need to always be right."},
    connection:{ru:"В VETO проверка downside должна предшествовать любой торговой рекомендации.",en:"VETO should evaluate downside before offering any trade view."}
  },
  {
    id:"graham",name:"Benjamin Graham",category:"investor",dotIndex:177,
    role:{ru:"Инвестор и автор работ по стоимостному инвестированию",en:"Investor and foundational value-investing author"},
    principle:{ru:"Рыночная цена и внутренняя ценность — разные вещи.",en:"Market price and intrinsic value are not the same thing."},
    explanation:{ru:"Запас прочности помогает не полагаться на идеальность собственного прогноза.",en:"A margin of safety reduces reliance on a flawless forecast."},
    connection:{ru:"VETO должен отображать неопределённость и запас прочности модели.",en:"VETO should make model uncertainty and margin of safety visible."}
  },
  {
    id:"templeton",name:"John Templeton",category:"investor",dotIndex:196,
    role:{ru:"Глобальный инвестор",en:"Global investor"},
    principle:{ru:"Изучай то, что большинство игнорирует, но проверяй факты.",en:"Explore overlooked opportunities, but verify the facts."},
    explanation:{ru:"Контрарное мышление ценно, только когда подкреплено анализом, а не желанием спорить с толпой.",en:"Contrarian thinking is useful only when evidence supports it."},
    connection:{ru:"VETO может подсвечивать расхождение между консенсусом и проверенными данными.",en:"VETO can surface gaps between consensus and evidence."}
  },
  {
    id:"darvas",name:"Nicolas Darvas",category:"trader",dotIndex:221,
    role:{ru:"Трейдер, известный подходом Darvas Box",en:"Trader known for the Darvas Box method"},
    principle:{ru:"Жди подтверждения тренда, вместо того чтобы угадывать вершину и дно.",en:"Wait for confirmation instead of guessing every turning point."},
    explanation:{ru:"Правила наблюдения за ценой помогают уменьшить роль интуитивных импульсов.",en:"Price-based rules can reduce impulsive decisions."},
    connection:{ru:"В VETO должны существовать чёткие критерии подтверждения и отмены сигнала.",en:"VETO needs explicit signal confirmation and invalidation rules."}
  },
  {
    id:"marks",name:"Howard Marks",category:"risk",dotIndex:247,
    role:{ru:"Инвестор и сооснователь Oaktree Capital",en:"Investor and Oaktree Capital co-founder"},
    principle:{ru:"Понимать риск важнее, чем просто прогнозировать доходность.",en:"Understanding risk matters more than forecasting a return."},
    explanation:{ru:"Циклы, неопределённость и цена ошибки формируют качество инвестиционных решений.",en:"Cycles, uncertainty and the cost of error shape investment quality."},
    connection:{ru:"VETO связывает решение с режимом рынка, неопределённостью и последствиями.",en:"VETO links a decision to its regime, uncertainty and consequences."}
  },
  {
    id:"seykota",name:"Ed Seykota",category:"trader",dotIndex:268,
    role:{ru:"Системный трендовый трейдер",en:"Systematic trend-following trader"},
    principle:{ru:"Дисциплина исполнения системы не менее важна, чем сама система.",en:"Following a system consistently matters as much as designing it."},
    explanation:{ru:"Систематический подход уменьшает зависимость решений от кратковременных эмоций.",en:"A systematic approach reduces dependence on short-lived emotions."},
    connection:{ru:"VETO может сохранять правила и проверять их соблюдение без подмены доказательств эмоциями.",en:"VETO can track rule adherence while keeping emotions separate from evidence."}
  },
];

export const GENESIS_MIND_CATEGORIES = [
  {id:"all",ru:"Все",en:"All"},
  {id:"trader",ru:"Трейдеры",en:"Traders"},
  {id:"investor",ru:"Инвесторы",en:"Investors"},
  {id:"risk",ru:"Риск",en:"Risk"},
  {id:"macro",ru:"Макро",en:"Macro"},
] as const;
