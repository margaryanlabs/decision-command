# VETO Charts — V177 независимая интеграция и реестр приёмки

**14 ноября 2026 · RELEASE BLOCKED · Только тестовый кандидат, без деплоя**

## 1. Замороженные исходные версии

- Реальный Render Labs production: `1ea4a2627e9bb4b348eb5c40fc65479031a37d4f` (live V134).
- Work-аудит данных, Scanner и кабинета: PR #805, `0229b5821c9aa63a89f2421773bcd28e64bbbb49`.
- Рабочая интеграция Work + ранний Decision Research: PR #807, `d0958a0fc69c1c4ff1137bce07bb800e279955f2` (ранний срез #806 на `0da86eb8c781fb2a81b2525a5dce000cf8b2f5c5`).
- Независимая защита Paper Bot/платежей: PR #808, `70b72f324aadac55cd197929d1f8897f431d8355`.
- Последующий research/owner Memory V175–V176 из другого чата: **точный** #806 `cebd98c4e971fee202ab98a06307860eee17f533`, инкремент 33 файлов с V174.
- Объединённая ветка PR #809: `integration/veto-charts-v177-work-research-paper-20261114`. Ветку `main`, базовый release и production не изменяли.

### Как реально собран код

1. Создан **новый**, не влияющий на PR #805–#808 Git branch от точного #807 HEAD.
2. Проверены полные нетранкованные Git trees BASE/PR #807/PR #808. Все **22 изменённые #808 пути** в #807 совпадали с точной V134 базой. Их blob SHA перенесены, создан двухродительский commit `0072ac43549462ea552c32782c9888651fa3def8`.
3. Проверены старый #806 Research V174 и точный новый #806 V176 по полным Git trees. **33 изменённых пути** в новой интеграции совпали с прежней frozen-версией #806, конфликтов = 0; перенесены точные blob SHA. Commit `159897c6efe7339f7b514ba5846b32ecf0768ede` — **однородительский forward-port**, без ложного утверждения, что всё разошедшееся V155 основание #806 было смерджено.
4. Добавлены QA-скрипты в `package.json` (`test:charts-v177-research-forward`, `test:charts-v177-safety`, `qa:charts-v177-integrated`), новая проверка `tests/veto-charts-v177-unified-integration.test.mjs`, и workflow с обязательной проверкой V175–V176.

**Важно:** независимая ветка #806 может продолжать двигаться. Всё позже указанного frozen SHA не подтверждено как перенесённое; перед финальным cut сверить её новый exact HEAD.

## 2. Проверяемая матрица: «требование → код → тест → публикация»

| Область | Что есть в собранном PR #809 | Что ещё нельзя считать сделанным |
|---|---|---|
| Реальные котировки BTC/ETH, Binance Spot/Futures, HIP-3 | Рыночные модули из V155 существуют; несколько ключевых market blobs идентичны V155, а `binance-markets.ts` и `market-intelligence.ts` остаются на более поздних изменениях корректности #805 | Реальные source/451/429/stale/reconnect, права данных, символ/spot/perp и таймфреймы не прошли единый SSR + браузерный E2E на #809 |
| График и мобильный UX, прокрутка/открытие рынков | Исправления #805, старые scoped мобильные и рыночные модули; новый стек #809 | Реальный Android Fold, desktop Chromium, touch, scroll, FPS/пан/зум и смена источников не проверены на этом SHA |
| Кабинет, регистрация | Carbon/graphite workspace из #805, без отменённого Founder Welcome и маркетингового $29 upsell | Два **реальных** владельца Charts Supabase A/B, email-code/SMTP/redirect, личный Paper Bot и RLS ещё не пройдены |
| Paper Bot и Risk Budget | Серверные forward Paper agents, 3 публичных прогона; V175/V176 историческая оценка, обнаружение `BUY` fill / `HALT` tick и тесты модели | `RISK_HALTED` с открытой позицией ещё не исправлен в живой БД; staged SQL-предложение не выполнялось; PnL отрицательный, доказательств прибыльного alpha нет |
| Decision → Paper → Outcome, Strategy Proof | V168–V176 Research Desk, локальные паспорта, server-anchor/follow-up/owner memory код, старый V140 Paper chain | Реальный persisted join Chart Decision→Paper Run отсутствует; owner memory schema ещё не применена; внешней аттестации и полного audit hash coverage нет |
| NOWPayments / подписка | Изолированная схема коммерции, защищённый ограничением байт webhook decoder | Merchant/checkout/IPN/refund/entitlement lifecycle и настоящий платёж не проходили E2E; live switches не включались |
| Academy/Community/Eye Lite/дизайн | Сохранено ранее одобренное оформление V170/V134; исследования и UI добавлены точечно | Нет общих скриншотов #809 на mobile/desktop; **не** восстанавливать отменённый V171 ecosystem landing или фиолетовые/бордовые фоны |
| Release/CI | Script QA: `npm run qa:charts-v177-integrated`; Chromium gate, source tests, exact SHA import contract | GitHub Actions падает с `startup_failure` до jobs (возможны задолженность/лимит организации); ни `npm ci`, ни полный build/Chromium на #809 не подтверждены |
| Staging/production и домены | Весь код только в Draft PR #809; Live V134 не менялся | Не было общего SSR staging smoke, не переключали DNS, не включали оплаты, не применяли миграции |

