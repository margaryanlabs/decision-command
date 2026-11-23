import { useId, useState } from "react";
import { discountedCashFlow, reverseDcfGrowth } from "@/domain/veto-invest-dcf";
import { useI18n } from "@/lib/i18n";

const fields = [
  { key: "baseFcff", en: "Base unlevered FCF (USD millions)", ru: "Базовый FCFF (млн USD)", initial: "", step: "any" },
  { key: "growth", en: "Annual FCF growth (%)", ru: "Годовой рост FCFF (%)", initial: "5", step: "0.1" },
  { key: "discount", en: "Discount rate (%)", ru: "Ставка дисконтирования (%)", initial: "9", step: "0.1" },
  { key: "terminalGrowth", en: "Perpetual growth (%)", ru: "Рост в постпрогнозном периоде (%)", initial: "2", step: "0.1" },
  { key: "years", en: "Forecast years", ru: "Лет прогноза", initial: "5", step: "1" },
  { key: "netDebt", en: "Net debt (USD millions)", ru: "Чистый долг (млн USD)", initial: "", step: "any" },
  { key: "target", en: "Target enterprise value (USD millions)", ru: "Целевая стоимость бизнеса (млн USD)", initial: "", step: "any" },
] as const;

type Form = Record<(typeof fields)[number]["key"], string>;
const initial = Object.fromEntries(fields.map(field => [field.key, field.initial])) as Form;
const parse = (value: string) => value.trim() ? Number(value) : NaN;

export function VetoInvestValuation() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const heading = useId();
  const [form, setForm] = useState(initial);
  const assumptions = {
    baseFcff: parse(form.baseFcff),
    growth: parse(form.growth) / 100,
    discount: parse(form.discount) / 100,
    terminalGrowth: parse(form.terminalGrowth) / 100,
    years: parse(form.years),
    netDebt: form.netDebt ? parse(form.netDebt) : 0,
  };
  const valuation = discountedCashFlow(assumptions);
  const implied = reverseDcfGrowth(assumptions, parse(form.target));
  const tr = (en: string, translated: string) => ru ? translated : en;
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });
  const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const amount = (value: number | undefined) => value === undefined || !Number.isFinite(value * 1e6) ? "—" : money.format(value * 1e6);

  return <section className="veto-invest-filings__valuation" aria-labelledby={heading}>
    <h2 id={heading}>{tr("Valuation lab", "Оценка стоимости")}</h2>
    <p>{tr("Enter your own assumptions. DCF adjusts enterprise value as you change inputs. Reverse DCF estimates the constant growth rate implied by your target enterprise value.", "Введите свои допущения. DCF пересчитывает стоимость бизнеса при изменении параметров. Обратный DCF показывает темп роста, соответствующий заданной стоимости.")}</p>
    <div className="veto-invest-filings__inputs">
      {fields.map(field => <label key={field.key}>{ru ? field.ru : field.en}
        <input type="number" inputMode={field.key === "years" ? "numeric" : "decimal"} step={field.step}
          value={form[field.key]} onChange={event => setForm({ ...form, [field.key]: event.target.value })}
          placeholder={field.key === "netDebt" || field.key === "target" ? tr("Optional", "Необязательно") : undefined}/>
      </label>)}
    </div>
    {form.baseFcff && !valuation ? <p role="status">{tr("Use a positive base FCFF, a 3–10 year horizon and a discount rate above perpetual growth.", "Укажите положительный FCFF, горизонт 3–10 лет и ставку дисконтирования выше постпрогнозного роста.")}</p> : null}
    <dl className="veto-invest-filings__valuation-output" aria-live="polite">
      <div><dt>{tr("Enterprise value", "Стоимость бизнеса")}</dt><dd>{amount(valuation?.enterpriseValue)}</dd></div>
      <div><dt>{tr("Equity value", "Стоимость собственного капитала")}</dt><dd>{amount(form.netDebt ? valuation?.equityValue : undefined)}</dd></div>
      <div><dt>{tr("Present value of terminal cash flows", "Текущая стоимость постпрогнозного потока")}</dt><dd>{amount(valuation?.presentValueOfTerminal)}</dd></div>
      <div><dt>{tr("Implied annual FCF growth", "Подразумеваемый годовой рост FCFF")}</dt><dd>{implied === null ? "—" : pct.format(implied)}</dd></div>
    </dl>
    {form.target && implied === null ? <p role="status">{tr("The target needs valid assumptions and an implied growth rate between −90% and 150%.", "Для цели нужны корректные допущения и подразумеваемый рост от −90% до 150%.")}</p> : null}
    <p className="veto-invest-filings__method">{tr("Discounted annual unlevered cash flows plus perpetuity terminal value. Equity value also requires net debt. Reported operating cash flow less capital expenditure is shown separately in the filings view.", "Дисконтированные годовые FCFF плюс стоимость бессрочного постпрогнозного потока. Для оценки собственного капитала нужен чистый долг. Отчётный операционный поток за вычетом капзатрат показан отдельно.")}</p>
  </section>;
}
