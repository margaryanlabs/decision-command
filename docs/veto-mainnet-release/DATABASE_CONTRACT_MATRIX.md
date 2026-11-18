# Контракты базы данных

| Контракт | Charts production | Отдельный Supabase QA | Результат в ветке |
|---|---|---|---|
| `vc_live_exchange_accounts`, `vc_live_order_intents`, `vc_live_exchange_incidents`, `vc_live_request_limits` | Установлены. RLS включён, клиентских политик нет | Эти таблицы отсутствуют | Нативный QA поднял ранее выпущенный baseline V192–V199 |
| `vc_live_reserve_spot_order_v202(uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)` | Отсутствует | Отсутствует | Готов к проверке установки. Точная сумма, advisory lock владельца, lock счёта и запрет второй незавершённой заявки |
| `vc_live_rotate_exchange_credentials(uuid,uuid,text,timestamptz,text,text,text)` | Отсутствует | Отсутствует | Готов к проверке установки. Повторная проверка состояния, версии и открытых заявок под блокировкой |
| Claim, observation, expiry, rate limit, incident, revoke | Подтверждены через `pg_proc`. Клиентских прав EXECUTE нет | Не обнаружены | Прежние RPC сохранены и использованы в PostgreSQL QA |
| `vc_live_spot_pilot_approvals`, `vc_live_prepare_spot_pilot_order(uuid,uuid,uuid)` и `vc_live_spot_pilot_ledger_guard` | Новая миграция ожидает приёмки | Новая миграция ожидает приёмки | Защищённое разрешение на одну точную заявку. Атомарный резерв и блокировка перехода Mainnet в `DISPATCHING` |
| `vc_helix_*` | 0 таблиц | 8 таблиц, включая Paper runs, ticks, funding, risk и QA pilot | Запросы сверены с областями окружений. QA-схема HELIX не переносилась |
| Billing orders и memberships | Таблицы существуют, по 0 записей | Таблицы существуют | Ветка использует существующие серверные ограничения |

Миграция [20261118164500](../../supabase/charts-migrations/20261118164500_vc_spot_atomic_reservation_and_credential_rotation.sql) требует уже установленный Charts vault. Выдаёт EXECUTE только server role. Сервер передаёт точное десятичное произведение. SQL пересчитывает его и округляет сумму резерва вверх на восьмом знаке, чтобы лимит не занижался. Существующие функции и данные эта миграция не меняет.

Миграция [20261118190000](../../supabase/charts-migrations/20261118190000_vc_spot_mainnet_pilot_preparation.sql) добавляет разрешение оператора к существующему Spot ledger. Запись содержит ссылки на согласие владельца и оператора, версию счёта, идентификаторы решения и заявки, сторону, инструмент, количество, цену и точный лимит. `service_role` может вызвать подготовку, а таблица согласований требует привилегированного оператора. Срок действия разрешения до 15 минут. Запись реестра потребляет его в той же транзакции. V202 учитывает дневной лимит и cooldown в рамках Testnet.

Воспроизводимый [PostgreSQL QA](../../scripts/veto-charts-v211-spot-postgres-qa.mjs) создаёт отдельную локальную БД. Для запуска нужны путь к `initdb` и `postgres` в `VETO_QA_POSTGRES_BIN` и доступный драйвер `pg`, опционально путь через `VETO_QA_PG_DRIVER`. Результат 73/73. Проверены повторное применение, роли, два владельца, конкурентное резервирование и отзыв, rollback, приоритет паузы, точность резерва, разделение режимов и сохранение исхода после повторного подключения. Фактическая установка в Charts и PostgREST schema cache остаются отдельными пунктами.
