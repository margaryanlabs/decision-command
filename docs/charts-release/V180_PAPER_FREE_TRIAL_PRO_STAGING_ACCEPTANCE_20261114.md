# VETO Charts V180 — Paper Bot тарифы на уровне SQL / staging acceptance

**14 ноября 2026 · независимый контроль PR #809 · RELEASE BLOCKED**

## 1. Что доказано чтением production Charts LABS2

Использованы только SELECT на отдельной consumer Charts Supabase, проект
`zomtqhwbkzvgbaxfzxvs`. Институциональный Intelligence не участвовал.

- Реальный `public.veto_chart_paper_control`: `SECURITY DEFINER`,
  `authenticated EXECUTE=true`, `anon EXECUTE=false`. Имеет owner check
  `auth.uid()`, допускает максимум 3 RUNNING и 30 суммарных агентов, но
  **не имеет платной проверки и lifetime 3 CLOSE квоты**.
- Реальные `worker_list`/`worker_record` — `SECURITY DEFINER`;
  `authenticated EXECUTE=false`, `anon EXECUTE=false`,
  `service_role EXECUTE=true`. Их нельзя подменить browser RPC напрямую,
  но worker должен перепроверять тариф для ранее запущенных private agents.
- `veto_chart_paper_agents`, `veto_chart_paper_fills`,
  `vc_billing_memberships`, `vc_entitlements`: RLS включён,
  authenticated INSERT/UPDATE/DELETE запрещены.
  Платные таблицы содержат реальные `user_id`, `plan_code`, `status`,
  `active_until` и старый `tier/active_until`.
- Агрегированная read-only проверка приватных Paper владельцев:
  **0 приватных владельцев, 0 приватных агентов, 0 приватных CLOSE,
  0 владельцев с более чем одним RUNNING** на момент проверки.
  Поэтому это НЕ проверка настоящего Free trial на реальных логинах,
  а необходимость развёртывания тестовых A/B аккаунтов в staging.
- Есть три публичных observer-модели; их виртуальные сделки не должны
  расходовать личные Free credits.

## 2. Архитектура коммерческой границы

В `docs/charts-release/sql-proposals/V180_PAPER_FREE_TRIAL_PRO_GUARD_STAGING_ONLY.sql`
лежит **полный composite CREATE OR REPLACE** для трёх существующих
функций, на основе фактического `pg_get_functiondef` control
и прежнего V175 risk-halt forward-only proposal. Никаких новых
публичных helper-функций, SQL grants, таблиц или секретов не создаётся.
Это **не migration**; файл **не выполнялся**.

Free (только приватный owner):
- `START`/новый `RESUME`: один активный бот/положительная открытая
  позиция; не больше **1000 USD виртуального initial**.
- Lifetime demo = ровно **три смоделированных `CLOSE` fills**,
  агрегированные по всем приватным run_id этого owner.
  BUY, WAIT, тики и публичные observer-run не считаются.
- Лимит проверяется и под lock при `START/RESUME`, и на **каждом fresh
  worker mark** до входа BUY. После третьего CLOSE статус становится PAUSED.
- Старые multiple RUNNING Free агенты без открытых позиций не могут
  одновременно создавать новые BUY; исторические старые записи не удаляем.
- Если у владельца 3 CLOSE уже есть, но виртуальный LONG открыт (в том числе
  бывший Pro после истечения), worker разрешает только NEXT-FRESH модели
  SELL/CLOSE. Без цены/при stale входе закрытие **не утверждается**.

Pro:
- Полный существующий 3-active/30-total лимит, действующая подписка
  `vc_billing_memberships` с `plan_code='PRO'`,
  `status in('active','cancel_at_period_end')`,
  `active_until > clock_timestamp()`, **либо** legacy
  `vc_entitlements(tier='PRO',active_until>now)`;
  явный revoked membership отменяет любой legacy grant.
- После истечения Pro свободный quota считается по lifetime CLOSEs,
  включая закрытые сделки бывшего Pro, чтобы не сбрасывать счётчик.
- PAUSE разрешён всегда, включая отсутствие paid-права.
- Research future не является разрешением Pro.

Операционная безопасность:
- `p_action=NULL` и NULL symbol/strategy/risk явно запрещены.
  В исходном control `a not in (...)` с NULL не надёжен из-за
  трёхзначной логики SQL и мог обойти paid-gate как RESUME.
- Owner `pg_advisory_xact_lock(hashtext(uuid::text))` берётся worker
  **до** row `FOR UPDATE`, в том же порядке, что и START/RESUME;
  это защищает lifetime счётчик от параллельных worker marks.
