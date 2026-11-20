# HELIX и VETO Bots · управление клиентскими запусками

База разработки — Draft PR #863, исходный SHA `4cfa5c8e`. Эта итерация добавляет клиентское управление и отдельный допуск к отправке для Spot и Futures. Производственный Mainnet остаётся закрыт. На изолированной QA базе нет разрешённых релизов, клиентских ключей, ботов или ордеров.

## Что проверено

| Контур | Результат |
|---|---|
| Конфигурация | Аутентифицированный владелец сохраняет рынок, инструмент, стратегию, капитал, плечо и лимиты. HELIX требует серверной проверки подписки. Версия состояния защищает от устаревших команд. |
| Согласие и допуск VETO | Start связывает согласие клиента с подписанными правами ключа, его отпечатком, версией аккаунта и активным релизом конкретной биржи, рынка и стратегии. В штатном сценарии клиенту не нужен отдельный SQL от разработчика. |
| Ключи | Binance Spot использует существующий выделенный trade-key enrollment и повторную проверку. Для USD-M добавлена отдельная проверка торгового scope, UID и ответа баланса. Хранилище шифрует ключ. HMAC UID ограничивает повторную привязку того же торгового аккаунта к другому клиенту в том же рынке. |
| Risk Firewall | Dispatch проверяет свежесть риск-снимка, текущую позицию, капитал/equity, плечо, max notional, риск сделки и дневные/общие потери. Futures дополнительно проверяет дистанцию stop-loss. Reduce-only закрытие не может превысить подтверждённый объём управляемой позиции. |
| Pause, Stop и Emergency | В базе команды меняют ревизию только данного клиентского бота. Pause и dispatch сериализуются. Остановка блокирует новые отправки и сохраняет возможность сверки уже отправленных. Снятие Emergency требует подтверждения расчёта и отсутствия незавершённых ордеров или позиции. Emergency сам не отправляет рыночный ордер на закрытие. |
| Futures после перезапуска | Новый lease сверяет прежний ID и не объявляет неизвестный ордер неотправленным. Только исходный lease может закрыть явный локальный отказ, если preflight протух до сетевого запроса. |
| Работа существующего worker | В код добавлен Futures poller с отдельным токеном внутри процесса HELIX Worker. Он использует существующее HTTPS worker API и сохранённую очередь. На deployed acceptance worker наблюдается `dispatch_enabled=False`. |
| Supabase QA | Применены SQL Spot claim, Spot automation, Futures ledger, Spot recovery и managed controls. Проверены восемь service-only RPC и нулевые счётчики активных данных. Изменения находятся в `veto-charts-release-qa`. |
| Автоматическая приёмка | 180 проверок PostgreSQL, 151 проверка Spot/Futures HTTP и контрактов, 122 теста HELIX и 17 Python-тестов. Включены два независимых клиента, дубликат venue UID, Pause против ордера, устаревшая ревизия, потеря ACK и перезапуск. |

API в существующем `/api/charts-live` читает `?view=bots` и `?view=bot-releases&accountId=…&market=…`. Серверные действия `bot-configure`, `bot-start`, `bot-pause`, `bot-stop`, `bot-emergency`, `bot-reset-emergency`, `connect-binance-futures-trade` и `verify-bot-trade-permission` привязывают запрос к текущему авторизованному пользователю. `RUNNING` в жизненном цикле означает записанное согласие. `executionStatus` отдельно показывает, готов ли запуск к отправке. В кандидате подключены Exchange Command, VETO Bots и HELIX Private. В production эти изменения ещё не развернуты. В одном аккаунте VETO текущий vault сохраняет один Mainnet ключ на биржу. Binance read-only, выделенный Spot и выделенный USD-M ключи имеют разные права.

## Биржи

| Биржа | Spot | Futures | Сеть проверки |
|---|---|---|---|
| Binance | Проверен локальный managed IOC, допуск и восстановление. Native protection и проведение реального цикла открыты. | Проверены подписанные GET-проверки через контракты, отдельный scope, isolated one-way, reduce-only и восстановление. Нет законченного цикла native stop, funding и PnL. | Из рабочей среды обе группы ответили HTTP 451. Целевой Render не измерен. |
| Bybit | Read-only и IOC-адаптер проверены с фикстурами. | Linear-адаптер и lookup на фикстурах. Нет торгового допуска клиентского Futures. | Из рабочей среды обе группы ответили HTTP 403. Целевой Render не измерен. |
| OKX | Read-only и IOC-адаптер проверены с фикстурами. | SWAP-адаптер, reduce-only и lookup на фикстурах. Нет торгового допуска клиентского Futures. | Обе публичные группы ответили HTTP 200 из рабочей среды. Целевой Render не измерен. |
| Hyperliquid | Публичная информация. Распоряжение средствами не принято. | Публичная информация и чтение публичного кошелька. Агентские подписи и торговый контур не приняты. | Оба публичных запроса ответили HTTP 200 из рабочей среды. Целевой Render не измерен. |