## 3. Реальная проверка, выполненная здесь

- Isolated local Node 22 unit tests **24/24 PASS**: 7 branch gate, 8 webhook byte limits, 9 Paper valuation.
- Strict TypeScript `tsc --noEmit` для двух новых isolated modules PASS.
- При копировании все blob SHA и **отсутствие file-level конфликтов** проверены инструментами GitHub на полных Git trees.
- Для новой V175/V176 цепочки проверено разрешение импортов **16 исходных модулей**, отсутствующих ссылок **0**.
- После настройки QA скриптов проверено **14 из 14 статических инвариантов** текущего integrated git tree: исследовательская вложенная навигация, серверные SSR-флаги, все пути для новых suite, workflows, отсутствие proposed SQL в `supabase/migrations`.
- Это **не полный `npm run qa:charts-v177-integrated`** и не доказательство TS/React/DB/payment E2E на объединённом SHA.

## 4. Выполнение обязательной проверки на восстановленном CI runner

```sh
npm ci --no-audit --no-fund
npm run qa:charts-v177-integrated
```

Контракт команды объединяет P0-аудит, 14+ ранее подготовленных research-сюит, новые V175–V176 owner-forward/Memory тесты, Paper/платёжные инварианты, строгую сборку, Chromium и полный production-style QA. Команда **еще НЕ запускалась до конца** на этом объединённом коммите.

Затем: отдельный Render Labs **staging**, рабочие Charts Auth/test users A/B, подписанные NOWPayments sandbox IPN и failure modes, market-feed деградация и Android Fold QA. Только после этого — code freeze и пользовательское одобрение production cut.

## 5. Границы безопасности

- Оба SQL файла для `RISK_HALTED`/V140 и предложение Owner Decision Memory находятся **только под `docs/charts-release/sql-proposals/`**, не применены в Charts Supabase.
- Enterprise/Institutional VETO Intelligence Supabase не тронут.
- Нет заказов на бирже, торговых секретов, необъявленных реальных profits, включения merchant, DNS переноса или production Render деплоя.
- Нельзя автоматически «починить» старое BUY/HALT расхождение путём подмены истории.
- Нельзя считать GitHub Actions startup_failure доказательством прохождения тестов.

**Итог: исходный код теперь собран в одном Draft PR; эксплуатационная релизная готовность не подтверждена.**


## 6. V178 — план «сколько контекста показывать», не изменение платежей

Добавлена отдельная продуктовая спецификация
`docs/charts-release/V178_FREE_PLUS_PRO_RESEARCH_CONTEXT_PACKAGING_20261114.md`.

- **Free:** происхождение и качество котировок, короткий рыночный режим,
  причины WAIT/NO_TRADE, базовая инвалидация и безопасность риска.
- **Plus $19:** полная Decision Card, MTF, сохраняемые риск-сценарии,
  персональный журнал и базовые уведомления.
- **Pro $49:** Challenge Engine, Scanner, модельные forward Paper,
  Strategy Lab и проверка исходов при существовании серверной связи.
- **Research $199:** только roadmap, никаких заказов; репродуцируемые
  когорты и исследования, API — только после отдельного запуска.
- **Нельзя скрывать по подписке:** источник, market type, observation UTC,
  stale/unknown, причины WAIT, риски/fees и отличие Paper от real.
- Новый `src/domain/veto-charts-context-tiers.ts`: девять двуязычных
  контекстных категорий, только публичная модель упаковки — НЕ grants.
- `src/components/charts/veto-charts-membership.tsx` показывает
  компактный переключатель тарифного контекста с пометкой PROPOSAL,
  строгой RU/EN честностью и адаптивной тёмной стилистикой.
- `tests/veto-charts-v178-context-tiers.test.mjs` добавлен в
  `npm run qa:charts-v177-integrated` и в mandatory release workflow.
- **NOT DONE:** серверные фиче-гейты, лимиты, настоящая подписка,
  реальный двухпользовательский RLS/merchant E2E.


## 7. V179 — действующая серверная проверка тарифов (частичный охват)

См. `docs/charts-release/V179_PAID_TIER_SERVER_GATE_AND_PAPER_BYPASS_20261114.md`.

