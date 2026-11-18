# Visual QA Matrix

18 ноября 2026 · Тестирование скомпилированного React / SSR в Chromium

## Проверки сборки

| Команда | Результат |
|---|---:|
| `node scripts/generate-route-tree.mjs` | PASS |
| `npm run typecheck` | PASS |
| `npm run typecheck:charts` | PASS |
| `vite build` по шагам Render SSR | PASS |
| `npm run test:charts-commerce` | 79 / 79 |
| `npm run test:charts-ux-staging` | 191 / 191 |
| `npm run test:charts-account-workspace` | 14 / 14 |
| `npm run test:helix` | 116 / 116 |
| `npm run test:charts-eye-lite` | 22 / 22 |
| `npm run test:charts-opportunity-scanner` | 24 / 24 |
| `npm run test:charts-auth-v49` | 3 / 3 |

## Браузер

| Поверхность | Условия | Результат |
|---|---|---|
| Home, Pricing, Bots Paper/Live, HELIX, Eye Lite, Charts, Academy, Community, вход | Dark на 320, 360, 375, 390, 430, 600, 700, 820, 1024, 1440 px плюс 770×700 и 690×360. RU на 390 и 700 px, остальные EN. | 120 / 120 |
| Те же публичные маршруты | Light на 390×844 EN и 1440×1000 RU. | 20 / 20 |
| Overview, My Bots, My Live, Portfolio, Risk, Journal, Exchanges, Membership, Strategy Lab | Вход через локальную фикстуру. 320×720 RU Dark, 390×844 RU Dark, 700×770 RU Light, 1440×1000 EN Dark. | 36 / 36 |
| Меню | Фокус, Tab, Escape, Back, переход к HELIX, смена RU/EN и Dark/Light. | PASS |
| Bots | Paper/Live, обновление страницы, Back, передача режима в Account. | PASS |
| HELIX | Разделы, четыре биржи и раздельные состояния Paper/Live. | PASS |
| Pricing | Четыре карточки, один HELIX, $149 помесячно при переключении периода. | PASS |
| Account | Мобильный селектор, Back, подтверждённая фикстура журнала, empty и error. | PASS |
| Charts после правки цвета Retry | Dark на 320, 390, 700, 1440 px и Light на 390 px. На 320 px открыта Decision/Evidence и проверена кнопка закрытия. | 5 / 5 |

Полный проход выполнен на `275dc2c2778a532f741a28cf715c9eb56f820c7d`. Финальная правка ограничена цветом Retry в коммерческом терминале. После неё выполнены SSR-сборка и целевой браузерный прогон Charts.

Проверка маршрута включает HTTP 200, одну видимую глобальную шапку, отсутствие горизонтального переполнения документа и необработанных исключений React. Глобальная шапка занимает 57 px в мобильном режиме и 63 px на desktop. Прокручиваемые локальные области существующих инструментов сохраняются. Тестовая сеть изолирована, поэтому в консоли присутствуют ответы недоступности ресурсов. Скриншоты приватных экранов имеют маркировку QA fixture.

## Скриншоты

В архиве `VETO_Visual_QA_2026-11-18.zip` сохранены исходные PNG.

| Формат | Репрезентативные снимки |
|---|---|
| Desktop 1440×1000 | `Desktop/landing-1440-en-dark.png`, `Desktop/overview-1440-en-dark.png` |
| Mobile 390×844 | `Mobile/landing-390-ru-dark.png`, `Mobile/pricing-390-ru-dark.png`, `Mobile/live-390-ru-dark.png` |
| Fold 700×770 | `Fold/helix-700-ru-dark.png`, `Fold/portfolio-700-ru-light.png` |

Закрытый и раскрытый режимы Fold и поворот проверялись в эмуляции Chromium. Физическая клавиатура Android, жест Back на устройстве и настоящая доставка OTP остаются за пределами этого прогона. Локальный тестовый сервер принимает источники через фикстуры. На прежнем Render preview отдельно подтверждены HTTP 200 у двух публичных Eye Lite endpoint. Billing availability ответил `ready:false`, а Charts Server Health вернул HTTP 503 и `not_ready`.

## Render Labs

Целевой сервис `srv-dbuo912fngtc73dd4i60`. На момент проверки развёрнут `62f4aa6b25fde12060f70f0a7db777ee29f71e62`. Новый SHA ожидает авторизации для деплоя конкретного коммита. Итоговый GitHub ↔ Render SHA и проверка с реальным аккаунтом ожидают публикации preview.

## Повторная приёмка · анимация и визуальная доработка

В этом проходе Render отложен по указанию владельца. Матрица относится к локальной коммерческой SSR-сборке. Исторический статус Render выше описывает прежнюю проверку.

| Проверка | Покрытие |
|---|---|
| Типы и сборка | Генерация маршрутов, `typecheck`, `typecheck:charts`, клиентская и серверная сборки Vite. |
| Регрессии | Семь наборов из таблицы выше и 29 дополнительных проверок лендинга, анимации, свечей, Evidence и входа по email. |
| Полный проход Chromium | 176 сочетаний маршрута, размера, языка, темы и сеанса. Проверены глобальная шапка, HTTP-ответы, геометрия документа и ошибки страницы. |
| Сценарии Chromium | Меню и возврат фокуса, Back и смена настроек, Paper/Live, разделы HELIX, отдельная подписка HELIX и пустые/ошибочные состояния Paper. |
| Анимация и сканер | `node tests/veto-charts-product-motion.browser.mjs`. Desktop 1440×1000, 320×720 EN, 390×844 RU, 700×770 RU Light, 690×360 EN Light. Проверены пять этапов с клавиатуры, порядок hero, переключение таймфрейма, одноразовая анимация и её отключение, поиск и избранное. |
| Терминал | Целевые проверки Retry и Decision/Evidence на 320, 390, 700 и 1440 px, включая Light на 390 px. |

Архив `VETO_Design_Motion_QA_2026-11-18.zip` содержит PNG Desktop, Mobile 320 и 390, Fold в двух положениях, отдельные снимки кабинета и терминала и JSON результатов. Тестовые сценарии используют изолированные фикстуры. Физический Galaxy Z Fold 5, доставка OTP и сверка нового SHA с Render требуют отдельной проверки после публикации.
