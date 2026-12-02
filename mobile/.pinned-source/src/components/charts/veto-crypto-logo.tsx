import { useState } from "react";

// A public CC0 cryptocurrency-colour catalog provides many recognizable
// logos. Hyperliquid also lists newer tokens not in the icon collection:
// those must display their real ticker, never another token's logo.
const ICON_API = "https://api.iconify.design/cryptocurrency-color/";

export function VetoCryptoLogo({ ticker, compact = false }: {
  ticker: string;
  compact?: boolean;
}) {
  const code = /^[A-Z0-9]{1,12}$/.test(ticker.toUpperCase())
    ? ticker.toLowerCase() : null;
  const [failedCode, setFailedCode] = useState<string | null>(null);
  const showImage = code != null && code !== failedCode;
  return (
    <span className={"v52-coin-logo" + (compact ? " is-compact" : "")}
      data-v52-coin-logo={ticker} data-logo-fallback={showImage ? "false" : "true"}
      aria-hidden="true">
      <span className="v52-coin-fallback">{ticker.slice(0, 1).toUpperCase() || "◆"}</span>
      {showImage && <img
        src={ICON_API + code + ".svg"}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedCode(code)}
      />}
    </span>
  );
}
