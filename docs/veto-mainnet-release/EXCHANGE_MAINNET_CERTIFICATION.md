# Сертификация бирж

| Биржа | Подтверждение в этом проходе | Spot MAINNET | Perpetual MAINNET |
|---|---|---|---|
| Binance | Контрактные HTTP-тесты текущего Spot-адаптера. Книга требует десятичные поля, соглашение о торговом статусе — явный флаг Spot | Нет проверенного клиентского счёта или ордера | Нет проверенного адаптера исполнения |
| Bybit | Контрактные HTTP-тесты текущего Spot-адаптера, включая запрет повторной отправки при неопределённости | Нет проверенного клиентского счёта или ордера | Нет проверенного адаптера исполнения |
| OKX | Контрактные HTTP-тесты текущего Spot-адаптера и транспортное разделение окружений | Нет проверенного клиентского счёта или ордера | Нет проверенного адаптера исполнения |
| Hyperliquid | Коммерческий codebase содержит публичные источники и отдельное read-only представление | Ордерный адаптер и разрешённый клиентский счёт не подтверждены | Ордерный адаптер и разрешённый клиентский счёт не подтверждены |

Тесты проверяют реальные модули с заменой HTTP транспорта. Вызов Mainnet-исполнения у существующего Spot dispatcher отвергается до HTTP. Подписанные чтения с настоящим аккаунтом, частные подписки и собственные биржевые fills не производились. В production vault 0 записей. Сертификация ведётся по отдельной паре биржа и режим.

## Проверка публичного Mainnet API

Команда `node scripts/veto-charts-mainnet-public-probe.mjs` проверяет публичные спецификации и лучшие bid/ask для Spot и Perpetual раздельно. Скрипт завершается с кодом 2, если хотя бы одна строка не подтверждена. В каждой успешной строке указываются тип происхождения времени, возраст котировки и длительность запроса. Порог 3 секунды применяется и к возрасту данных, и к длительности запроса. Для Binance Spot, где котировка не содержит метки времени биржи, используется время начала HTTP-запроса.

| Биржа | Spot | Perpetual |
|---|---|---|
| Binance | HTTP 451 при чтении спецификации | HTTP 451 при чтении спецификации |
| Bybit | HTTP 200, тело HTML. Контракт JSON не подтверждён | HTTP 200, тело HTML. Контракт JSON не подтверждён |
| OKX | BTC-USDT. Спецификация и котировка подтверждены. Возраст 669 мс | BTC-USDT-SWAP. Спецификация и котировка подтверждены. Возраст 194 мс. Номинал контракта 0.01 BTC |
| Hyperliquid | HYPE/USDC, биржевой рынок `@107`. Спецификация доступна. Запрос книги занял 5004 мс при возрасте снимка 491 мс | BTC. Спецификация доступна. Запрос книги занял 5164 мс при возрасте снимка 358 мс |

Прогон выполнен 18 ноября 2026 в 21:13:19–21:13:40 по Тбилиси из текущей рабочей среды. Две из восьми строк прошли. Hyperliquid отклонён по длительности запроса, хотя биржевые метки показывали свежий снимок. Результат не распространяется на исходящий трафик Render Labs. После ответа 429 или 418 скрипт не отправляет второй запрос на тот же хост.

[Binance Spot REST](https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints) · [Binance USDⓈ-M REST](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Symbol-Order-Book-Ticker) · [Bybit Instruments](https://bybit-exchange.github.io/docs/v5/market/instrument) · [Bybit Tickers](https://bybit-exchange.github.io/docs/v5/market/tickers) · [OKX Instruments](https://www.okx.com/docs-v5/trick_en/) · [Hyperliquid Info](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint).

## Подписанная проверка счёта

Добавлена операторская команда для Binance, Bybit и OKX. Она принимает утверждённый UID и временный ключ только для чтения через stdin из защищённого хранилища. Она использует существующий подписывающий адаптер и только GET. Перед чтением принятых полей баланса она проверяет права, ограничение IP и совпадение UID. В итоговый JSON попадают только биржа, тип аккаунта, число подтверждённых валют и статус. API ключ, подпись, UID, IP и суммы не публикуются.

```sh
node scripts/veto-charts-mainnet-account-probe.mjs okx < /run/secrets/veto/okx-readonly.json
node --test tests/veto-charts-mainnet-account-probe.test.mjs tests/veto-charts-mainnet-public-probe.test.mjs
```

Данные из защищённого хранилища должны содержать строки `apiKey`, `apiSecret`, `expectedAccountId` и `passphrase` для OKX. Реальные секреты не передаются в аргументах команды или в журнале. Ожидаемый UID сверяется с утверждённой записью оператора. Команда проверена на HTTP-фикстурах. Настоящие подписанные чтения, отдельная выписка perpetual позиций и подтверждение владельца Hyperliquid остаются открытыми.

[Binance API Key Permission](https://developers.binance.com/en/docs/catalog/core-trading-wallet/api/rest-api/account) · [Bybit API Key Information](https://bybit-exchange.github.io/docs/v5/user/apikey-info) · [Bybit Wallet Balance](https://bybit-exchange.github.io/docs/v5/account/wallet-balance) · [OKX Account Configuration](https://www.okx.com/docs-v5/trick_en/).