- Нет retroactive fills, real-money orders, fake PnL, автоматической
  активации NOWPayments или починки старого BUY/HALT задним числом.
- После risk-halt продолжает работать V175 fresh-exit и
  BUY/CLOSE decision-tick integrity. V180 **заменяет V175 предложение**
  целиком для пробного staging: не применять V175 поверх V180.

## 3. Результат проверок и ограничения

- `tests/veto-charts-v180-paper-tier-sql-contract.test.mjs`: **14
  коммитнутых регрессий** к точному SQL (quota, Pro, RLS-owner,
  NULL-action, concurrency lock order, source freshness, status,
  open-position protective close, public observer).
- Эти **все 14 исполняемые test callbacks выполнены в V8** над
  точными blob SHA из GitHub: **14/14 PASS** через эквивалентный
  `test`/`assert` и подставленный `readFileSync`.
  Это НЕ Postgres compile, не реальный Node module runner и не CI.
- Проверки включены в `npm run test:charts-v180-paper`,
  `npm run qa:charts-v177-integrated` и релизный GitHub workflow.
- **Пока нельзя утверждать:** DDL компилируется PostgreSQL; RLS A/B
  проходит на auth токенах; реальные concurrent races не происходят;
  quote-provider доступен и fresh; expiry/refund влияет в той же
  секунде; безошибочно применяется migration/rollback.
  Отдельно проверить реальное сохранение торгового журнала.

## 3a. Подготовка понятных ошибок для мобильного и desktop UI

До применения SQL на production внедрён отдельно ограниченный слой
`src/domain/veto-charts-v180-paper-control-feedback.ts` и вызов из
`src/components/charts/veto-auto-paper-live.tsx`.
Он отображает **только распознанные коды**, а неизвестные серверные ошибки
не печатает пользователю как есть. Есть RU/EN сообщения для завершения Free
триала, одного активного Paper Bot, виртуального лимита $1000,
risk-halt и максимумов Pro. Никаких подписок и PnL этот клиентский
форматировщик не подтверждает.

Файл `tests/veto-charts-v180-paper-control-feedback.test.mjs` добавляет
8 независимых проверок; в отдельном V8 повторении точно коммитнутых
callbacks поверх реально загруженных GitHub blobs **8/8 PASS**.
Итого с SQL-контрактом **22/22**. В
`npm run test:charts-v180-paper` зарегистрированы **оба** файла,
в workflow запуск есть, но GitHub CI пока блокируется до тестовых jobs.
Это **не** равно запуску Node runner и не подтверждает реальную миграцию.

## 4. Минимальная staging-матрица, без изменений live

| Сценарий | Ожидание |
|---|---|
| Free A, нет истории, 1000 USD | 1 START, второй START запрещён |
| Free A, 1000.01 USD | `FREE_VIRTUAL_CAPITAL_LIMIT` |
| Free A, 2 CLOSE, свежий third exit | Один CLOSE и PAUSED, нет четвёртого BUY |
| Free A, 3 CLOSE, новый START/RESUME | `FREE_PAPER_TRIAL_EXHAUSTED` |
| Free A, 3 CLOSE, старый LONG открыт | NEW-FRESH CLOSE с fees/slippage; без BUY |
| Free A, 3 CLOSE, stale/future/null price | Нет нового fill, нет фальшивого mark |
| Free A, PAUSE после quota | PAUSED доступен, несмотря на paywall |
| Pro A unexpired / cancel_at_period_end | Старые 3-active/30-total правила |
| Pro A expired / revoked | Ни одна новая Pro привилегия не остаётся |
| Legacy Pro unexpired, нет revoked | Признаётся Pro |
| Приватный owner B с Pro, caller A | Запрет управления чужой позицией |
| 2–5 параллельных worker тиков на Free | Общий owner-lock, без четвертого entry |
| Public observer | Никаких платных проверок и трат личного quota |
| RISK_HALTED + open qty | Следующая свежая модельная CLOSE, остаётся halted |
| NULL p_action с валидным p_run_id | `INVALID_ACTION`, нет скрытого RESUME |
| Исполнение BUY + drawdown HALT | BUY остаётся BUY в журнале, статус halted |
| Повторный slot | DUPLICATE, fill не дублируется |

Для выпуска: disposable consumer-only staging, полный multi-account
тест с реальными токенами и RLS, проверка provider доступности и
времени, source snapshots, Postgres plan/DDL, контролируемый откат,
новый PR release cut. **Production изменять только после отдельного
решения о публикации.**

**Вердикт: staging proposal complete, implementation on live NOT DONE.**
