export const BINANCE_FORBIDDEN_READ_ONLY_FLAGS = [
  "enableWithdrawals",
  "enableInternalTransfer",
  "permitsUniversalTransfer",
  "enableMargin",
  "enableFutures",
  "enableVanillaOptions",
  "enableFixApiTrade",
  "enableSpotAndMarginTrading",
  "enablePortfolioMarginTrading",
] as const;

export function containsSensitivePermission(value: unknown): boolean {
  if (typeof value === "string") return /(trade|withdraw|transfer|order|position)/i.test(value);
  if (Array.isArray(value)) return value.some(containsSensitivePermission);
  if (value && typeof value === "object") return Object.values(value).some(containsSensitivePermission);
  return false;
}

export function isBinanceStrictReadOnly(data: Record<string, unknown> | null): boolean {
  return Boolean(
    data &&
    data.enableReading === true &&
    !BINANCE_FORBIDDEN_READ_ONLY_FLAGS.some((field) => data[field] === true),
  );
}

export function isBybitStrictReadOnly(account: Record<string, unknown> | null): boolean {
  return Boolean(
    account &&
    Number(account.readOnly) === 1 &&
    !containsSensitivePermission(account.permissions),
  );
}
