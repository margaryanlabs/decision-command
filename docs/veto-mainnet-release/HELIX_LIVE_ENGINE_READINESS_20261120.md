# HELIX Private и VETO Bots · техническая готовность

20 ноября 2026. База проверки и ветки — production SHA `a51b4a87b7ec85fd689df95994f11f7be18582e3` из Render LABS. HEAD GitHub `main` на момент аудита — `5b2351317f6ea7721cfd55e0d6f90cdc26f3ac05`. Релизный SHA содержит кандидата #857. Ветка направлена в релизную ветку Charts. Интеграционный стек #855–857 и параллельный Billing #858 оставлены в их ветках.

**Решение о готовности Mainnet — NO-GO.** Локальные контракты сверки и блокировки повторного исполнения приняты. Развёртывание новой версии, подписанная приёмка с реальным аккаунтом и реальные исполнения ожидают отдельных допусков.

## Карта системы

| Компонент | Размещение и поток | Статус |
|---|---|---|
| Регистрация, сессия, Account и права HELIX | Charts SSR и отдельный Supabase `zomtqhwbkzvgbaxfzxvs`. Маршруты `/account`, `/charts-bots`, `/helix-private`. `/api/charts-live` без сессии вернул 401. | PARTIAL. OTP, продление сессии и два настоящих владельца не проверены в этом прогоне. |
| Exchange Command | `api.charts-live.ts` → проверка сессии и владельца → подписанные GET UID, прав и балансов → AES-GCM vault → `LIVE_PENDING`. Для Binance Spot предусмотрено отдельное consent-enrollment торгового ключа. Есть отзыв ключа, пауза и журнал инцидентов. | VERIFIED на fixtures для допуска, хранения, отказа и изоляции. Подписанные Mainnet-запросы с реальным ключом — NOT TESTED. |
| Рыночные данные | Встроенный Spot worker берёт REST klines/time/bookTicker Binance. Charts содержит отдельные провайдеры REST и WebSocket. Perpetual preview читает параметры инструмента, комиссию и настройки аккаунта. | PARTIAL. Проверены публичные REST-подключения по таблице ниже. Повторное подключение WebSocket внутри живого бота — NOT TESTED. |
| Paper Bot и Strategy Lab | Standard Paper использует `veto_chart_paper_*` и свои RPC. HELIX Paper использует `vc_helix_paper_*`, отдельный Edge worker, серверный риск, синтетические исполнения и funding-учёт. Общая точка входа — VETO Bots. | VERIFIED локальные Paper-контракты. PARTIAL hosted. В production видны три Standard Paper агента и записи fills. В HELIX Paper Runs — ноль строк на момент проверки. |
| HELIX Spot worker | Binance BTCUSDT/ETHUSDT 4h → проверка тренда, волатильности, спреда и свежести → immutable WAIT/CANDIDATE с release evidence в выделенной БД → claim → HTTPS gateway → Charts ledger. | VERIFIED локально для решения, STOP до отправки и восстановления. PARTIAL на Render. Deployed worker работает в acceptance с dispatch off. |
| Spot ledger | `api.charts-spot-automation.ts` → серверный допуск продукта → versioned approval → атомарная резервация → повторная проверка quote/rules/balance → одна попытка IOC Limit → сверка по исходному client order ID. SQL хранит terminal и partial states. | VERIFIED локально против Postgres и HTTP fixtures. BLOCKED на hosted Mainnet. |
| Spot risk | Независимые owner consent, operator release, актуальная версия аккаунта, notional caps, quote freshness, возможность ордера, unborrowed funds, incident halt и запрет повторного входа при подтверждённом inventory. | PARTIAL. Нет подтверждённой fee-aware позиции, полного Live Risk Mandate с max daily loss / drawdown, venue-backed stop-loss и политики принудительного выхода. |
| Perpetual execution | Текущие pretrade/worker/queue используют отдельный контракт. Binance USD-M имеет условный IOC-dispatch, lease, диагностику маржи и восстановление по ID. Bybit/OKX имеют код адаптеров, допуск их исполнения не сертифицирован. | PARTIAL локально. BLOCKED hosted. Позиции, protective exits, Reduce-only и обменные отчёты по реальным сделкам — NOT TESTED. |
| Bot Command Center | В браузере проверены выбор HELIX в VETO Bots, переход Paper → Live, статус «Исполнение отключено» и переход к четырём биржам из Live Workspace. | PARTIAL. Сквозных Live Start → Watch → Pause/Stop и итоговых Live PnL/funding/fees пока нет. |
| Genesis | Отдельная БД и очередь → архивы Binance → Parquet/DuckDB → исследования и кандидаты → версионные Evidence Passports. | VERIFIED локальный pipeline и отдельный hosted deploy. PARTIAL для forward validation и promotion. |
| Synapse и HELIX Research | Приватный Render API; серверный Charts gateway проверяет оператора и владельца Paper evidence. Q-002, WAIT, offline challenger. | PARTIAL. Локальный контроль очереди и AI fixtures прошли. Hosted внешний AI и продвинутая поддержка принятия решений с реальными аккаунтами — NOT TESTED. Автопродвижение моделей запрещено. |

