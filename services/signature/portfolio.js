const panel = byId("portfolioBody");
const groups = ["Overview", "Positions", "Assets", "Performance", "History", "Accounts"];
let section = "Overview",
  data = null,
  hidden = false,
  paper = false;
document.head.insertAdjacentHTML(
  "beforeend",
  "<style>html,body{height:auto!important;max-height:none!important;overflow-y:auto!important;overflow-x:hidden!important;touch-action:pan-x pan-y}main{padding-bottom:calc(120px + env(safe-area-inset-bottom))!important}#portfolioTabs{overflow-x:auto;white-space:nowrap}#portfolioBody{min-width:0;overflow:auto;overflow-wrap:anywhere}#portfolioBody td,#portfolioBody th{padding:12px;text-align:left;white-space:nowrap}</style>",
);
function paint() {
  byId("portfolioTabs").innerHTML = groups
    .map(
      (x) =>
        '<button class="py-3 text-xs shrink-0" style="opacity:' +
        (x === section ? 1 : 0.6) +
        '">' +
        x +
        "</button>",
    )
    .join("");
  byId("portfolioTabs")
    .querySelectorAll("button")
    .forEach(
      (btn) =>
        (btn.onclick = () => {
          section = btn.textContent;
          paint();
        }),
    );
  byId("stateBadge").textContent = paper ? "PAPER" : data ? "READ ONLY" : "NOT CONNECTED";
  byId("stateBannerTxt").textContent = paper
    ? "Local · no execution"
    : data
      ? "Binance · " + utc(data.observedAt) + (data.partial.length ? " · Partial coverage" : "")
      : "Binance · private access required";
  byId("stateDot").classList.toggle("dot-ok", !!data && !paper);
  panel.replaceChildren();
  if (paper) {
    panel.textContent = "No local paper ledger attached.";
    return;
  }
  if (!data) {
    panel.innerHTML =
      '<div class="py-6 space-y-3"><h2 class="text-lg font-semibold">Binance · Read only</h2><p class="text-sm">Account data is unavailable. Only a protected server can connect. Never paste API keys into this page.</p><button class="v-btn-primary h-8 px-3 rounded-md text-xs">Check connection</button></div>';
    panel.querySelector("button").onclick = sync;
    return;
  }
  if (hidden) {
    panel.textContent = "••••••";
    return;
  }
  const entries = {
    Overview: [
      {
        account: "USD-M",
        equity: data.equity,
        unrealized: data.unrealized,
        gross: data.gross,
        leverage: data.leverage,
        largestShare: data.largestShare,
      },
    ],
    Positions: data.positions,
    Assets: data.balances,
    Performance: data.totals,
    History: [...data.income, ...data.trades],
    Accounts: [
      {
        venue: "Binance",
        spot: "Read only",
        futures: data.equity == null ? "Unavailable" : "Read only",
        execution: "Disabled",
      },
    ],
  }[section];
  if (!entries?.length) {
    panel.textContent = "No verified rows available for this scope.";
    return;
  }
  const keys = [...new Set(entries.flatMap((x) => Object.keys(x)))];
  const table = document.createElement("table");
  table.className = "text-xs mono w-full";
  for (const row of [Object.fromEntries(keys.map((k) => [k, k])), ...entries]) {
    const tr = table.insertRow();
    for (const key of keys)
      tr.insertCell().textContent =
        key === "time" && Number.isFinite(row.time) ? new Date(row.time).toISOString() : (row[key] ?? "—");
  }
  panel.appendChild(table);
}
let busy = false;
async function sync() {
  if (busy || document.hidden) return;
  busy = true;
  const value = await requestData("account");
  busy = false;
  if (value || data) {
    data = fresh(value) ? value : null;
    paint();
  } else if (!paper) byId("stateBannerTxt").textContent = "Binance · private access required";
}
setInterval(() => {
  if (data && !fresh(data)) {
    data = null;
    paint();
  }
}, 2500);
setInterval(() => {
  if (data && !paper) sync();
}, 20000);
document.addEventListener("visibilitychange", sync);
byId("btnPrivacy").onclick = () => {
  hidden = !hidden;
  paint();
};
byId("btnAskVetoTop").onclick = () => jump("veto-ai");
document.querySelectorAll("[data-mode]").forEach(
  (btn) =>
    (btn.onclick = () => {
      paper = btn.dataset.mode === "paper";
      paint();
    }),
);
lucide.createIcons();
paint();
sync();
