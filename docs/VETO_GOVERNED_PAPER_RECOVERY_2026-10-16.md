# VETO Governed PAPER — восстановление после остановки (16.10.2026)

## Подтверждённые факты

- Котировки/сигналы продолжают обновляться; два отдельных SQL Paper Agent
  обновлялись 16.10.2026 (не означают работы основного Python-движка).
- Последний записанный **owner-bound** цикл VETO Governed Paper:
  **2026-10-12 13:50:05 UTC**; разрешённых Paper intents/fills нет.
- В основной Railway production стоит старое приложение от 14.10.2026.
  Несколько GitHub-сборок были **SKIPPED**. Прямая попытка обновить источник
  получила ошибку Railway **«Your trial has expired. Please select a plan…»**.
- В Railway production patch есть **деструктивные удаления**
  `test_sources` и `candidate_source_eval`. **Нельзя нажимать Deploy All**.
- Выявлен ещё один независимый блокер: серверный singleton
  `veto.paper_autonomy_binding` **enabled=true**, владелец соответствует
  текущему владельцу, но `paper_portfolio_id` указывает на **старую
  RESET-эпоху**, не на активный Paper Portfolio. Это корректно останавливает
  учёт/автономию после сброса портфеля. Перепривязка не должна происходить
  молча.

## План без потери истории и без разрешений на реальные ордера

1. Разблокировать Railway billing официальным способом. Запись старой
   конфигурации не доказывает применённый новый runtime.
2. В Railway production открыть **Review staged changes** и убрать только
   ожидающие удаление `test_sources` и `candidate_source_eval`,
   а также проверить остальные изменения. Не применять патч целиком.
   Выполнение через UI, потому что доступный Railway connector не предлагает
   безопасной отдельной команды discard одного ресурса.
3. Deploy **только** `veto-intelligence` из `main`, проверить Docker
   build, readiness, Python version и опубликованный commit. Не
   перезапускать БД, не запускать live trading.
4. После запуска убедиться, что `/governed-paper-readyz` возвращает
   **503**, пока не появятся свежие owner-bound PAPER cycles.
   `/healthz=200` не доказывает работоспособность Governor.
5. Через server-operator после независимого одобрения нового
   **виртуального счёта** перепривязать singleton к **существующей
   ACTIVE** эпохе **того же owner_user_id**. Сначала отключить binding,
   проверить отсутствие незавершённых simulated intents/positions,
   затем выполнить транзакционную перепривязку с триггером
   `veto.validate_paper_autonomy_binding`. Не изменять историю RESET.
   Точно не менять `grants_execution_authority` и
   `grants_live_execution_authority` (оба должны оставаться false).
   **Не выполнять перепривязку автоматически при reset.**
6. Включение PAPЕР binding — отдельное явное решение оператора. Затем
   доказать последовательность:
   latest admission (направление, действующий TTL, policy) →
   owner-bound paper allocation (same admission event and action) →
   routable execution plan → persisted autonomy cycle →
   server-side PAPER execution gate → only then modeled fill + stop/target.
7. Проверить 10+ реальных циклов без timeout, повторных сделок,
   ложного READY при WAIT и без смешения SQL Paper Agent с Governed Paper.
   Реальные биржевые ордера остаются отключены.

## Новая диагностическая панель

`VETO / Единый интеллект → Execution Bottleneck Map` считывает
`veto_governed_paper_blocker_diagnostics()` только для владельца
активного Paper Portfolio. Это не execution API. Показывает
`STALE_PORTFOLIO_EPOCH`, `PAPER_GOVERNOR_STALE`, `TRADE_ADMISSION_WAIT`,
`PAPER_ALLOCATION_MISSING`, `PAPER_ROUTE_MISSING`, по отдельности для
LONG и SHORT. Candidate Action **не** разрешает сделки.

Запрещено считать прибыль/убыток и статистику исполнения из
неподтверждённых simulated сигналов. Это только данные, а не обещания дохода.