## Исправления в этом PR

- Worker получает биржевое время до запроса свечей. Свеча, полученная в момент закрытия, не становится допустимой из-за ответа более позднего запроса времени. Проверяются границы бара, разрывы, конечность цен и свежесть котировки.
- Устранён постоянный лимит первых 50 мандатов. Worker обходит два инструмента отдельно, пропускает записанные решения, обновляет котировку при длительной обработке и прекращает принимать новые решения при SIGTERM.
- Очередь сверки арендует решение в выделенной БД через `FOR UPDATE SKIP LOCKED`. Неоднозначный результат снова становится доступен после задержки. Ошибка самого старого ряда больше не перекрывает следующие. При выключенной сверке live dispatch не стартует.
- Для сбоя до создания ledger row новый RPC под тем же owner lock различает существующую заявку и доказуемое отсутствие резервирования. Преждевременный ответ и неизвестный аккаунт оставляют запись на сверке. Доказанное отсутствие reservation закрывает decision ID для запоздавшего повторного запроса.
- Worker ingress сохраняет отдельный токен и запрет браузерных запросов. При TLS termination принимает подтверждённый Render HTTPS только на ожидаемом сервисе и хостах. Поведение проверено локально.

## Биржи и стратегии

| Биржа и режим | Публичный Mainnet из среды проверки | Подписанные операции и исполнение |
|---|---|---|
| Binance Spot | BLOCKED в этой сети, HTTP 451 | PARTIAL. Read-only и IOC-пилот проверены на fixtures. Реальный UID, IP allowlist, баланс и fill — NOT TESTED. |
| Binance USD-M | BLOCKED в этой сети, HTTP 451 | PARTIAL. Маржа, очередь и recovery проверены на fixtures. Реальный аккаунт и protective exit — NOT TESTED. |
| Bybit Spot / Perpetual | BLOCKED в этой сети, HTTP 403 | PARTIAL. Spot read-only и адаптеры есть. Торговой приёмки Mainnet нет. |
| OKX Spot / Perpetual | VERIFIED. Получены правила тикера и свежие котировки BTC-USDT и BTC-USDT-SWAP. | PARTIAL. Spot read-only и адаптеры есть. Торговой приёмки Mainnet нет. |
| Hyperliquid Spot / Perpetual | PARTIAL. Spot получил метаданные и отклонил котировку по порогу задержки. Perpetual прошёл при повторной проверке. | PARTIAL public observer. Подписанное исполнение в HELIX — BLOCKED. |

| Стратегия | Режим и статус |
|---|---|
| Velocity | PARTIAL. Paper momentum в каталоге. Отдельная история доходности этой стратегии и выпуск в Live не подтверждены. |
| Range Break | PARTIAL. Paper breakout в каталоге. Отдельный forward-результат и Live-допуск не подтверждены. |
| Mean Return | PARTIAL. Paper mean reversion в каталоге. Отдельный forward-результат и Live-допуск не подтверждены. |
| Guarded Fusion | PARTIAL. Paper со входом по L2 evidence. Отдельный forward-результат и Live-допуск не подтверждены. |
| HELIX | PARTIAL. Paper research и Spot shadow BTCUSDT/ETHUSDT 4h. Spot producer выдаёт BUY/WAIT. Цикл позиция → защитный выход → закрытие и атрибутированный Live PnL пока отсутствует. |

## Render LABS и Supabase