Доступность HTTP в рабочей среде не подтверждает доступ из Frankfurt. Для точного результата из существующего acceptance worker запустить `python -m helix_execution.spot --probe-egress` из `services/helix_execution` на версии с этой командой. Она использует публичные market/info endpoints и печатает только статусы, время и идентификатор Render. Соединение worker → Charts → QA Supabase → exchange целиком в Render ещё не прогонялось. Для него нужен способ исполнить read-only команду на существующем acceptance сервисе и развернуть совместимый QA backend.

## Условия переключения

1. Завершить автоматический producer для клиентских стратегий, атрибуцию позиций и риск-снимков к ботам, отправку native защитных заявок и расчёт funding/PnL на уровне позиции. Счёт, Risk Mandate, команды и чтение фактов биржи подключены к интерфейсу кандидата. Версии Velocity, Range Break, Mean Return, Guarded Fusion и HELIX требуют собственной проверки, хотя в API они уже доступны для настройки.
2. Доказать полный цикл на точном SHA и конкретной бирже из Render QA. Включить остановку, перезапуск, частичный fill, reduce-only, native stop-loss/take-profit, независимые сессии и источник фактического risk receipt. Применить отдельную миграцию HELIX execution PostgreSQL при обновлении worker. Проверить 451/403 из целевой сети. Подтвердить отчёт о технической готовности перед использованием торгового ключа.
3. После отдельного разрешения владельца платформы и приёмки пути провести согласованный ограниченный Mainnet-пилот. Релиз VETO привязать к конкретному рынку, стратегии, версии, лимитам, сроку и проверяемым доказательствам. Эту запись создаёт инфраструктурный оператор через закрытый SQL, клиентское API способно только прочитать допустимые релизы.
4. После принятого пилота дать runtime-допуск через `VETO_CHARTS_REAL_TRADING_ENABLED=true`, `VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED=true` и один режим `VETO_CHARTS_BINANCE_SPOT_AUTOMATION_ENABLED=true` либо `VETO_CHARTS_FUTURES_AUTOMATION_ENABLED=true`. Для Spot worker включить `VETO_HELIX_RECOVERY_ENABLED=true` перед `VETO_HELIX_LIVE_DISPATCH_ALLOWED=true`. Для Futures включить `VETO_CHARTS_PERPETUAL_WORKER_ENABLED=true` и задать отдельные worker origin/token на имеющемся HELIX worker. Ограниченное enrollment настраивается отдельно через `VETO_CHARTS_TRADE_ENROLLMENT_ENABLED`. HMAC идентификации требует стабильного серверного `VETO_CHARTS_EXCHANGE_IDENTITY_KEY_B64`.
5. Клиент подключает разрешённый ключ, сохраняет Risk Mandate и подтверждает Start для конкретного release ID. Обратное выключение runtime-флагов блокирует новые заявки. Обрезание торговых прав на бирже или уничтожение ключа остаётся отдельным действием, которое влияет на способность сверить старые ордера.

В текущей итерации переключение production и реальные ордера отсутствовали. Инструкция выше описывает условия будущей активации. Наличие переключателей само по себе не подтверждает полное автономное исполнение на бирже.


## Клиентское управление и фактический журнал Binance USDⓈ-M

- В существующих VETO Bots и HELIX доступны выбор аккаунта и рынка, сохранение Risk Mandate, проверка торговых прав, Start, Pause, Stop, Emergency Stop и подтверждённый сброс аварии. Start требует сохранённой версии, действующего допуска и отдельного согласия. Exchange Command открывает форму выделенного USDⓈ-M trade key рядом с имеющимся путём Spot.
- Новый обработчик после финального fill получает подписанные `userTrades`, проверяет принадлежность к конкретному ордеру, инструмент, сторону, уникальные ID и итоговый объём. Отдельная транзакционная очередь догружает данные после перезапуска. В PostgreSQL сохраняются фактические realized PnL и комиссии по активам. Незавершённая или неполная сверка оставляет денежные поля пустыми. Журнал выдаёт только ордера текущего владельца.
- По запросу владельца Binance Futures показывает подписанный срез позиции, доступных условных заявок и funding инструмента за прошедшие 24 часа. Funding относится к биржевому аккаунту и инструменту. Он не участвует в итоговом PnL конкретного бота.
- Миграция `20261120150000_vc_binance_futures_fill_receipts.sql` применена в отдельной Supabase Charts QA. Все три RPC выдачи, записи и чтения доступны только сервисной роли. Активных релизов и реальных fill-записей в QA ноль.
- В локальном прогоне прошли 189 PostgreSQL-проверок, 153 Spot/Futures-теста, 122 HELIX-теста и интерактивная React DOM-проверка кабинета. Подписанные запросы к бирже в тестах принимают фиксированные ответы, без торговых ключей.
- Точный исходящий маршрут из Render остался открытым. Контрольная панель остановилась на входе, у коннектора есть чтение состояния и журналов, а доступа к Shell существующего worker в этой сессии нет. Для проверки нужна авторизованная сессия Render либо запуск подготовленного read-only probe оператором сервиса. Отдельные платные ресурсы не создавались.

