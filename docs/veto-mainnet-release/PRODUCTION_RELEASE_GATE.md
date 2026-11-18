# Матрица выпуска

**Решение — NO-GO для Mainnet.** Изменения ветки относятся к локальной инженерной приёмке. Deployed SHA указаны в [отчёте инфраструктуры](INFRASTRUCTURE_RELIABILITY_REPORT.md).

| Требование | Среда и доказательство | Ответственный | Приоритет | Статус |
|---|---|---|---|---|
| Сверка исходников | GitHub compare, точные SHA и перенос #830 | Release engineering | P0 | PASS |
| Типы и SSR | `typecheck`, `typecheck:charts`, `vite build` в коммерческом режиме | Frontend и SSR | P0 | PASS |
| Контрактные регрессии | 103 Spot, 79 Commerce, 116 HELIX, 24 Scanner, 191 UX и 3 новых проверки точности | QA | P0 | PASS |
| Резервирование, ротация, pause и recovery ledger | PostgreSQL 17, 35 проверок, реальные сессии и блокировки в отдельном экземпляре | Database engineering | P0 | PASS |
| Установка обоих RPC | Production catalog не содержит обеих сигнатур. Hosted QA не имеет Exchange baseline | Database engineering | P0 | BLOCKED |
| Реальная авторизация владельцев и OTP | Нет двух одобренных QA аккаунтов с проверенной доставкой | Auth engineering | P0 | BLOCKED |
| Mainnet Spot, Perpetual и HELIX | Реальные аккаунты отсутствуют. Mainnet dispatcher и автономный worker требуют реализации и приёмки | Execution engineering | P0 | FAIL |
| Mainnet Risk Firewall, Emergency Halt, восстановление worker | Доказана пауза текущего Spot ledger. Полный production worker и независимый риск-контур не сертифицированы | Risk and SRE | P0 | FAIL |
| Market feed и частные потоки | Локальные source-контракты прошли. Подтверждение из целевого Render и частные потоки отсутствуют | Data engineering | P0 | NOT TESTED |
| Staging и соответствие SHA | Действующий preview на #847. Нет изолированной Exchange базы для integrated preview | Release engineering | P0 | BLOCKED |
| Коммерция | Контрактный suite прошёл. Mainnet checkout и реальный provider receipt отсутствуют | Commerce | P1 | BLOCKED |
| Пилот и активация | Журнал фактических Mainnet операций отсутствует. Требуется отдельное согласие владельца после готовности | Владелец и независимый аудитор | P0 | BLOCKED |

Локальная приёмка PostgreSQL проверяет конкретную миграцию из этого PR. GitHub HEAD при выпуске должен совпасть с SHA в Render Deploys и с независимыми результатами hosted QA.

Chromium на локальном SSR прошёл 176/176 комбинаций от 320 до 1440 px, включая размеры раскрытого Fold и горизонтальную ориентацию. Все пять пользовательских сценариев прошли. Ошибок выполнения страницы не было. Консоль содержала сообщения HTTP 404 и 503 в изолированном прогоне. Приватные страницы использовали тестовую сессию. Реальная доставка email и физическое устройство не проверялись. Отдельный HTTP-тест подтвердил 401 без сессии, 403 для чужого Origin и заголовок `no-store`.

SHA-256 SQL, использованного в PostgreSQL acceptance — `6492d3c47fec0cfcac9eb28bfa5c4bc951e91772800c5fd07c83c7b319adbf52`.