- Новый Charts-only серверный policy: фактические членства из
  `vc_billing_memberships` + legacy `vc_entitlements` по `user_id`.
  `cancel_at_period_end` действует до срока, `revoked` блокирует,
  просроченные/невалидные, чужие записи и ошибки DB не дают платного доступа.
- На `/api/charts-research` и `/api/charts-followup` Pro проверяется
  **до внешнего price-provider fetch**. 403 `PLAN_REQUIRED` и 503
  `MEMBERSHIP_UNAVAILABLE` — fail-closed.
- В `/api/charts-memory` базовый V120 owner journal остаётся доступен Free;
  **только расширенная V176 research memory** требует Pro.
- `RESEARCH` нельзя купить включением одного серверного флага:
  `CHARTS_PLANS.RESEARCH.available` по-прежнему `false`.
- В Charts LABS2 read-only SQL подтверждены обе таблицы, необходимые
  поля, owner-SELECT RLS через `auth.uid()=user_id`, отсутствие
  authenticated INSERT/UPDATE/DELETE.
- Exact blob проверки чистого policy: 233/233 независимых исходных V8
  сценария, 11/11 локальных Node 22 тестовых групп с 200 границами
  экспирации, строгий isolated TypeScript PASS. Коммитнутый V179
  test-файл содержит 16 тестов, **в полном GitHub CI не исполнялся**.
- P0 ОСТАЁТСЯ: browser UI обойти нельзя только server-route ACL, но
  `veto_chart_paper_control` вызывается напрямую из Supabase клиента,
  **не имеет платного tier gate и фактического Free 3-trade лимита**.
  До staging DB/RPC/worker migration и RLS A/B тестов нельзя объявлять
  Paper Bot ограниченным Pro или Free demo в 3 сделки.


## 8. V180 — direct Supabase Paper RPC Free/Pro staging gate

Подробная приёмка:
`docs/charts-release/V180_PAPER_FREE_TRIAL_PRO_STAGING_ACCEPTANCE_20261114.md`.
Объединённый, **не выполненный** SQL proposal:
`docs/charts-release/sql-proposals/V180_PAPER_FREE_TRIAL_PRO_GUARD_STAGING_ONLY.sql`.

- Control START/RESUME: Pro только по существующей действующей consumer
  membership или legacy entitlement; revoked deny. Free: один active,
  не более 1000 USD virtual seed и **3 lifetime CLOSED virtual trades**.
- Worker: owner advisory lock до run row lock, fresh-only price, полный
  owner CLOSE quota across runs; уже открытые virtual longs при истечении
  trial/Pro не зависают, а моделируются CLOSED на **следующей свежей цене**.
  Сохраняется V175 risk-halt emergency exit и provenance BUY/CLOSE.
- PAUSE разрешён и без платежей. NULL action/config явно отклоняются
  для защиты от обхода прямого RPC (`NULL NOT IN` в PostgreSQL не TRUE).
- Убедились read-only проверкой: у `veto_chart_paper_control` только
  authenticated/service EXECUTE; у worker функций — только service.
  Все таблицы Paper и memberships защищены RLS и запретом authenticated
  INSERT/UPDATE/DELETE. Реальных приватных Paper владельцев сейчас **0**.
- **14/14 выполненных в V8 контрактных тестов** на точных GitHub SQL
  blobs PASS; `npm run test:charts-v180-paper` внесён в CI/QA.
  Нет подтверждения PostgreSQL compilation, disposable staging, реальных
  owner A/B и фактической доставки fresh ticks.
- Этот composite SQL proposal **заменяет старый V175 worker proposal** при
  staged QA, нельзя применять оба поверх друг друга.
- **Production после этого кода не менялся. Для релиза Paper trial
  НЕ считается внедрённым до серверной миграции и полной проверки.**


## 9. V181 — актуальный параллельный Research/Decision Memory с защитой tenant switching

Точная новая порция из независимого PR #806 (frozen SHA
`a16300b1f362f10ae5bcb1e3930202dc533c9480` относительно
`cebd98c4e971fee202ab98a06307860eee17f533`) состоит из 17 файлов.
Проверены полные неизменённые Git blob SHA:

- **14 непересекающихся файлов** перенесены в отдельном 1-parent
  Git commit `14af9bcb372ffa6f52069a152af0e2870da8ab91`. Содержат
  bounded per-sweep BTC/ETH source reuse, атомарные server-only lease
  claims, дополнительные memory-write integrity, обновлённое
  **неприменённое** V176 staging SQL и четыре Node test-suite.
- **Три конфликтных React файла** (`v172-server-crosscheck`,
  `v175-server-followup`, `v176-decision-memory`) объединены
  через сверку старого и нового Git-blob. Последние изменения
  добавляют `onAuthStateChange` → abort pending request → clear
  old owner's evidence, одновременно **сохраняя V179 Pro permission
  warnings**. Они не подменяют Free data trust / WAIT.
