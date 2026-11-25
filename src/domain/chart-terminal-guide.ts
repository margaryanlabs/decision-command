export const CHART_GUIDE_KEY="veto-chart-terminal-guide-v1";
export const CHART_GUIDE_STEPS=[
 {id:"market",target:"[data-v43-market-picker] > summary",ru:["Выберите рынок","Найдите инструмент и проверьте биржу, Spot или Perpetual. Одинаковые тикеры на разных площадках не означают одинаковые котировки."],en:["Choose a market","Find an instrument and check its venue, Spot or Perpetual. Identical tickers on different venues are not identical quotes."]},
 {id:"interval",target:"[data-vcp-timeframes] .vcp-tf-trigger",ru:["Выберите интервал","Откройте меню таймфреймов. Расширенные интервалы пока доступны в режиме наблюдения; это не разрешение для стратегии."],en:["Choose a timeframe","Open the timeframe menu. Extended intervals are currently observation-only; this does not grant strategy access."]},
 {id:"layers",target:"[data-v60-mode-trigger]",ru:["Настройте AutoCharts","Clean оставляет цену и ваши рисунки, Smart показывает ключевую структуру, Pro — дополнительные аналитические слои."],en:["Configure AutoCharts","Clean keeps price and your drawings, Smart shows key structure, and Pro adds analytical layers."]},
 {id:"tools",target:'[data-v18-chart-tools] button[aria-controls="v16-advanced-controls"]',ru:["Добавьте инструменты","Откройте индикаторы и рисунки. Настройки отображения не изменяют исходные рыночные данные."],en:["Add chart tools","Open indicators and drawing tools. Display preferences do not change source market data."]},
 {id:"lens",target:".v17-lens-trigger",ru:["Изучите VETO Lens","Выберите линию или событие структуры. Изучите обоснование, время подтверждения и условие отмены."],en:["Explore VETO Lens","Select a line or structure event. Inspect its evidence, confirmation time and invalidation."]},
 {id:"decision",target:"[data-v137-chart-hud] > summary",ru:["Проверьте решение","Различайте условный сценарий и торговый допуск. WAIT не означает приказ открыть позицию. Risk Budget — предварительный расчёт."],en:["Review a decision","Separate a conditional setup from trade admission. WAIT is not an order to open a position. Risk Budget is preliminary math."]},
] as const;
export type ChartGuideId=typeof CHART_GUIDE_STEPS[number]["id"];
export function readChartGuideProgress(value:unknown):ChartGuideId[]{
 return Array.isArray(value)?CHART_GUIDE_STEPS.filter(step=>value.includes(step.id)).map(step=>step.id):[];
}
export function markChartGuideStep(value:unknown,id:unknown):ChartGuideId[]{
 return readChartGuideProgress([...readChartGuideProgress(value),id]);
}
