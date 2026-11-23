/**
 * HELIX V243 / Operator Passport — source-bound display of existing server
 * account + managed-bot risk terms. No extra endpoint, no computed grant,
 * no order mutation and no reuse of the Paper-only Risk Mandate preview.
 */
import {ArrowUpRight,ShieldCheck,ShieldAlert} from "lucide-react";
import {Link} from "@tanstack/react-router";
import "./veto-helix-operator-v243.css";

export type HelixOperatorAccount={id:string;venue:string;mode:string;status:string};
export type HelixOperatorRun={
  id:string;strategy:string;market:"spot"|"futures";state:string;
  executionStatus?:string;
  base:string;capital:string;maxNotional:string;maxRisk:string;
  maxDailyLoss:string;maxDrawdown:string;leverage:number;
  stopBps:number;takeProfitBps:number;
};
const names:Record<string,string>={binance:"Binance",bybit:"Bybit",okx:"OKX"};
function amount(input:string|undefined):string {
  if(typeof input!=="string" || !/^(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,8})?$/.test(input))return "—";
  const value=Number(input);
  return Number.isFinite(value)?new Intl.NumberFormat("en-US",{maximumFractionDigits:8}).format(value)+" USDT":"—";
}
function stage(raw:string|undefined,ru:boolean):string {
  if(!raw)return ru?"Не настроен":"Not configured";
  const dictionary:Record<string,[string,string]>={
    DRAFT:["Черновик","Draft"],ARMED:["Мандат сохранён","Mandate registered"],
    RUNNING:["Запуск зарегистрирован","Run registered"],
    PAUSED:["Приостановлен","Paused"],STOPPED:["Остановлен","Stopped"],
    EMERGENCY:["Аварийная блокировка","Emergency stop"],
    ACCOUNT_CHANGED:["Подключение изменилось","Connection changed"],
    AWAITING_RISK_EVIDENCE:["Ожидает риск-проверки","Risk evidence required"],
    RELEASE_UNAVAILABLE:["Допуск стратегии недоступен","Release unavailable"],
  };
  return dictionary[raw]?.[ru?0:1]??(ru?"Проверить состояние":"Review state");
}
export function VetoHelixOperatorPassport({ru,account,market,run,hostEnabled,recordAvailable}:{
  ru:boolean;account:HelixOperatorAccount;market:"spot"|"futures";
  run:HelixOperatorRun|null;hostEnabled:boolean;recordAvailable:boolean;
}) {
  const accountIsVerified=account.status==="LIVE_APPROVED";
  const claimedRun=recordAvailable&&run?.strategy==="HELIX"?run:null;
  const status=recordAvailable?stage(claimedRun?.executionStatus??claimedRun?.state,ru):"—";
  const fields=claimedRun?[
    {label:ru?"Капитал стратегии":"Strategy capital",value:amount(claimedRun.capital)},
    {label:ru?"Лимит позиции":"Position limit",value:amount(claimedRun.maxNotional)},
    {label:ru?"Риск на сделку":"Per-trade risk",value:amount(claimedRun.maxRisk)},
    {label:ru?"Дневной лимит потерь":"Daily loss limit",value:amount(claimedRun.maxDailyLoss)},
    {label:ru?"Лимит просадки":"Drawdown limit",value:amount(claimedRun.maxDrawdown)},
    {label:ru?"Плечо":"Leverage",value:market==="spot"?"1×":Number.isFinite(claimedRun.leverage)?claimedRun.leverage+"×":"—"},
  ]:[];
  return <section className="vhx-operator-passport" data-helix-operator-passport
    aria-labelledby="vhx-operator-title">
    <header>
      <div>
        <span className="vhx-eyebrow">HELIX / LIVE ACCOUNT PASSPORT</span>
        <h4 id="vhx-operator-title">{ru?"Торговый счёт и мандат":"Trading account & mandate"}</h4>
        <p>{ru
          ?"Состояние выбранного счёта и лимиты зарегистрированной конфигурации HELIX. Торговая готовность проверяется отдельно для каждого действия."
          :"Selected account state and terms of the registered HELIX configuration. Live trade authorization is checked separately for each action."}</p>
      </div>
      <span className="vhx-operator-state" data-run-state={claimedRun?.state??"UNKNOWN"}>
        {claimedRun?.state==="EMERGENCY"?<ShieldAlert size={14} aria-hidden="true"/>:
          <ShieldCheck size={14} aria-hidden="true"/>}
        {status}
      </span>
    </header>
    <div className="vhx-operator-identity">
      <div>
        <small>{ru?"Биржевое подключение":"Exchange connection"}</small>
        <strong>{names[account.venue]??account.venue} · {account.id.slice(0,8)}</strong>
        <span>{accountIsVerified?(ru?"Зарегистрировано":"Registered"):
          ru?"Требует проверки подключения":"Connection needs review"}</span>
      </div>
      <div>
        <small>{ru?"Рынок исполнения":"Execution market"}</small>
        <strong>{market==="spot"?"Spot":"USDⓈ-M Futures"}</strong>
        <span>{hostEnabled?(ru?"Серверный маршрут доступен":"Server route available"):
          ru?"Маршрут исполнения недоступен":"Execution route unavailable"}</span>
      </div>
      <div>
        <small>{ru?"Стратегия":"Strategy"}</small>
        <strong>{claimedRun?.strategy??"—"}</strong>
        <span>{claimedRun?
          (ru?"Конфигурация получена с сервера":"Server-recorded configuration"):
          recordAvailable?(ru?"Мандат не зарегистрирован":"No registered mandate"):
            ru?"Состояние не подтверждено":"Status unverified"}</span>
      </div>
    </div>
    {claimedRun && <div className="vhx-operator-limits" aria-label={ru?"Зарегистрированные лимиты":"Recorded mandate limits"}>
      {fields.map(field=><div key={field.label}>
        <small>{field.label}</small><strong>{field.value}</strong>
      </div>)}
    </div>}
    <footer>
      <p>{ru
        ?"Наличие счёта, маршрута или конфигурации само по себе не разрешает сделки. Для запуска необходимы проверка ключа, допуск стратегии, Risk Firewall и согласие. Остановка бота не закрывает уже открытые позиции."
        :"An account, execution route or configuration is not an order grant. Key permission, strategy release, Risk Firewall and consent are checked independently. Stopping a bot does not close existing positions."}</p>
      <nav aria-label={ru?"Связанные разделы HELIX":"HELIX related workspaces"}>
        <Link to="/helix-private" search={{view:"exchanges",mode:"live"}}>
          {ru?"Подключения":"Connections"} <ArrowUpRight size={13} aria-hidden="true"/>
        </Link>
        <Link to="/helix-private" search={{view:"positions",mode:"live"}}>
          {ru?"Позиции и исполнения":"Positions & fills"} <ArrowUpRight size={13} aria-hidden="true"/>
        </Link>
      </nav>
    </footer>
  </section>;
}

