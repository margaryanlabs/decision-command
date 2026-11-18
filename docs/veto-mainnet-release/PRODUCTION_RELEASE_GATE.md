# Матрица выпуска

**Решение — NO-GO для Mainnet.** Изменения ветки относятся к локальной инженерной приёмке. Deployed SHA указаны в [отчёте инфраструктуры](INFRASTRUCTURE_RELIABILITY_REPORT.md).

| Требование | Среда и доказательство | Ответственный | Приоритет | Статус |
|---|---|---|---|---|
| Сверка исходников | GitHub compare, точные SHA и перенос #830 | Release engineering | P0 | PASS |
| Типы и SSR | `typecheck`, `typecheck:charts`, `vite build` в коммерческом режиме | Frontend и SSR | P0 | PASS |
| Контрактные регрессии | 103 Spot, 79 Commerce, 116 HELIX, 24 Scanner, 191 UX и 3 новых проверки точности | QA | P0 | PASS |
| Резервирование, ротация, pause и recovery ledger | 76 проверок PostgreSQL, реальные сессии и блокировки в отдельном экземпляре | Database engineering | P0 | PASS в локальной БД |
| Точное одноразовое согласование Spot pilot preparation | В локальной БД резервируется только совпадающая заявка. Проверены срок, отзыв, повтор, смена ключа и невозможность legacy dispatch. Hosted QA ожидает приёмки | Execution engineering | P0 | PASS в локальной БД |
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

SHA-256 миграции V202 в локальной приёмке `dda046189b462b232e4d45b648c0e838ae61d3f74725e1a2b66ea689c435f86e`. SHA-256 миграции Mainnet подготовки `15c1bcaf96e3abc9355364a9ad76c3b179b054bc8a1a9fa578f0ca6e0276b0b4`.

В Render Labs сверены текущие deployment SHA. Production остаётся на `8814d80543ef4700df2cfb4bf09b7aec2cc38141`, preview на `62f4aa6b25fde12060f70f0a7db777ee29f71e62`. GitHub Actions на первом коммите подготовки завершился `startup_failure` до создания jobs. Локально выполнены оба TypeScript gate, Vite SSR build и наборы Spot 116/116, HELIX 116/116 и Commerce 79/79.

## Продолжение проверки Mainnet

| Требование | Среда и доказательство | Ответственный | Приоритет | Статус |
|---|---|---|---|---|
| Публичные спецификации и снимок Mainnet | Фактический сетевой прогон подтвердил OKX Spot и SWAP. Binance ответил 451, Bybit вернул HTML, Hyperliquid превысил порог времени запроса | Data engineering | P0 | FAIL |
| Проверка UID и прав только чтения | Подписанные запросы CLI со сменным HTTP транспортом. Покрыты отказы при доступе к торговле, отсутствующих признаках прав, ошибочном UID и испорченных балансах | Exchange operations | P0 | PASS в тестовой среде |
| Реальные счёта и Perpetual позиции | Требуются отдельные утверждённые ключи только чтения и сверка на хосте допуска | Operations и владелец | P0 | BLOCKED |

Результаты и команды зафиксированы в [сертификации бирж](EXCHANGE_MAINNET_CERTIFICATION.md). Публичное наблюдение на одном рынке не подтверждает доступ к клиентскому счёту или торговым операциям.

В составе `npm run test:charts-live-spot` повторно запускаются проверки точного номинала и обеих CLI-команд. Результат объединённого локального набора — 116/116. Workflow настроен на Draft PR с базой `feat/veto-intelligence-*`.
