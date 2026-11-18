# Аудит backend VETO Charts

18 ноября 2026 · интеграционная ветка Mainnet readiness

**Решение о выпуске — NO-GO для торговли реальными средствами.**

Production проверен по Render Deploys, каталогу PostgreSQL и списку Supabase Edge Functions. Исторический аудит использован для поиска блокеров. SQL из предыдущих веток сопоставлен с фактическими сигнатурами production. Публичный HTTP из этого рабочего окружения не подтвердился. Прошлый результат HTTP не переносится на текущий проход.

| Модуль | Источник | Развёрнут | Подключён | Проверен | Сертифицирован |
|---|---|---|---|---|---|
| Charts, Eye Lite, Scanner | Код публичных источников и UI из #849 | Production `8814d805`, preview `62f4aa6b` | Провайдеры описаны в коде | Локальные контракты и Chromium | Нет актуальной проверки всех рынков из Render |
| Exchange Command | Spot Binance, Bybit и OKX. Два RPC подготовлены в этой ветке | Прежние таблицы и RPC в Charts production | 0 подключений в production vault | PostgreSQL и изолированный HTTP транспорта | Mainnet не проверен |
| Order ledger | Spot резервирование, dispatch, observation и инциденты | Прежний контракт установлен, два новых RPC отсутствуют | В production 0 intents и 0 инцидентов | 35 проверок PostgreSQL | Биржевой lifecycle не подтверждён |
| Paper | Собственный серверный worker, ledger и управление | Worker и checkpoint `ACTIVE` по Supabase | База Charts | Регрессии приложения. Состояние расписания отдельно не наблюдалось | Автономное реальное исполнение не относится к Paper |
| VETO Bots Live | Выбор режима, тестовый Spot OMS и серверные ограничения | UI в исходниках #849 | Нет подтверждённого Mainnet счёта | Локальные проверки переходов и отказов | Нет |
| HELIX | Research, Risk Mandate и Paper | В QA таблицы и Paper worker. В production 0 таблиц HELIX | Production торгового worker не наблюдалось | 116 тестов репозитория, независимая текущая worker-приёмка не проведена | Нет |
| Auth и кабинет | Email OTP и owner scope | Charts Auth содержит 1 аккаунт | Настоящий A/B сценарий недоступен | Отказ без сессии и браузерная фикстура | OTP и два реальных владельца не проверены |
| Billing | Каталог, серверный entitlement и проверки платежей | Таблицы существуют | 0 orders, 0 memberships | 79 тестов коммерческих контрактов | Реальные платежи, webhook и refunds не подтверждены |
| Уведомления | Существующие UI и membership notifications, Spot incident ledger | Частичные серверные таблицы | Канал оповещений оператора не подтверждён | Состояния и база контрактов | Нет |
| Hosting и recovery | Два SSR web services, пассивная сверка в коде | Оба Render services Free | Нет доказанного execution worker | PostgreSQL хранит состояние через повторное подключение | Нет 24/7 или восстановления полного worker |

Привязка источников, приёмки и ответственности дана в [матрице выпуска](PRODUCTION_RELEASE_GATE.md). Данные по сборке и проверкам относятся к интеграционной ветке. Историю дизайна сохраняет [PR #849](https://github.com/margaryanlabs/decision-command/pull/849).
