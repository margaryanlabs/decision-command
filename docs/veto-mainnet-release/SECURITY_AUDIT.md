# Безопасность и доступ

В production повторно получены 22 сообщения RLS без политики, 3 анонимно доступные и 10 доступных authenticated функций SECURITY DEFINER, плюс предупреждение о leaked-password protection. RLS без policy ожидаем для service-only vault. Каталог подтвердил 7 функций `vc_live_*` и отсутствие EXECUTE для обычных клиентских ролей.

Функции с доступом authenticated перечислены по группам. Community использует `vc_community_moderate` и `vc_community_moderation_queue` с фиксированным `search_path=pg_catalog`. Paper использует `audit_status`, `control`, `dashboard`, `decision_chain_v140`, `evidence`, `observer`, `public_runs` и `surveillance` c фиксированным пустым search path. Анонимный доступ виден у `decision_chain_v140`, `observer` и `public_runs`. Инвентаризация сигнатур и конфигурации не доказывает изоляцию всех веток SQL. Нужна проверка тел функций и двух реальных сессий Auth в QA.

Миграция V202 оставляет обе функции SECURITY INVOKER, с фиксированным search path и правом только service role. Нативный тест подтверждает отказ обеим клиентским ролям на чтение vault и вызовы двух RPC. Разрешённый server role получает отказ при попытке применить к аккаунту A идентификатор владельца B. Локальный SSR также проверяет отсутствие сессии и запрос с чужим origin.

Подготовка Spot пилота оставляет сервисный RPC в `public` с SECURITY INVOKER. Функции SECURITY DEFINER с пустым search path и закрытая таблица согласований находятся в `vc_live_internal`. EXECUTE RPC доступен service role. Функция триггера закрыта для прямого вызова. `anon`, `authenticated` и `service_role` не могут читать или изменять согласования напрямую. Проверено отклонение чужого owner/account и контроль записи на уровне общего реестра. Конфигурация ролей и PostgREST Supabase требует повторной проверки в hosted QA.

Production secrets, токены и SMTP не извлекались. Доставка OTP и реальная межаккаунтная проверка остаются незакрытыми.
