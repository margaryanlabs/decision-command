const SCALE = 100_000_000n;
const LIMIT = 1_000_000_000_000n * SCALE;
const MAX_ROWS = 3_661;
export const LEDGER_MAX_INPUT = 280_000;
export const PORTFOLIO_PERFORMANCE_TRANSFER = "veto-portfolio-performance-transfer-v1";
export const LEDGER_HEADER = "date,type,instrument,quantity,price,fee,currency,fx";
export const LEDGER_CURRENCIES = ["USD", "EUR", "GBP", "CHF", "JPY", "CAD"] as const;
export type LedgerCurrency = (typeof LEDGER_CURRENCIES)[number];
export type LedgerListing = { id: string; currency: string };

type Holding = { units: bigint; cost: bigint; mark: { date: string; unitInBase: bigint } | null };
type LedgerValuation = { date: string; value: bigint | null; externalFlow: bigint; hasCashFlow: boolean };
type PerformanceConversion =
  | { status: "ready"; csv: string; omittedDates: number }
  | { status: "missing-cash-flow-valuation" | "unsupported-valuation"; date: string }
  | { status: "insufficient-valuations" };
type Event = "DEPOSIT" | "WITHDRAWAL" | "BUY" | "SELL" | "DIVIDEND" | "FEE" | "SPLIT" | "MARK";
const cashEvents = new Set<Event>(["DEPOSIT", "WITHDRAWAL", "FEE"]);
const positionEvents = new Set<Event>(["BUY", "SELL", "DIVIDEND", "SPLIT", "MARK"]);
const priceEvents = new Set<Event>(["BUY", "SELL", "MARK"]);

export class LedgerError extends Error {
  readonly code: string;
  readonly row: number | undefined;

  constructor(code: string, row?: number) {
    super(code);
    this.code = code;
    this.row = row;
  }
}

const rounded = (numerator: bigint, denominator: bigint) =>
  (numerator + denominator / 2n) / denominator;
const multiply = (left: bigint, right: bigint) => rounded(left * right, SCALE);
const numeric = (value: bigint) => Number(value) / Number(SCALE);
function decimal(amount: bigint): string {
  const absolute = amount < 0n ? -amount : amount;
  const fraction = (absolute % SCALE).toString().padStart(8, "0").replace(/0+$/, "");
  return (amount < 0n ? "-" : "") + (absolute / SCALE).toString() + (fraction ? "." + fraction : "");
}
const markValue = (holding: Holding, date: string) => holding.mark?.date === date
  ? rounded(holding.units * holding.mark.unitInBase, SCALE * SCALE) : null;
const validCurrency = (value: string): value is LedgerCurrency =>
  LEDGER_CURRENCIES.includes(value as LedgerCurrency);

function readAmount(raw: string, row: number, positive = true): bigint {
  if (!/^\d{1,12}(?:\.\d{1,8})?$/.test(raw)) throw new LedgerError("INVALID_NUMBER", row);
  const [whole, fractional = ""] = raw.split(".");
  const amount = BigInt(whole!) * SCALE + BigInt(fractional.padEnd(8, "0"));
  if (positive && amount === 0n) throw new LedgerError("INVALID_NUMBER", row);
  return amount;
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = new Date(value + "T00:00:00Z");
  return Number.isFinite(time.valueOf()) && time.toISOString().slice(0, 10) === value;
}

