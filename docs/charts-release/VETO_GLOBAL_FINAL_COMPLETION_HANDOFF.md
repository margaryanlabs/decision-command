# VETO Global · итоговая интеграция

24 ноября 2026 · время проверок в UTC, если не указано иначе.

## Текущий production · Binance Spot

- [PR #959](https://github.com/margaryanlabs/decision-command/pull/959) влит в действующую ветку Charts. SHA `5dd96a436a2305040f2be789cdd013d0bcd4fc5b` подтверждён [публичным health](https://vetointelligence.com/api/charts-server-health).
- [Render LABS deploy `dep-dc2qqo6k1f9s738rdkb0`](https://dashboard.render.com/web/srv-dbqctpl6e07s73eri20g/deploys/dep-dc2qqo6k1f9s738rdkb0) завершился в 15:31:53 UTC, 19:31 по Тбилиси. Штатная сборка завершилась успешно, статус live.
- На публичном Scalp при обрыве REST seed проверены BTCUSDT на 390 px и ETHUSDT на 1440 px. Оба экрана удержали LIVE на протяжении восьми последовательных проверок с интервалом 1 секунда. В каждом видны 28 строк стакана, 24 сделки и маркировка «20 уровней · снимки WebSocket».
- Для отката используется предыдущий проверенный артефакт `dep-dc2q8j142hec738sj710`, SHA `1b99623e0cb37009ec890d01f402c6b708e0362a`.
- В браузерной сети оба Bybit public WebSocket ответили HTTP 403 при установлении соединения. Сам сценарий Scalp с Bybit использует существующий REST fallback. Провести отдельную проверку разрешённого потока в целевой сети перед активацией полноценного Bybit L2.

## Исходный production-релиз интеграции #958

| Контроль | Результат |
| --- | --- |
| Релиз коммерческой интеграции | [PR #958](https://github.com/margaryanlabs/decision-command/pull/958) закрыт и интегрирован. HEAD ветки релиза и live SHA совпадают. |
| Live SHA | [`1b99623e0cb37009ec890d01f402c6b708e0362a`](https://github.com/margaryanlabs/decision-command/commit/1b99623e0cb37009ec890d01f402c6b708e0362a) |
| Render LABS | [`dep-dc2q8j142hec738sj710`](https://dashboard.render.com/web/srv-dbqctpl6e07s73eri20g/deploys/dep-dc2q8j142hec738sj710), live с 14:53:21 UTC, 18:53 по Тбилиси. |
| Публичный домен | [Health](https://vetointelligence.com/api/charts-server-health) подтвердил exact SHA, HTTP 200, CHARTS_ONLY. Пройдены 21 пользовательский маршрут и 12 API-проверок с ожидаемыми статусами. |
| Подготовленный rollback | Прежний live deploy `dep-dc2q6f2vcj2c73ankj50` на `7e2bc6a9817e869da70b6d458de32cef4e8135a8` включает настройку SEC. Сохранять привязку к исходному `veto-charts-live`. |
| Общая приёмка мастер-миссии | Открыта. Текущий релиз покрывает проверенную коммерческую интеграцию, доработки Scalp и Eye, восстановление SEC и API энергорынка. |

## База и требования

- Миссия владельца **VETO GLOBAL — ULTIMATE FINAL INTEGRATION & COMPLETION MISSION** требует ретроспективы, восстановления кода, интеграции в Charts, достоверных источников, проверки дизайна, приёмки и публикации в существующий Render LABS.
- [Master Blueprint от 23 ноября](https://chatgpt.com/library?file_id=libfile_a9179f6bc50c81919f305fe6a2a4b160&account_id=personal) и [Release Evidence от 24 ноября](https://chatgpt.com/library?file_id=libfile_b747e55adcc88191bc13aafe3bca3ea2&account_id=personal) прочитаны полностью. Их результаты по QA относятся к указанным в них SHA. По VETO Platform Mission и Final Master Completion Mission доступны выдержки из предыдущих обсуждений. Полные стенограммы этих двух сессий недоступны.
- [PR #946](https://github.com/margaryanlabs/decision-command/pull/946) остаётся открытым черновиком. [PR #956](https://github.com/margaryanlabs/decision-command/pull/956) содержит прошлый объединённый релиз. [PR #957](https://github.com/margaryanlabs/decision-command/pull/957) содержит параллельную доработку Eye. Ранее принятый Hero восстановлен в #951. HELIX V252/V253 и доставка оплаченных прав восходят к #954/#955.
- Подтверждённый исходный GitHub release HEAD и production health: `7e2bc6a9817e869da70b6d458de32cef4e8135a8`. Render LABS `veto-charts-live`, `srv-dbqctpl6e07s73eri20g`, `dep-dc2pftt9fdbs738c9h2g` live с 14:01:37 UTC. Сервис использует ветку `release/veto-charts-v134-production-candidate-20261111` и сборку `qa:charts-v134-candidate`. Автодеплой отключён. Публичный health вернул 200 и CHARTS_ONLY.
- Исходники для локальной проверки восстановлены из дерева указанного production-коммита. Git blob SHA проверены для исходных файлов. Двоичные изображения исторических отчётов не понадобились для сборки. Ветка `fix/veto-global-completion-20261124` создана от исходного production-коммита. Коммиты применяются поверх исходного GitHub-дерева, включая двоичные документы.

## Трассируемость

| Требование и прежняя работа | Найденное состояние | Изменение в этой миссии | Проверка и остаток |
| --- | --- | --- | --- |
| 2–4 · Один Charts, старые URL, отдельный Intelligence | Global header есть, но его меню пропускает Scalp, Invest, Portfolio, Markets и AI. Production Chromium показал AppShell на Scalp, Invest, Markets и Portfolio. Гость на /charts и /portfolio попадает в частный Intelligence gate. | Общая группированная навигация RU/EN, пять быстрых входов, единый Charts-контур для публичных Global workspaces, коммерческий alias /charts, маршруты без влияния на приватный провайдер Intelligence. | Новый набор route identity тестов и SSR-проверки. Нужна hosted проверка точного SHA и персональных сценариев. |
| 5 · Универсальные источники и provenance, #918/#919/#926/#931 | Venue identity и source admission существуют. Каталоги восьми конфигураций отдают данные. Gateway отключён. SEC и лицензированный AAPL feed недоступны в production. | Сверены реальные маршруты и ответы, включая независимые биржевые идентификаторы Kraken и Coinbase. | См. матрицу ниже. Сессии, корпоративные корректировки, глобальные лицензируемые цены и распределённый fanout открыты. |
| 6 · Trade, решения и Risk Firewall | График, режимы, карточка решения, сравнение, Evidence и торговый риск существовали прежде. | /charts в режиме Charts открывает существующий коммерческий терминал, актуальная вкладка и переход из Scalp сохранены. | Полная визуальная переработка Decision Card, профили разных классов и сквозная интерактивная приёмка остаются. |
| 7 · Scalp, #921/#926/#928/#930/#946 | DOM, Time & Sales, footprint, volume profile, CVD, monitor и запись сессии уже есть. Bybit поддерживает периодический REST fallback. | Управление видимостью DOM и ленты, пропорция ширины панелей на desktop, полноэкранный режим с системным выходом, компактный пользовательский статус без внутреннего кода ошибки. | Подтвердить live L2, tape и recovery отдельно для каждого venue. Долгосрочный архив, межбиржевое сведение и гарантии L2 для HIP-3 открыты. |
| 8 · Invest, #920/#936 | Реестр SEC, quarterly, TTM, DCF, Reverse DCF и сценарии присутствуют в коде. Исходный production возвращал SEC_ACCESS_NOT_CONFIGURED. | Коммерческий вход, общая навигация и рабочий EDGAR с production Render. | AAPL, NVDA и 37 IPO filings подтверждены в live. Для цен сохраняется отдельная зависимость. Международные листинги, peers, корпоративные события и полнота досье открыты. |
| 9 · Portfolio, #922/#946 | Есть браузерный CSV-журнал, позиции, cash/cost basis, what-if и расчёт доходности с benchmark. /portfolio ранее был входом приватной системы Intelligence. | /portfolio в Charts переиспользует существующий журнал, связывает анализ доходности и сценарии, открывает legacy /portfolio-ledger. Приватный Portfolio Intelligence сохранён в его сборке. | Хранилище в браузере. В Charts Supabase не найдено таблицы portfolio. Owner-scoped backend, автоматические оценки/FX, IPS, risk mandates, брокерские импорты и сверка открыты. |
| 10 · Markets, #932/#934 | Существуют Markets, WDI и Treasury Rates, отдельные справочные FX и history маршруты. | Все доступны через коммерческий коридор без второго меню. | Глобальные индексы, опционы, рынок облигаций, календарь событий, потоки и покрытие внешних рядов требуют отдельных источников. |
| 11 · Eye, #910/#957 | Коммерческий /eye-lite содержит аналитику и глобус. /eye содержит публичный глобус, ранее дополнительно монтировал навигацию Academy на Charts. | /eye в Charts использует общий header, даёт переход в исследовательский Eye и сохраняет legacy /eye-lite. Перенесены World Brief, тематические линзы, нейтральная палитра, выбор финансовых центров и операторский вход Council из #957. Восстановлен вывод рыночного контекста на глобусе и добавлены светлые токены. | Проверить hosted Globe и переключение темы. Геополитические timestamps, cross-market reactions, causal validation и portfolio impact требуют приёмки. |
| 12 · AI, Synapse, Research Council | Исследовательский оркестратор и доменные evidence adapters присутствуют. /veto-ai и /api/veto-synapse?access=1 в production вернули 404. | В коммерческой сборке /veto-ai показывает состояние доступа и маршруты работающих публичных исследований. Synapse/Council сохраняют операторскую проверку сервером. | Нужны действующие provider credentials, scoped operator access, server URL и лимиты, positive session acceptance и проверка сохранения архива. Наличие кода агентов не подтверждает реальный модельный запуск. |
| 13 · HELIX и подписки, #954/#955 | Production публичный HELIX открывается, owner access API возвращает 401 гостю. Commerce RLS включён. | HELIX доступен в общем переключателе. Код лендинга HELIX, биллинга и исполнения из исходной базы. | Действительный сценарий оплаченной доставки, скоуп счёта, позиции и reconciliation требуют авторизованной проверки. LIVE и платёжные тесты выходят за разрешённые действия. |
| 14–15 · Палитра, темы, RU/EN, Fold | Новые продукты наследовали legacy chrome и разные контексты. | Нейтральные Obsidian-токены на интегрированных маршрутах, Burgundy для выбора, общий локализованный переключатель, scrollable dialog. | Запустить полный набор ширин. Физический Fold 5, виртуальная клавиатура устройства и все экраны светлой темы отдельно. |
| 16 · Render, Auth, RLS, workers | Charts и Charts QA в LABS2 активны. Decision Command production имеет отдельный project ref и статус PAUSING на момент чтения. | Запрос метаданных проектов и read-only сверка production RLS. | Проверить актуальные миграции, секреты на наличие в целевых окружениях и реальные частные worker receipts перед общей приёмкой. |
| 17–20 · QA, rollout, evidence | Исторический build минутный лимит сбрасывался до последнего live деплоя. Есть QA-сервис и прежний production SHA для rollback. | Ведётся этот handoff и версия исправлений на базе активного SHA. | Отдельно зафиксировать фактическую сборку, статус deploy и точные метрики после проверки. |

## Подтверждения источников

Снимок production `7e2bc6a`, публичные GET, авторизация и запись выключены в проверках.

| Источник | Наблюдение | Непроверенное покрытие |
| --- | --- | --- |
| Hyperliquid | Завершённый каталог из 173 инструментов. | Live подписка и исторический ряд каждого контракта. HIP-3 имеет отдельную модель builder/venue. |
| Binance Spot / USD-M | HTTP 200, завершённые каталоги из 524 и 517 тикеров. | Полный WS recovery, gap и корректный USD-M tape под нагрузкой. |
| Bybit Spot / Linear | Каталоги 389 и 834. Официальный REST fallback BTC HTTP 200, по 24 сделки в проверенных ответах, transport REST_SNAPSHOT. | L2 WebSocket, live CVD и непрерывный replay. |
| OKX Spot / Swap | Каталоги 498 и 535, HTTP 200. | Live book sequencing и tape при разрывах, депозитные и пользовательские доступы. |
| Kraken / Coinbase | Kraken Scalp даёт 622 тикера. 150 завершённых часовых свечей BTC/USD на каждой бирже, 150 XRP/USD на Kraken. Разные IDs `spot:kraken:XBTUSD` и `spot:coinbase:BTC-USD`. | Coinbase L2 в Scalp, серверный fanout и длительный replay. |
| ECB | 120 дневных точек EUR/USD, последний ряд 23.11.2026. Источник ECB_REFERENCE. | Исполняемые брокерские цены и intraday FX. |
| World Bank / US Treasury | WDI HTTP 200, 217 экономик. Treasury API HTTP 200 по 2026 году. | Полное региональное покрытие и непрерывные межрыночные расчёты. |
| SEC EDGAR | Исходный production вернул 503 SEC_ACCESS_NOT_CONFIGURED. После настройки в Render live AAPL вернул пять годовых, двенадцать квартальных периодов и trailing данные. NVDA issuer search и 37 IPO filings вернули HTTP 200. | Международный листинг, верифицированные цены акций и биржевое закрытие IPO дополняются отдельными источниками. |
| Twelve Data / рынки ценных бумаг | Production AAPL daily вернул LICENSED_FEED_NOT_CONFIGURED. SEC отчётность и биржевая цена — отдельные источники. | Права отображения, credentials и конкретный подтверждённый instrument mapping. |
| FRED / EIA | В production `/api/eye-energy` вернул по три наблюдаемых показателя WTI, Brent и Henry Hub от EIA через FRED за 17.11.2026. Время загрузки сохраняется в кэше. При отсутствии наблюдения endpoint отвечает 503. | Связь с Global Markets экраном, проверки более длинной истории и права отображения каждого нужного ряда. |
| Новости, опционы и облигационные цены | Часть официальных макроисточников подключена в Eye/Council. Исторические Treasury rates подтверждены отдельно от рынка облигаций. | Production receipts, охват и права отображения конкретных источников. |
| Server gateway | 503 GATEWAY_NOT_ENABLED для Kraken BTC. | Включить только после проверок прав поставщика и точных L2, sequence, stale, rate-limit и retry receipts. |

## Безопасность и релиз

Публичный `/api/helix-access` вернул 401 AUTH_REQUIRED. На Charts Supabase включён RLS для существующих таблиц billing orders, memberships, notifications, entitlements и просмотренных HELIX таблиц. Роль anon не имеет SELECT по ним. Действительный оплаченный доступ и двухпользовательские проверки остаются отдельными приёмочными сценариями.

Коммерческий срез принят и опубликован. Деплой, точный SHA, результаты браузерной проверки и точка rollback зафиксированы в этом документе. Полная приёмка продукта продолжается по независимым задачам ниже.

### Следующие конкретные задачи

1. Пройти авторизованные Charts и HELIX сценарии с разрешёнными аккаунтами. Проверить OTP delivery, two-owner reads, точный entitlement, историю подписки и provider receipt при наличии завершённой оплаты.
2. Привязать лицензируемые ценовые ряды к конкретным площадкам и инструментам. Добрать квалификацию Bybit WS, Binance Spot depth recovery, HIP-3 transport и server gateway.
3. Повторить визуальный сценарий Eye, карты и риск-форм на физическом Fold 5 и с виртуальной клавиатурой. Включить источники энергии в рабочий процесс Markets/Eye.
4. Сохранить journal в owner-scoped Charts storage с RLS и двумя реальными JWT в QA. Затем valuation/FX, IPS, read-only reconciliation и корректная миграция ручных данных.
5. Подтвердить операторскую сессию и реальные provider receipts Synapse/Council. После этого проверить evidence hash, архив, лимиты и отдельные источники агентов.

## Чек-лист для полной приёмки

- **Trade.** Графики и AutoCharts, S/R, BOS/CHOCH, линии/каналы, Fibonacci, режимы, волатильность, мультитаймфрейм, Decision / Challenge / Evidence / Memory, risk budget, основной и альтернативный сценарии, LONG/SHORT/WAIT/NO TRADE, уровни подтверждения и отмены, R:R, скринер, списки наблюдения, сравнение рынков, различия торговых сессий и типов актива.
- **Scalp.** L2 и Smart DOM, лента, footprint, delta/CVD, heatmap/profile, крупные сделки, imbalance, absorption, sweeps, spread, microstructure/toxicity, нескольких площадок, replay и долговременная история, alerts, риск исполнения и производительность при нагрузке.
- **Invest.** Международные акции и ETF, содержательные досье, квартальная и годовая отчётность, доходы и расходы, EBITDA/Net Income/OCF/FCF, баланс и долг, ROIC/ROE/ROA, маржа, TTM, дивиденды, buybacks, корпоративные события и filings, DCF / reverse DCF и чувствительность, P/E, P/S, EV/EBITDA, EV/Revenue и поддерживаемые forward multiples, peers, риски, сценарии, IPO, календарь прибыли, thesis / counter-thesis / falsification и Evidence.
- **Portfolio.** Позиции, события и остатки, учёт валют/FX, себестоимость, realized/unrealized PnL, рыночная оценка, распределение по активам, географии и секторам, концентрации и корреляция, волатильность, drawdown, TWR/MWR, Sharpe/Sortino, Tracking Error/Information Ratio, факторный риск, stress/what-if, rebalance/optimization, IPS, owner-scoped storage, брокерский импорт только для чтения и сверка.
- **Markets & Eye.** Справочник инструментов, индексы, регионы, сектора, FX, крипто, commodities, металлы, облигации, ставки и кривая, GDP/инфляция/занятость, опционы, IPO, решения ЦБ, события, корреляции, рыночные режимы и волатильность, подтверждённые потоки капитала, интерактивная карта, Impact Graph, Market Autopsy, исторические аналоги, реакция, кризисы, Market Memory, аномалии, первоисточники и влияние на портфель.
- **AI/HELIX.** Проверить модели и provider receipts, оркестратор, Council, разделение доменных агентов рынка/TA/Scalp/скоринга акций/Portfolio Risk/Macro/Crypto/Commodities/Geopolitics/SEC/Strategy/Challenger/Synthesis, временные рамки, лимиты, безопасность пользователя, Research Archive и Decision Memory. Для HELIX закрытая приёмка entitlement, права счёта, стратегия, риск, жизненный цикл, позиции и reconciliation. Изменения с реальными деньгами требуют отдельного разрешения.
- **Data & security.** Canonical identity, venue, рынок, контракт, валюта, календарь, время, freshness, задержка, корректировки, права, история, candles, live quotes, trades, L2, sequence, reconnect, REST, 429/451/503, кэш, дедупликация, корректность и неполнота. Проверить Render, SHA, очередь билдов, Supabase Charts и Intelligence, Auth/RLS, миграции, workers, биллинг, CORS/CSP, ключи, логи и длительные сбои.
- **Дизайн и QA.** Obsidian #0A0A0C, Burgundy #681A2B, White #F5F5F6, нейтральные поверхности, смысловые цвета рынка, RU/EN, режимы light/dark и доступность. Ширины 320/344/360/375/390/430/600/700/733/768/820/1024/1440/1920, Fold portrait/landscape и виртуальная клавиатура. TypeScript, расчёты, unit/integration/API/browser, WS/recovery, auth/entitlements, визуальные проверки, нагрузка, точный deployment SHA и smoke после публикации.

## Проверки кандидата и контуры

- Выполнены `qa:charts-v134-candidate` с реальным публичным ключом Charts Auth, storefront SSR и проверками границ, `test:helix` и целевые тесты workspace. TypeScript и Nitro собраны. Один полный прогон показал 1 036 passed, 4 skipped, 0 failed. HELIX отдельно показал 216 passed, 0 failed. Итоговый повторный прогон после исправления темы Eye также завершился с 1 036 passed, 4 skipped и 0 failed.
- Публичные настройки Auth ответили 200, email provider активен. Анонимный Paper Dashboard запретил доступ, публичный Paper RPC вернул только observer runs. Операции создания пользователей, OTP, реальных платежей и ордеров в этих проверках отсутствовали.
- Проверка Charts Supabase показала 2 HELIX orders, 0 finished, 0 активных HELIX billing memberships и 0 незакрытых подтверждённых оплат. Это снимок billing таблиц и не отражает возможные отдельные пилотные grants.
- Browser нашёл потерю `lang=ru` на переходе Markets → Invest. Входы из переключателя сохраняют locale, независимо от SEO-списка. На Eye устранили CSS, который скрывал общий переключатель темы. Точный кандидат прошёл Chromium на всех 14 ширинах по восьми пространствам, 112 открытий. В браузере прошли навигация RU, Escape и Back, изменение схемы, Scalp panel width/fullscreen и сценарий 733×344. На публичном домене повторно прошли mobile Markets → Invest, Portfolio, Eye, Scalp, AI, HELIX. Axe по открытому переключателю показал 16 успешных правил и 0 нарушений, React page errors 0 в этом прогоне.
- Render принял отдельную настройку `VETO_CHARTS_SEC_USER_AGENT` на существующей Charts-службе с официально опубликованным контактом поддержки. После применения и на точном live SHA AAPL, NVDA и IPO подтвердили доступ к реальному EDGAR.
- Ветка сохраняет прежний production commit как прямого родителя. Генератор TanStack обновляет типы маршрутов при build и typecheck. Автоматический diff legacy route H017 и сгенерированного `routeTree.gen.ts` не включён в этот PR.

### Дополнительная интеграционная проверка потоков

- Реальный Chromium принял WebSocket, DOM и Time & Sales для Hyperliquid BTC, Binance USD-M BTCUSDT, OKX Spot и Swap BTC и Kraken XRP/USD. Kraken показал проверку CRC32 первых 10 уровней. Binance USD-M отдал два потока и 230 принятых пакетов в наблюдении. OKX Swap повторно в отдельной проверке дал 295 пакетов.
- Два Bybit WebSocket в проверенной сети завершились ошибкой с нулём принятых пакетов. REST fallback показал по 28 строк стакана и 12 сделок с маркировкой REST. Binance Spot показал каталог и ранние данные ленты в одном наблюдении. Стабильный sequenced book не подтверждён. График и снимок не считаются подтверждением непрерывного L2.
- В официальном Hyperliquid read-only Info API для HIP-3 DEX `xyz` подтверждены 149 листингов, отдельный `xyz:AAPL`, по 20 bid/ask уровней и 10 недавних сделок с тем же identity. Это подтверждение исходной площадки. Сквозная HIP-3 подписка и recovery внутри Scalp остаются открыты.
- Публичная проверка возможностей подписок вернула `ready: true`, планы PLUS, PRO и HELIX. Гостевой HELIX access API вернул 401. Проверенные исходные файлы Hero, HELIX, Billing и Auth server отсутствуют в диффе #958 от предыдущего live SHA.
- Nasdaq Trader Symbol Directory и ESMA FIRDS рассмотрены как дополнительные источники справочных листингов, площадок и идентичности. Данные котировок требуют отдельного источника. [Nasdaq Trader](https://www.nasdaqtrader.com/trader.aspx?id=symbollookup) · [ESMA FIRDS](https://www.esma.europa.eu/sites/default/files/library/esma65-8-5014_firds_-_instructions_for_download_of_full_and_delta_reference_files.pdf)

## Продолжение · восстановление Binance Spot

На исходном production `1b99623` браузер получил настоящие Binance Spot BTCUSDT trades и последовательные diff-depth кадры. Начальный HTTP depth запрос не завершился за 9 секунд. Клиент разорвал рабочее WebSocket-соединение и потерял стакан и ленту. При следующем успешном REST ответе стакан и лента восстановились. Каталог Binance Spot в production вернул 524 инструмента, включая BTC.

VETO Scalp и терминал Charts принимают Binance Spot Top 20 snapshots из официального WebSocket вместе с исходным потоком сделок и инкрементами. Клиент выбирает более свежий стакан с подтверждённой последовательностью при успешной инициализации. При таймауте REST или разрыве цепочки показываются снимки WebSocket. Сделки и CVD продолжаются по тому же рынку. Точность Top 20, время получения снимка, источник и режим replay помечаются в интерфейсе. Обязательная последовательность сервера для лицензируемого gateway сохранена.

Проверены 29 целевых тестов, строгая TypeScript-проверка браузерного адаптера и изолированный Chromium на настоящих BTCUSDT и ETHUSDT с принудительным обрывом REST seed. Оба рынка сохранили по 20 уровней на сторону и сделки с восемью последовательными наблюдениями LIVE. Документация источника [Binance Spot WebSocket](https://developers.binance.com/docs/binance-spot-api-docs/web-socket-streams).

### Связь Scalp → Trade для Binance Spot

Публичный переход с `market=BINANCE:SPOT:BTCUSDT` в отдельном браузерном прогоне остановился на BTC / USD. Запрос Binance Spot `exchangeInfo` завершился таймаутом, а терминал показал, что листинг по ссылке не подтверждён. В том же браузере Scalp открывал BTCUSDT через каталог VETO. Точка отказа в терминале — таймаут клиентского запроса к каталогу Spot.

Charts сохраняет полный исходный каталог Binance, если он возвращается. При техническом сбое браузер может принять свежие Binance Spot USDT листинги из существующего публичного каталога VETO. Такой результат помечен как частичное покрытие. Точный канонический ID всё равно проверяется. Срок наблюдения ограничен пятью минутами. При отказе в доступе и rate limit этот путь не активируется.

30 целевых тестов и строгая TypeScript-проверка проходят. В Chromium после искусственного обрыва Spot exchangeInfo существующий production каталог подтвердил `BINANCE:SPOT:BTCUSDT` и `BINANCE:SPOT:ETHUSDT`. Внешняя пара BTCUSDC осталась за пределами частичного каталога.


## Continuation — Energy Markets and commercial route isolation (PR #961)
- Current candidate includes WTI, Brent, Henry Hub source-bound readouts from the existing EIA/FRED API; independent loading/error states, date/unit/source validation, bounded client requests (15 seconds), RU/EN and light/dark responsive styles.
- Commercial Markets and individual asset review no longer link into legacy Intelligence terminal/risk/bots/journal routes; they open the existing Charts, Portfolio, Bots and Account destinations. The original institutional routes remain in the Intelligence branch. Terminal links are general workspace links, not claims of exact asset preselection.
- Focused local Node tests: **6/6 passed**, including round-trip with the actual server receipt generator for all three energy series using controlled CSV fixtures. Verified exact Git blob SHA for the two domain modules and the test file. Strict TypeScript for the two domain modules passed. These are not live-source or browser results.
- Production remains de02dd1383289b0e9ed1893bd9898f2f97e53a8a per Render at audit; no deployment triggered. Direct public endpoint fetch through available web tool was inaccessible. Full app typecheck/build, real-source acceptance, commercial route browser QA and release remain pending.
- No new dependencies, paid feeds, trading permissions, database mutations or infrastructure changes.

## Continuation — Invest company financial history (PR #961)
- Added up to five annual SEC financial periods with selectable revenue, net income and free cash flow chart, net margin, chronological source-linked table and missing-value treatment; validates fiscal duration, dates, duplicate periods and SEC filing URL shape. Historical restatements are disclosed.
- Integrated existing multi-asset research panel into Invest for explicitly mapped equities and depositary receipts only. No crypto-derivative substitution; actual licensed price coverage still depends on provider configuration and verification. Unmapped issuers retain SEC research.
- Scoped responsive CSS, RU/EN, existing theme tokens; SEC filing request timeout and clearing old directory results during search.
- Four focused Node tests passed on controlled fixtures (Git blob hashes e049856bbc848cdbaeba01cf66e0d1320adf278b and 882579b63752fbb7afaf0909751d6b3ff4860003 matched). Registered in test:invest-filings. Full build, UI/browser, authenticated acceptance and live data verification pending; no production deploy in this step.

## Continuation — SEC capital and liquidity fundamentals (PR #961)
- Added exact US-GAAP facts for gross profit, stockholders' equity, current assets, current liabilities, common-stock dividends paid and repurchases; all reuse strict accession/date/unit matching and annual/quarter/TTM logic. Missing or conflicting facts remain null, no zero imputation. Added gross margin, current ratio, equity/assets, RU/EN presentation; dividends paid are not dividend yield.
- Strict standalone TypeScript compilation of src/domain/veto-invest-filings.ts passed; local source hash matched GitHub blob abc3175cc0f82fafd4361cf8f5265eee4279b079. Three newly added test cases passed in a local focused Node harness with controlled fixtures (annual, wrong unit/conflict, trailing comparison). Full repository tests not run; no PR workflow runs returned for 0e198ee322a4fffa79d486c1893a40574436af3c at check. UI readback confirmed source changes, browser acceptance remains open.
- No licensed pricing credentials added; live market quotes and P/E/EV multiples require verified share/price/debt facts and provider access. No production deployment or infrastructure mutation.

## Continuation — Invest returns and debt analytics (PR #961)
- Added same-filing opening assets/equity, reported current/noncurrent long-term debt and depreciation/depletion/amortization; TTM opening balances use the exact comparative prior end in the interim filing. ROA/ROE use average balances for the actual period (not annualized quarters). Debt sum requires both reported components, excludes unverified short-term borrowings and leases. Operating EBITDA is explicitly a proxy, not issuer-reported EBITDA. Annual/TTM debt-to-proxy ratio withheld for nonpositive denominator or incomplete periods. ROIC and actual market multiples remain open.
- Local Node 22: 5/5 focused tests passed, including actual SEC parser fixture for same-filing opening balance and conflicting facts. Strict standalone TypeScript of both domain modules passed. Local Git blob hashes verified against repository: 594b4396c5a12cf7c2e0d4dc1a4a0ea989af793f, 4dac2a404b0861a9fba026109da05363ec53e2ea, 94f64e843517653efabb06810678c0f18c696e89. Tests registered in test:invest-filings.
- GitHub Actions run 45457581523 for ad5505b264d37465785818229d852d9eb4df33ec completed with startup_failure; full build, browser and live-source verification not performed. Production unchanged by this step, no new credentials or infrastructure changes.