- В интеграционный `test:charts-v177-research-forward` добавлены
  `v176-batch-source`, `v176-lease-protocol`,
  `v176-lease-storage-contract`, `v176-owner-session-eviction`.
- Точные committed callbacks этих четырёх suite выполнены в
  изолированном JavaScript V8 harness на соответствующих исходных
  GitHub blob SHAs: **24/24 PASS** (13 async pure logic + 11 static
  contract). Не утверждается, что GitHub Node CI или Postgres lease
  SQL staging пройдены.
- Отдельно повторно в настоящем Node 22 прошли старые isolated
  тесты **24/24** (7 branch integration, 8 bounded JSON parser,
  9 Paper freshness); isolated strict TypeScript `tsc --noEmit`
  для двух модулей PASS. Полную сборку PR #809 это не заменяет.

Не вводить новую V176 память, cron или lease таблицы в production
до отдельного disposable staging и подтверждённых owner A/B RLS
проверок. Решения по данным остаются без права на реальные ордера.


## 10. V182 — Predeploy SQL-границы перед реальным Paper staging

Проверка в `docs/charts-release/V182_PAPER_PREDEPLOY_READ_ONLY.sql`
**реально выполнена** в consumer Charts LABS2: все 3
существующие SQL-функции имеют ожидаемые signatures/grants,
таблицы Paper/membership не позволяют authenticated DML;
сейчас 0 приватных Paper owners и 1 RISK_HALTED public
с открытой виртуальной позицией.

В V180 SQL staging proposal дополнительно устранены три ошибки:
`PAUSE` не снимает `RISK_HALTED`, preflight запрещает открытые
PUBLIC/anon/worker grants до `CREATE OR REPLACE`, а при
истечении Pro несколько виртуальных длинных позиций не могут
продолжать торговать параллельно в Free — новые/младшие
закрываются только на следующем fresh mark и ставятся PAUSED.

Source-contract V180 **18/18 PASS** (V8 replay exact GitHub blobs),
старые V180 UI **8/8 PASS**. Isolated native Node 22
**35/35 PASS** (7+8+9+11) и strict pure TypeScript PASS.
Никакой полный CI/real PostgreSQL compile не утверждается.

**Staging в LABS2 отсутствует:** виден только один existing
`veto-charts` production project, поэтому запрещено выполнять
proposed CREATE OR REPLACE в нём ради тестов.
Подробнее: `docs/charts-release/V180_PAPER_FREE_TRIAL_PRO_STAGING_ACCEPTANCE_20261114.md`.


## 11. V183 — Альтернативный настоящий QA runner в Render; final Research SSR merge

**Подтверждено независимой проверкой Render Labs**, а не лишь из сообщения
другого чата: создан отдельный auto-deploy-OFF сервис
`veto-charts-v176-decision-memory-qa`, Render
`srv-dbsacvl6e07s739a0sog`, URL
`https://veto-charts-v176-decision-memory-qa.onrender.com`.
Сервис строит **Research ветку** `feature/charts-v168-decision-protocol-20261114`
через `npm ci`, Node tests V168–V176, Charts/full TypeScript
и `npx vite build`. Проверены `list_deploys` и actual build logs:
deploy `dep-dbsahblg1s2s73ela5m0`, SHA
`443b8d030da7ab3c615aabee2945af1b40c0129f`, status live.
Build logs содержат `tests 198`, `pass 198` и
`Build successful`. Не путать с **полным QA PR #809**:
этот сервис НЕ собирал наш combined Paper/V179/V182 snapshot.

Из новейшего Research PR #806 head
`33b350bffa79c7ad4eb7591f87a63ba9dd49e639`
относительно ранее перенесённого `a16300b1...`:
- 2 non-overlap blob SHA внесены точным Git tree port:
  `src/domain/veto-charts-v176-lease-protocol.ts` (строгая TS4111
  индексная форма) и отчёт о действительно исполненном Render QA.
- 2 совпавших маршрута `api.charts-research.ts` и
  `api.charts-followup.ts` обработаны вручную: добавлены строгие
  проверки структуры ответа и `obj["anchor"]` без потери
  серверной `checkChartsPaidCapability(user.id, ...)` **до запроса
  к провайдеру**. После этого новые 2/2 GitHub-blob source contract
  checks пройдены; соответствующие тесты включены в уже существующий
  `test:charts-v179-access`.
- Остальные PR #809 и production untouched. CI GitHub по-прежнему
  имеет `startup_failure` и не может заверить combined SHA.

**Рекомендуемое дальше:** не менять существующий тестовый Render,
поскольку он принадлежит параллельной ветке. Для полной QA необходимо
отдельно собрать **точно замороженный PR #809 SHA** без merchant
и service_role secrets в изолированном runner, прогнать все suites,
затем провести disposable Charts-only PostgreSQL и Owner A/B UI.
