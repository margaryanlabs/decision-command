import { useState, type CSSProperties } from "react";
import { ASSETS, normalizeAssetSymbol } from "@/domain/asset-catalog";
import { cn } from "@/lib/utils";

const MARKS: Record<string, string> = {
  BTC: "btc",
  ETH: "eth",
  SOL: "sol",
  BNB: "bnb",
  XRP: "xrp",
  AAVE: "aave",
  DOGE: "doge",
  AVAX: "avax",
  LINK: "link",
  SUI: "sui",
  AAPL: "apple",
  NVDA: "nvidia",
  MSFT: "microsoft",
  AMZN: "amazon",
  META: "meta",
  GOOGL: "google",
  TSLA: "tesla",
};
const ELEMENTS: Record<string, [string, string]> = {
  XAU: ["Au", "79"],
  XAG: ["Ag", "47"],
  COPPER: ["Cu", "29"],
  WTI: ["Oil", "WTI"],
  BRENT: ["Oil", "BRN"],
};

function CurrencyFlag({ currency }: { currency: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="currency-flag">
      <circle
        cx="12"
        cy="12"
        r="12"
        fill={currency === "EUR" ? "#153ba3" : currency === "GBP" ? "#172a6b" : "#f5f5f5"}
      />
      {currency === "EUR"
        ? Array.from({ length: 12 }, (_, index) => (
            <circle
              key={index}
              cx={12 + 7 * Math.cos((index * Math.PI) / 6)}
              cy={12 + 7 * Math.sin((index * Math.PI) / 6)}
              r=".85"
              fill="#ffe264"
            />
          ))
        : null}
      {currency === "JPY" ? <circle cx="12" cy="12" r="5.3" fill="#c32438" /> : null}
      {currency === "USD" ? (
        <>
          <path d="M3 4h18M1 8h22M0 12h24M1 16h22M3 20h18" stroke="#c64650" strokeWidth="2" />
          <path d="M3 3h10v10H0V9z" fill="#2d4479" />
          <path d="M4 5h1m3 0h1M3 8h1m3 0h1M2 11h1m3 0h1m3 0h1" stroke="white" />
        </>
      ) : null}
      {currency === "GBP" ? (
        <>
          <path d="m3 3 18 18M21 3 3 21" stroke="white" strokeWidth="4" />
          <path d="m3 3 18 18M21 3 3 21" stroke="#c32d42" strokeWidth="1.5" />
          <path d="M12 0v24M0 12h24" stroke="white" strokeWidth="7" />
          <path d="M12 0v24M0 12h24" stroke="#c32d42" strokeWidth="4" />
        </>
      ) : null}
    </svg>
  );
}

export function AssetMark({
  symbol,
  size = 36,
  className,
}: {
  symbol: string;
  size?: number;
  className?: string;
}) {
  const normalized = normalizeAssetSymbol(symbol);
  const asset = ASSETS[normalized];
  const mark = MARKS[normalized];
  const [failed, setFailed] = useState<string | null>(null);
  const element = ELEMENTS[normalized];
  const fx = asset?.assetClass === "fx" && normalized.length === 6;
  return (
    <span
      className={cn("asset-mark", "asset-mark--" + (asset?.assetClass ?? "unknown"), className)}
      style={{ "--asset-size": size + "px" } as CSSProperties}
      aria-hidden="true"
    >
      {mark && failed !== mark ? (
        <img
          src={"/assets/marks/" + mark + ".svg"}
          width={size}
          height={size}
          alt=""
          onError={() => setFailed(mark)}
        />
      ) : fx ? (
        <span className="currency-pair">
          <CurrencyFlag currency={normalized.slice(0, 3)} />
          <CurrencyFlag currency={normalized.slice(3)} />
        </span>
      ) : element ? (
        <span className="element-mark">
          <small>{element[1]}</small>
          <b>{element[0]}</b>
        </span>
      ) : (
        <span className="asset-monogram">
          {asset?.assetClass === "rates"
            ? normalized.replace("US", "")
            : normalized === "SPX"
              ? "S&P"
              : normalized.slice(0, 3)}
        </span>
      )}
    </span>
  );
}

export function AssetIdentity({
  symbol,
  size = 36,
  compact = false,
  className,
}: {
  symbol: string;
  size?: number;
  compact?: boolean;
  className?: string;
}) {
  const normalized = normalizeAssetSymbol(symbol);
  const asset = ASSETS[normalized];
  return (
    <span className={cn("asset-identity", className)}>
      <AssetMark symbol={normalized} size={size} />
      <span className="asset-identity-copy">
        <strong>{normalized}</strong>
        {!compact && <span>{asset?.name ?? symbol}</span>}
      </span>
    </span>
  );
}