/** Base-currency cash book, weighted-average research cost, dated manual marks. */
export function summarizePortfolioLedger(input: string, base: LedgerCurrency, listings: readonly LedgerListing[]) {
  if (!validCurrency(base)) throw new LedgerError("INVALID_CURRENCY");
  if (input.length > LEDGER_MAX_INPUT) throw new LedgerError("INPUT_TOO_LARGE");
  const records = input.replace(/^\ufeff/, "").trim().split(/\r?\n/);
  if (records[0] !== LEDGER_HEADER) throw new LedgerError("INVALID_HEADER");
  if (records.length < 2 || records.length > MAX_ROWS + 1) throw new LedgerError("INVALID_ROW_COUNT");

  const market = new Map(listings.map(listing => [listing.id, listing]));
  const holdings = new Map<string, Holding>();
  let cash = 0n;
  let contributions = 0n;
  let realized = 0n;
  let dividends = 0n;
  let expenses = 0n;
  let asOf = "";
  let previousContributions = 0n;
  let hasCashFlow = false;
  const valuations: LedgerValuation[] = [];

  function closeDate() {
    let value: bigint | null = cash;
    for (const holding of holdings.values()) {
      if (holding.units === 0n) continue;
      const mark = markValue(holding, asOf);
      if (mark === null) {
        value = null;
        break;
      }
      value += mark;
    }
    valuations.push({ date: asOf, value, externalFlow: contributions - previousContributions, hasCashFlow });
    previousContributions = contributions;
    hasCashFlow = false;
  }

  const journal = records.slice(1).map((record, index) => {
    const row = index + 2;
    const fields = record.split(",").map(field => field.trim());
    if (fields.length !== 8) throw new LedgerError("INVALID_COLUMNS", row);
    const [date, action, id, q, p, fees, currency, rate] = fields as
      [string, Event, string, string, string, string, string, string];
    if (!validDate(date) || date < asOf) throw new LedgerError("INVALID_DATE_ORDER", row);
    if (asOf && date !== asOf) closeDate();
    asOf = date;
    const cashEvent = cashEvents.has(action);
    const positionEvent = positionEvents.has(action);
    if (!cashEvent && !positionEvent) throw new LedgerError("INVALID_EVENT", row);
    const listing = market.get(id);
    if ((cashEvent && id) || (positionEvent && !listing))
      throw new LedgerError("UNKNOWN_INSTRUMENT", row);
    const priceEvent = priceEvents.has(action);
    if ((!priceEvent && p) || ((action === "SPLIT" || action === "MARK" || cashEvent) && fees))
      throw new LedgerError("UNEXPECTED_AMOUNT", row);

    if (action === "MARK" && q) throw new LedgerError("UNEXPECTED_AMOUNT", row);
    const quantity = action === "MARK" ? 0n : readAmount(q, row);
    const price = priceEvent ? readAmount(p, row) : 0n;
    const fee = fees ? readAmount(fees, row, false) : 0n;
    const existing = holdings.get(id);
    let change = 0n;
    let disposal: bigint | null = null;

    if (action === "SPLIT") {
      if (currency || rate) throw new LedgerError("UNEXPECTED_AMOUNT", row);
      if (!existing || existing.units === 0n) throw new LedgerError("NO_HOLDING", row);
      const scaled = existing.units * quantity;
      if (scaled % SCALE !== 0n || scaled / SCALE === 0n)
        throw new LedgerError("FRACTIONAL_SPLIT", row);
      existing.units = scaled / SCALE;
      if (existing.units > LIMIT) throw new LedgerError("AMOUNT_LIMIT", row);
      existing.mark = null;
    } else {
      if (!validCurrency(currency) || (listing && listing.currency !== currency))
        throw new LedgerError("INVALID_CURRENCY", row);
      const fx = readAmount(rate, row);
      if (currency === base && fx !== SCALE) throw new LedgerError("INVALID_BASE_FX", row);
      // For trading, apply the source FX to the exact notional before rounding.
      const cashAmount = priceEvent ? rounded(quantity * price * fx, SCALE * SCALE)
        : multiply(quantity, fx);
      const baseFee = multiply(fee, fx);
      if (cashAmount > LIMIT || baseFee > LIMIT) throw new LedgerError("AMOUNT_LIMIT", row);

      switch (action) {
        case "DEPOSIT":
          change = cashAmount; contributions += change; hasCashFlow = true; break;
        case "WITHDRAWAL":
          change = -cashAmount; contributions += change; hasCashFlow = true; break;
        case "FEE":
          change = -cashAmount; expenses += cashAmount; break;
        case "BUY": {
          if (cashAmount === 0n) throw new LedgerError("BELOW_PRECISION", row);
          const holding = existing ?? { units: 0n, cost: 0n, mark: null };
          change = -cashAmount - baseFee;
          holding.units += quantity;
          holding.cost -= change;
          if (holding.units > LIMIT || holding.cost > LIMIT) throw new LedgerError("AMOUNT_LIMIT", row);
          holdings.set(id, holding);
          break;
        }
        case "SELL": {
          if (!existing || existing.units < quantity) throw new LedgerError("INSUFFICIENT_UNITS", row);
          if (cashAmount === 0n) throw new LedgerError("BELOW_PRECISION", row);
          const released = rounded(existing.cost * quantity, existing.units);
          existing.units -= quantity;
          existing.cost -= released;
          change = cashAmount - baseFee;
          disposal = change - released;
          realized += disposal;
          if (existing.units === 0n) existing.mark = null;
          break;
        }
        case "DIVIDEND":
          if (!existing) throw new LedgerError("NO_HOLDING", row);
          if (baseFee > cashAmount) throw new LedgerError("UNEXPECTED_AMOUNT", row);
          change = cashAmount - baseFee;
          dividends += change;
          break;
        case "MARK":
          if (!existing || existing.units === 0n) throw new LedgerError("NO_HOLDING", row);
          existing.mark = { date, unitInBase: price * fx };
          break;
      }
    }
    cash += change;
    if (cash < 0n) throw new LedgerError("INSUFFICIENT_CASH", row);
    if ([cash, contributions, realized, dividends, expenses].some(total => total > LIMIT || total < -LIMIT))
      throw new LedgerError("AMOUNT_LIMIT", row);
    return {
      row, date, action, instrument: id || null, quantity: numeric(quantity), currency: currency || null,
      cashChange: numeric(change), cashAfter: numeric(cash), realized: disposal === null ? null : numeric(disposal),
    };
  });
  closeDate();

  let bookCost = 0n;
  let markedTotal = 0n;
  let missingMarks = 0;
  const positions = [...holdings].filter(([, holding]) => holding.units > 0n).map(([id, holding]) => {
    bookCost += holding.cost;
    const value = markValue(holding, asOf);
    if (value === null) missingMarks++;
    else markedTotal += value;
    return {
      id, quantity: numeric(holding.units), costBasis: numeric(holding.cost),
      marketValue: value === null ? null : numeric(value),
      unrealized: value === null ? null : numeric(value - holding.cost),
      markDate: holding.mark?.date ?? null,
    };
  });
  if (bookCost > LIMIT || cash + markedTotal > LIMIT) throw new LedgerError("AMOUNT_LIMIT");
  return {
    asOf, base, positions, journal, valuations, cash: numeric(cash), contributions: numeric(contributions),
    realized: numeric(realized), dividends: numeric(dividends), expenses: numeric(expenses),
    bookCost: numeric(bookCost), missingMarks, marketValue: missingMarks ? null : numeric(markedTotal),
    netAssetValue: missingMarks ? null : numeric(cash + markedTotal),
    unrealized: missingMarks ? null : numeric(markedTotal - bookCost),
  };
}

/** Closing valuations with all external flows assigned to the end of their recorded date. */
export function convertLedgerToPerformance(valuations: readonly LedgerValuation[]): PerformanceConversion {
  const rows: string[] = [];
  let omittedDates = 0;
  for (const { date, value, externalFlow, hasCashFlow } of valuations) {
    if (value === null) {
      if (hasCashFlow) return { status: "missing-cash-flow-valuation", date };
      omittedDates++;
      continue;
    }
    if (!rows.length && value === 0n) continue;
    const flow = rows.length ? externalFlow : 0n;
    if (value - flow < 0n || value > LIMIT) return { status: "unsupported-valuation", date };
    rows.push([date, decimal(value), decimal(flow)].join(","));
  }
  if (rows.length < 2) return { status: "insufficient-valuations" };
  return { status: "ready", csv: ["date,value,external_flow", ...rows].join("\n"), omittedDates };
}
