# Контракты базы данных

| Контракт | Charts production | Отдельный Supabase QA | Результат в ветке |
|---|---|---|---|
| `vc_live_exchange_accounts`, `vc_live_order_intents`, `vc_live_exchange_incidents`, `vc_live_request_limits` | Установлены. RLS включён, клиентских политик нет | Установлены V192–V199. RLS у всех четырёх таблиц, клиентский доступ закрыт | Сервисная роль имеет только `SELECT`, `INSERT`, `UPDATE` в QA |
| `vc_live_reserve_spot_order_v202(uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)` | Отсутствует | Установлен | Точная сумма, advisory lock владельца, lock счёта и запрет второй незавершённой заявки |
| `vc_live_rotate_exchange_credentials(uuid,uuid,text,timestamptz,text,text,text)` | Отсутствует | Установлен | Повторная проверка состояния, версии и открытых заявок под блокировкой |
| Claim, observation, expiry, rate limit, incident, revoke | Подтверждены через `pg_proc`. Клиентских прав EXECUTE нет | Установлены | Прежние RPC сохранены и использованы в PostgreSQL QA |
| `vc_live_internal.spot_pilot_approvals`, `vc_live_prepare_spot_pilot_order(uuid,uuid,uuid)` и `vc_live_spot_pilot_ledger_guard` | RPC отсутствует, подтверждено через `pg_proc` | Установлены, триггер активен, прямой клиентский вызов отклонён | Защищённое разрешение на одну точную заявку. Атомарный резерв и блокировка перехода Mainnet в `DISPATCHING` |
| `vc_helix_*` | 0 таблиц | 8 таблиц, включая Paper runs, ticks, funding, risk и QA pilot | Запросы сверены с областями окружений. QA-схема HELIX не переносилась |
| Billing orders и memberships | Таблицы существуют, по 0 записей | Таблицы существуют | Ветка использует существующие серверные ограничения |

Миграция [20261118164500](../../supabase/charts-migrations/20261118164500_vc_spot_atomic_reservation_and_credential_rotation.sql) требует уже установленный Charts vault. Выдаёт EXECUTE только server role. Сервер передаёт точное десятичное произведение. SQL пересчитывает его и округляет сумму резерва вверх на восьмом знаке, чтобы лимит не занижался. Существующие функции и данные эта миграция не меняет.

Миграция [20261118190000](../../supabase/charts-migrations/20261118190000_vc_spot_mainnet_pilot_preparation.sql) добавляет разрешение оператора к существующему Spot ledger. Запись содержит ссылки на согласие владельца и оператора, версию счёта, идентификаторы решения и заявки, сторону, инструмент, количество, цену и точный лимит. `service_role` может вызвать подготовку, а таблица согласований в `vc_live_internal` требует привилегированного оператора. Срок действия разрешения до 15 минут. Запись реестра потребляет его в той же транзакции. При потере ответа повторный вызов подтверждает уже существующую запись даже после отзыва и истечения срока. V202 учитывает дневной лимит и cooldown в рамках Testnet.

Миграция [20261119140600](../../supabase/charts-migrations/20261119140600_vc_spot_exchange_service_acl.sql) явно сбрасывает широкие права, которые выдаёт Supabase новым таблицам, и возвращает только три права, нужные для текущих RPC и серверных чтений, для сервисной роли.

Воспроизводимый [PostgreSQL QA](../../scripts/veto-charts-v211-spot-postgres-qa.mjs) создаёт отдельную локальную БД. Для запуска нужны путь к `initdb` и `postgres` в `VETO_QA_POSTGRES_BIN` и доступный драйвер `pg`, опционально путь через `VETO_QA_PG_DRIVER`. Результат 79/79. Проверены повторное применение, роли, два владельца, конкурентное резервирование и отзыв, rollback, приоритет паузы, точность резерва, разделение режимов и восстановление записи после разрыва соединения.

Hosted QA Supabase `gwkuwnjwlquolcnwlxug` зарегистрировал миграцию `20261119133939` (`veto_charts_exchange_qa_baseline_v202_spot_pilot_acl`). SQL проверил права и прямые вызовы под `anon`, `authenticated` и `service_role`. Для несогласованной заявки сервис получил `SPOT_PILOT_APPROVAL_NOT_AVAILABLE`. В QA 0 биржевых счетов и 0 заявок. Требуются проверка PostgREST со стороны Render и отдельная приёмка перед установкой в production.