| Компонент | Состояние |
|---|---|
| `veto-charts-live` · `srv-dbqctpl6e07s73eri20g` | Render live SHA `a51b4a87b`. Frankfurt Starter. `/veto-charts`, `/charts-bots` и `/helix-private` ответили 200. |
| `veto-helix-spot-worker-afl3` · `srv-dbvngvff3r2c73cqedp0` | Live SHA `cef83c0e` acceptance. Логи подтверждают heartbeat с `dispatch_enabled=False`. Render показывал 1 инстанс и около 44,6 MB RAM на idle. |
| `veto-intelligence-private-api-afl3` · `srv-dbvnh0nf3r2c73cqehr0` | Live SHA `282dc720` acceptance. Франкфуртский private service. |
| `veto-intelligence-research-worker-afl3` · `srv-dbvnhvff3r2c73cqhco0` | Live SHA `282dc720` acceptance. Отдельный research worker. |
| `veto-helix-accept-db-afl3`, `veto-genesis-accept-db-afl3` | Две отдельные Render PostgreSQL, обе available. Прямой каталог БД через доступный вызов не прочитан. |
| Supabase VETO Charts и QA | `zomtqhwbkzvgbaxfzxvs` и `gwkuwnjwlquolcnwlxug` active/healthy. В production status каталога отсутствуют `vc_live_reserve_spot_order_v202`, automation/pilot и HELIX reconciliation RPC. В QA есть V202 reserve, новые automation/pilot и HELIX RPC отсутствуют. Роли anon/authenticated лишены EXECUTE выборочно проверенных service RPC. |

Существующий HELIX worker Starter стоит $7/мес. по прайсу Render. Все четыре обнаруженных compute-инстанса по публичному прайсу составляют $46/мес. без БД, хранения, трафика и сборок. Idle-метрики worker не подтверждают ёмкость под 500 активных клиентов. Для этого нужно измерить пропускную способность сверки, задержку pretrade и число решений в 4h окне. Дополнительный сервис для этого PR не требуется.

## Результаты приёмки

| Проверка | Статус |
|---|---|
| `npm run test:charts-live-spot` | VERIFIED, 150 тестов. Сюда входят HTTP fixtures, отказ браузерным запросам, Render TLS boundary и сценарии Spot/Perpetual. |
| `npm run test:helix` | VERIFIED, 122 теста. |
| `scripts/veto-charts-v211-spot-postgres-qa.mjs` | VERIFIED, 149 проверок на временном PostgreSQL. Включает конкурентный поздний replay, отказ другому продукту, исходный ID после stop и повторный запуск worker. |
| `python -m unittest discover -s services/veto_research/tests -v` | VERIFIED, 17 тестов. |
| Публичный браузерный маршрут | VERIFIED для desktop переходов VETO Bots → HELIX → Live → Биржи. |
| Полная сборка SSR, мобильные viewport и Fold 5 | NOT TESTED. Локальная среда запретила Chromium открыть Unix socket. Desktop-путь проверен в облачном браузере. |
| Hosted Auth и подписанный Mainnet | NOT TESTED. Для теста нужны изолированная версия среды, два QA владельца и разрешённый read-only ключ. Сведения о ключах из Render и реальные балансы не извлекались. |
| GitHub Actions для базы acceptance | Последний найденный прогон #44633403175 завершился `startup_failure`. Локальные тесты запускались независимо. |

## Порядок дальнейшей приёмки

1. На изолированном Charts QA применить проверенный SQL-стек Spot, последнюю миграцию reconciliation target, затем `20261120120000_vc_helix_spot_outcome_recovery.sql`. Отдельно к выделенной БД worker применять `002_spot_reconciliation_queue.sql` после `001_spot_worker.sql`. Сверить роли, порядок развертывания, точный SHA и PostgREST RPC. При отсутствии миграции V2 решение остаётся на сверке.
2. В изолированном Render выполнить read-only probes из целевой сети, подтвердить worker → web TLS, JWT/entitlement двух QA аккаунтов, reconnect, missed heartbeat alert, stop и recovery одновременно с restart. База с реальными пользовательскими ключами для этого шага не нужна.
3. Для владельца следующий доступный шаг — дать отдельный аккаунт QA и подключить свой read-only ключ с IP allowlist через закрытый интерфейс после готовности среды. Подтвердить UID, разрешения биржи, баланс и позиции. API secret остаётся в защищённом onboarding.
4. До допуска Live завершить версионированное управление позиции и выходом, политику emergency stop по открытым позициям, сверку комиссий и PnL, лимиты потерь, independent forward validation и мониторинг. Снять отдельные квитанции по каждой бирже и режиму.
5. После успешной приёмки владелец отдельно разрешает один Mainnet контрольный маршрут и указывает биржу, аккаунт, инструмент, лимит и политику остановки. Сохранить подтверждение исполнения и сверку ledger. Автономный режим требует отдельного решения по проверенной стратегии, мандату и версии движка.

В этом изменении production, Render, Supabase и разрешения отправки ордеров не изменялись. Текущие проверки используют реальные публичные данные, локальную БД или HTTP fixtures. Боевых отправок не было.
