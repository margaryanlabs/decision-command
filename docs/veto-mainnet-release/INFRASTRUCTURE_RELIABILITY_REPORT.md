# Инфраструктура и восстановление

| Сервис LABS | Точный SHA | План | Автодеплой | Health check |
|---|---|---|---|---|
| [Production](https://dashboard.render.com/web/srv-dbqctpl6e07s73eri20g) | `8814d80543ef4700df2cfb4bf09b7aec2cc38141` | Free web | Выключен | Путь пуст |
| [Preview](https://dashboard.render.com/web/srv-dbuo912fngtc73dd4i60) | `62f4aa6b25fde12060f70f0a7db777ee29f71e62` | Free web | Выключен | Путь пуст |

Отдельный действующий Mainnet worker и его heartbeat этим проходом не подтверждены. Сбой одного HTTP-запроса нельзя считать метрикой uptime. Нативный PostgreSQL-тест подтверждает сохранность committed terminal state и исполненного количества при новом подключении. Restart всего execution worker, split-brain, failover и SLA не проверены.

Для приёмки вычислительного слоя нужны отдельный постоянно работающий worker, постоянный журнал, lease fencing, watchdog, безопасный restart, очередь сверки, мониторинг и оповещение. Стоимость зависит от утверждённой конфигурации worker и исходящей сети. Создание платного ресурса остаётся отдельным решением владельца. [Ограничения Free Render](https://render.com/docs/free).

Инвентаризация workspace LABS не показала Render background worker. Отдельный существующий V196 Exchange QA web service последний раз завершил build со статусом `build_failed` на `50b0fd435717d66fa374129182e0bd284d6b3396`. V207 SSR QA публикует `e41053aa983334c488f2234f1eb31acdd63cfd7f`. Они не подтверждают деплой новой ветки. Журналы Render зафиксировали HTTP 200 для `/` на production в 16:16:23 UTC, на preview в 16:16:27 UTC. Это отдельные наблюдения, а не новый синтетический uptime-тест.
