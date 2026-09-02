import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import {
  portfolioScenario,
  userRiskPreview,
} from "@/domain/product-intelligence";
import { useI18n } from "@/lib/i18n";
import "./product-intelligence.css";

export function DecisionPersonalContext({
  symbol,
  marketState,
}: {
  symbol: string;
  marketState: string;
}) {
  const { locale } = useI18n(),
    ru = locale === "ru",
    account = useHyperliquidAccount(),
    now = useEvidenceClock();
  const [notional, setNotional] = useState("1000"),
    [side, setSide] = useState("LONG"),
    [leverage, setLeverage] = useState("2"),
    [concentration, setConcentration] = useState("25");
  const [trades, setTrades] = useState(""),
    [maxTrades, setMaxTrades] = useState("12"),
    [loss, setLoss] = useState(""),
    [maxLoss, setMaxLoss] = useState("2"),
    [maxSize, setMaxSize] = useState("1000"),
    [cooldown, setCooldown] = useState(false),
    [confirmed, setConfirmed] = useState(false);
  const snapshot =
    account.status === "LIVE" &&
    account.snapshot?.address.toLowerCase() === account.address.toLowerCase()
      ? account.snapshot
      : null;
  const numeric = (s: string) => (s.trim() ? Number(s) : NaN);
  const scenario = portfolioScenario(
    snapshot
      ? {
          equity: snapshot.accountValue,
          observedAt: snapshot.fetchedAt,
          positions: snapshot.positions.map((p) => ({
            symbol: p.symbol,
            signedNotional:
              (p.side === "LONG" ? 1 : -1) * Math.abs(p.positionValue),
          })),
        }
      : null,
    symbol,
    (side === "LONG" ? 1 : -1) * numeric(notional),
    now,
    {
      grossLeverage: numeric(leverage),
      assetConcentration: numeric(concentration) / 100,
    },
  );
  const preview = confirmed
    ? userRiskPreview({
        tradesToday: numeric(trades),
        maxTrades: numeric(maxTrades),
        lossPct: numeric(loss),
        maxLossPct: numeric(maxLoss),
        notional: numeric(notional),
        maxNotional: numeric(maxSize),
        cooldown,
      })
    : null;
  return (
    <div className="product-personal-grid">
      <section className="product-card">
        <header>
          <span>PORTFOLIO → DECISION CONTEXT</span>
          <h2>
            {ru ? "Что изменит эта позиция" : "What this position would change"}
          </h2>
        </header>
        <p className="product-note">
          {symbol} · MARKET {marketState}.{" "}
          {ru
            ? "Сценарий дополнительной позиции. Встречная сделка не считается закрытием существующей."
            : "Additional-position scenario. An opposing trade is not assumed to close an existing leg."}
        </p>
        <div className="product-inputs">
          <label>
            {ru ? "Номинал, USD" : "Notional, USD"}
            <input
              type="number"
              min="0"
              value={notional}
              onChange={(e) => setNotional(e.target.value)}
            />
          </label>
          <label>
            {ru ? "Направление" : "Direction"}
            <select value={side} onChange={(e) => setSide(e.target.value)}>
              <option>LONG</option>
              <option>SHORT</option>
            </select>
          </label>
          <label>
            {ru ? "Лимит gross-плеча" : "Gross leverage limit"}
            <input
              type="number"
              min=".01"
              step=".1"
              value={leverage}
              onChange={(e) => setLeverage(e.target.value)}
            />
          </label>
          <label>
            {ru ? "Лимит актива, % equity" : "Asset limit, % equity"}
            <input
              type="number"
              min=".1"
              value={concentration}
              onChange={(e) => setConcentration(e.target.value)}
            />
          </label>
        </div>
        {scenario ? (
          <>
            <div className="product-metrics">
              <div>
                <small>Gross leverage</small>
                <strong>
                  {scenario.grossBefore.toFixed(2)} →{" "}
                  {scenario.grossAfter.toFixed(2)}x
                </strong>
              </div>
              <div>
                <small>
                  {ru ? "Gross-концентрация" : "Gross concentration"}
                </small>
                <strong>
                  {(scenario.concentrationBefore * 100).toFixed(1)} →{" "}
                  {(scenario.concentrationAfter * 100).toFixed(1)}%
                </strong>
              </div>
              <div>
                <small>
                  {ru
                    ? "Допустимый дополнительный номинал по введённым лимитам"
                    : "Additional capacity under entered limits"}
                </small>
                <strong>
                  ${scenario.maximumAdditionalNotional.toFixed(0)}
                </strong>
              </div>
            </div>
            <p
              className={
                scenario.state === "LIMIT_EXCEEDED"
                  ? "product-warning"
                  : "product-note"
              }
            >
              {scenario.state}
            </p>
          </>
        ) : (
          <p className="product-empty">
            {ru
              ? "Нужен свежий read-only снимок аккаунта и корректные параметры."
              : "A fresh read-only account snapshot and valid parameters are required."}{" "}
            <Link to="/account">
              {ru ? "Подключить аккаунт" : "Connect account"} ↗
            </Link>
          </p>
        )}
        <p className="product-note">
          SCENARIO ONLY ·{" "}
          {ru
            ? "Расчёт в браузере. Не является серверным допуском капитала."
            : "Browser calculation. Not server-authorized capital admission."}
        </p>
      </section>
      <section className="product-card">
        <header>
          <span>USER RISK GATE</span>
          <h2>
            {ru
              ? "Ваши ограничения — до сделки"
              : "Your constraints, before the trade"}
          </h2>
        </header>
        <p className="product-note">
          {ru
            ? "Ручной предварительный расчёт. Он не определяет эмоции или психологическое состояние."
            : "Self-reported preview. It does not infer emotions or diagnose a psychological state."}
        </p>
        <div className="product-inputs">
          <label>
            {ru ? "Сделок сегодня" : "Trades today"}
            <input
              type="number"
              min="0"
              value={trades}
              onChange={(e) => setTrades(e.target.value)}
            />
          </label>
          <label>
            {ru ? "Дневной лимит сделок" : "Daily trade limit"}
            <input
              type="number"
              min="1"
              value={maxTrades}
              onChange={(e) => setMaxTrades(e.target.value)}
            />
          </label>
          <label>
            {ru ? "Дневной убыток, %" : "Daily loss, %"}
            <input
              type="number"
              min="0"
              step=".1"
              value={loss}
              onChange={(e) => setLoss(e.target.value)}
            />
          </label>
          <label>
            {ru ? "Лимит убытка, %" : "Loss limit, %"}
            <input
              type="number"
              min=".01"
              step=".1"
              value={maxLoss}
              onChange={(e) => setMaxLoss(e.target.value)}
            />
          </label>
          <label>
            {ru ? "Лимит позиции, USD" : "Position limit, USD"}
            <input
              type="number"
              min=".01"
              value={maxSize}
              onChange={(e) => setMaxSize(e.target.value)}
            />
          </label>
        </div>
        <label className="product-check">
          <input
            type="checkbox"
            checked={cooldown}
            onChange={(e) => setCooldown(e.target.checked)}
          />
          {ru ? "Период паузы активен" : "Cooldown is active"}
        </label>
        <label className="product-check">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          {ru
            ? "Подтверждаю введённые данные для предварительного расчёта"
            : "Confirm self-reported inputs for preview"}
        </label>
        <div role="status">
          <strong>{preview?.state ?? "USER INPUT REQUIRED"}</strong>
          {preview?.reasons.map((reason) => (
            <p key={reason} className="product-warning">
              {reason}
            </p>
          ))}
        </div>
        <p className="product-note">
          {ru
            ? "Серверное исполнение ограничений требует owner-scoped истории и политики. Эта форма ничего не активирует и не сохраняет."
            : "Server enforcement requires owner-scoped history and policy. This form does not activate or persist a policy."}
        </p>
      </section>
    </div>
  );
}