export function VetoHelixExchangeGuide({ru}:{ru:boolean}){
  const steps=ru?[
    ["01","Подключение","Выберите биржевой счёт Mainnet и торговый рынок."],
    ["02","Проверка","Сверьте торговые разрешения ключа и доступность исполняющего маршрута."],
    ["03","HELIX","Откройте Live, сохраните реальные лимиты и выберите разрешённую версию стратегии."],
  ]:[
    ["01","Connect","Select your Mainnet exchange account and market."],
    ["02","Verify","Check exchange-key permissions and the execution pathway."],
    ["03","Configure","Open Live, save real risk terms and select an approved strategy release."],
  ];
  return <section className="vhx-exchange-guide" data-helix-exchange-guide aria-label={ru?"Подключение HELIX":"HELIX exchange onboarding"}>
    <div className="vhx-exchange-guide-head">
      <div><span className="vhx-eyebrow">HELIX / EXCHANGE COMMAND</span>
        <h3>{ru?"Контроль подключений":"Connected execution"}</h3>
        <p>{ru
          ?"Один путь от подключения до управления реальным риском. Статус каждой биржи и счёта проверяйте ниже в Exchange Hub."
          :"From account connection to governed live trading. Review verified per-exchange account status in Exchange Hub below."}</p>
      </div>
      <Link to="/helix-private" search={{view:"risk",mode:"live"}}>
        {ru?"К торговому мандату":"Open live mandate"} <ArrowUpRight size={14} aria-hidden="true"/>
      </Link>
    </div>
    <div className="vhx-exchange-guide-steps">
      {steps.map(([number,title,description])=><article key={number}>
        <span>{number}</span><strong>{title}</strong><p>{description}</p>
      </article>)}
    </div>
    <p className="vhx-exchange-guide-note">{ru
      ?"Перечисленные этапы — инструкция, не показатель текущей готовности. Просмотр рынков не означает разрешение на исполнение."
      :"These are onboarding steps, not current account status. Market discovery never implies permission to execute."}</p>
  </section>;
}