## Автономная очередь и защита Binance USDⓈ-M

Локальная приёмка подтверждает один вход на клиента, версию стратегии и закрытую свечу. Velocity, Range Break, Mean Return и Guarded Fusion используют алгоритмы существующего Paper Bot. Их сигнал SELL остаётся выходом из long и не преобразуется в открытие short. HELIX использует многофреймовый исследовательский движок; он может предложить long, short или WAIT. Для постановки заявки требуются отдельный релиз стратегии, согласие клиента и свежий Risk Mandate. После генерации штатный worker повторно проверяет подписанные данные биржи и Risk Firewall.

Терминальный IOC с положительным исполнением создаёт постоянную запись позиции. Worker использует нативные reduce-only STOP_MARKET и TAKE_PROFIT_MARKET Binance, отправляет стоп первым и ставит TP после подтверждения стопа и сверки цены входа. Потерянный ответ проверяется по исходному clientAlgoId. Pause, Stop и Emergency прекращают входы. Сверка и нативная защита уже исполненного входа сохраняются. Emergency не принуждает биржу закрыть всю позицию рыночным ордером. Частичный выход с подтверждённым остатком получает новое поколение защиты после сверки исполнения и очистки старой заявки. Неизвестный статус, расхождение позиции, непригодный размер остатка или пройденный триггер регистрируются как препятствие и удерживают защиту от новых входов. История отражает realized PnL и комиссии каждого подписанного child fill по валюте. Funding пока доступен в разрезе аккаунта и инструмента.

Миграции `20261120160000_vc_binance_futures_protection.sql` и `20261120161000_vc_binance_futures_strategy_queue.sql` применены в отдельной Supabase QA. Четыре новых RPC закрыты от `anon` и `authenticated`; очереди, позиции, ордера и релизы пусты. Тесты эмулируют ответы биржи. Источник обновляемых risk receipts, отнесение funding к позиции, защищённый выход при уже пройденном триггере и приёмка реального поведения нативной пары остаются необходимыми до допуска USDⓈ-M. Торговая часть Binance Spot и других площадок не получила сертификацию этой итерацией.

### Проверка сети на текущем Render worker

Открыть [сам worker в Render LABS](https://dashboard.render.com/worker/srv-dbvngvff3r2c73cqedp0), выбрать **Shell** работающего экземпляра и выполнить команду ниже. Она работает на развернутом `cef83c0e` без обновления кода, использует только публичные запросы и печатает региональный HTTP-результат. У Hyperliquid `POST /info` является публичным чтением метаданных.

```bash
python - <<'PY'
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import json
import os

checks = {
    "Binance Spot": ("https://api.binance.com/api/v3/time", None),
    "Binance USD-M": ("https://fapi.binance.com/fapi/v1/time", None),
    "Bybit Spot": ("https://api.bybit.com/v5/market/instruments-info?category=spot&symbol=BTCUSDT", None),
    "Bybit Linear": ("https://api.bybit.com/v5/market/instruments-info?category=linear&symbol=BTCUSDT", None),
    "OKX Spot": ("https://www.okx.com/api/v5/public/instruments?instType=SPOT&instId=BTC-USDT", None),
    "OKX SWAP": ("https://openapi.okx.com/api/v5/public/instruments?instType=SWAP&instId=BTC-USDT-SWAP", None),
    "Hyperliquid Spot": ("https://api.hyperliquid.xyz/info", {"type": "spotMeta"}),
    "Hyperliquid Perpetual": ("https://api.hyperliquid.xyz/info", {"type": "meta"}),
}

def probe(item):
    label, (url, body) = item
    data = None if body is None else json.dumps(body).encode()
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    try:
        with urlopen(Request(url, data, headers), timeout=8) as response:
            data = json.load(response)
            valid = isinstance(data, dict) and (
                type(data.get("serverTime")) is int if label.startswith("Binance") else
                data.get("retCode") == 0 and bool(data.get("result")) if label.startswith("Bybit") else
                data.get("code") == "0" and bool(data.get("data")) if label.startswith("OKX") else
                isinstance(data.get("universe"), list))
            return label, {"http": response.status, "valid": valid}
    except HTTPError as error:
        return label, {"http": error.code, "valid": False}
    except (URLError, TimeoutError, ValueError):
        return label, {"http": None, "valid": False}

with ThreadPoolExecutor(4) as pool:
    print(json.dumps({
        "service": os.getenv("RENDER_SERVICE_ID"),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "results": dict(pool.map(probe, checks.items())),
    }))
PY
```

Ожидаемый артефакт — вывод команды из существующего экземпляра. Его достаточно для проверки, воспроизводятся ли 451/403 из Frankfurt. Для полной приёмки требуется отдельный сквозной прогон совместимых SHA Worker и Charts с изолированной Supabase и биржевым тестовым аккаунтом. Для этого прогона фактическая отправка Mainnet остаётся выключена. Включать Live можно только после отдельно согласованного контрольного исполнения на конкретном рынке по процедуре выше.
