# HELIX Private

Каталог, исследовательские решения, Risk Mandate, Paper ledger и интерфейс HELIX из #849 сохранены. В Supabase QA зарегистрированы `veto-helix-paper-worker-qa`, selftest и public-source smoke. В production отсутствуют таблицы HELIX и отдельный HELIX Edge worker. Наличие QA Edge Functions не подтверждает расписание.

Принята [история QA v12–v14](../HELIX_PRIVATE_V1_DELIVERY.md) из #830. Она описывает отдельные ранее выполненные rollback-тесты risk head, funding и повторов. В текущем проходе выполнено 116 регрессий HELIX. Фактические новые Mainnet runs, funding и PnL отсутствуют.

Отдельный production execution worker, проверенные разрешения, биржевые reconciliation receipts, perpetual margin model, принудительные exits по мандату и независимый Mainnet пилот остаются открытыми. История исследований, Paper и будущие биржевые движения должны сохранять разные источники.
