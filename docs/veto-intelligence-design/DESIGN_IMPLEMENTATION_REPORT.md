# VETO Intelligence Design Mission

18 ноября 2026 · Коммерческий Charts · React / TypeScript / SSR

## Реализовано

| Раздел | Изменение | Основные файлы |
|---|---|---|
| Бренд и навигация | VETO Intelligence в общей шапке. VETO Charts остаётся именем терминала. Меню помещается в один ряд на мобильном, управляет фокусом и закрывается через Escape или Back. | `veto-charts-global-nav.tsx`, `veto-charts-global-nav.css`, `veto-platform.css`, `__root.tsx` |
| Лендинг | Новый заголовок, Explore Platform и Open Charts. Путь Observe → Challenge → Decide → Execute → Measure. Сохранён интерактивный график с маркировкой иллюстративных данных. Убрана повторная мобильная шапка. HELIX ведёт в собственный кабинет. | `veto-charts-v86-landing.tsx`, `index.tsx` |
| VETO Command Center | Секции Overview, My Bots, Portfolio, Exchanges, Journal, Risk, Membership и настройки. Сохранены Watch Center, рынки, Strategy Lab и синхронизация. Мобильный селектор разделов поддерживает прямые ссылки, обновление и Back. | `veto-charts-account.tsx`, `veto-charts-member-command.tsx`, `veto-charts-account-route.ts` |
| Portfolio & Performance | Оценка виртуального капитала, доступные средства, записанные позиции, реализованный PnL, комиссии, текущая просадка и график оценок из приватного Paper Ledger. Капитал Live отмечен как недоступный до подтверждённой интеграции. | `veto-charts-paper-pulse.tsx`, `veto-charts-v129-paper-dock.ts`, `veto-paper-equity-plot.tsx` |
| VETO Bots | Paper/Live сохраняются в URL. Private Paper использует существующий RPC и панели запуска, истории, риска и сделок. Live показывает готовность подключения и пустой журнал. Существующая testnet-лаборатория доступна через Exchanges. | `charts-bots.tsx`, `veto-charts-account.tsx`, `veto-execution-workspace.tsx` |
| HELIX Private | Отдельный коммерческий маршрут с Overview, Intelligence, Exchanges, Risk Mandate, Positions & Orders, Performance и Settings. Paper показывает прежний проверяемый ledger, Live показывает состояние исполнения. Четыре биржи используют существующие локальные логотипы. | `helix-private.tsx`, `veto-helix-command-center.tsx`, `veto-helix-collection.tsx` |
| Pricing | Четыре публичных предложения. HELIX $149 помесячно в собственной карточке. Наличие checkout определяется точным SKU. Убраны дубли продаж, Context Depth, неподтверждённый Founding и второй рекламный hero. | `veto-charts-membership.tsx`, `veto-charts-membership-brand.css` |
| Eye Lite | Локальная навигация по рынкам, влиянию, рискам, карте и новостям. Влияние вынесено перед картой. Выбранный актив попадает в существующий globe. | `veto-eye-lite.tsx` |
| Charts, Academy, Community, Strategy Lab, Scanner | Доступны через текущие маршруты. Терминал сохраняет рабочие панели и источники. Community открывается компактным обзором. Academy стала компактнее. Strategy Lab и Scanner используют прежние инструменты. | `veto-terminal-v18.tsx`, `academy.tsx`, `veto-charts-community.tsx` |

## Границы реализации

Журнал решений отображает существующие Paper-записи. Унифицированный журнал с фактическими исполнениями и полный исторический портфель реальных средств требуют данных из следующей миссии. HELIX Intelligence показывает имеющийся журнал наблюдений, причины решений и контекст происхождения. Отдельный серверный отчёт по структурированным гипотезам и полный набор статистики ещё не доступны. Настройки Live отображают готовность и доступные переходы. Локальные тесты приватных экранов используют изолированные фикстуры.

Новый код ограничен frontend и проверками. Ветки интеграции #847 и #848, домены и production сохраняют прежние настройки. Схема Supabase, авторизация бирж, платёжные обработчики и разрешение ордеров вне этой миссии.
