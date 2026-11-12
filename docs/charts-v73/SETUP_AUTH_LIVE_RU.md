## Актуальная настройка 10 ноября 2026 — VETO Charts

**Этот блок заменяет прежние рекомендации с promptence.tech и Render V73.** Текущий выделенный Supabase: zomtqhwbkzvgbaxfzxvs (LABS2).

- Resend: проверенный домен vetointelligence.com; отправитель VETO Intelligence <auth@vetointelligence.com>.
- Supabase Authentication > URL Configuration: Site URL = https://vetointelligence.com ; Redirect URLs включают https://vetointelligence.com/account. localhost НЕ должен быть Site URL.
- Supabase Authentication > Email Templates: отдельно обновить Confirm signup (тема: VETO Intelligence — подтвердите email) и Magic Link (тема: VETO Intelligence — код входа). В ОБА вставить весь HTML файла docs/charts-v73/emails/confirm-otp.html.
- Шаблон использует {{ .Token }}. Это код из 6 цифр, который вводится в /account. Кнопка «Открыть VETO Charts» ведёт на /account, а не на Supabase ConfirmationURL.
- Фирменный PNG загружается с HTTPS Render-сайта по ссылке из HTML; проверить отображение, затем при готовности нового домена можно перевести источник PNG на vetointelligence.com.
- Код в репозитории не устанавливает шаблоны или Site URL на хостинговом Supabase автоматически. Нужна настройка в Dashboard и реальный OTP-тест.

---

# VETO Charts V73 — завершение регистрации (LABS2 / Labssss)

Состояние на 8 ноября 2026:
- Публичный сайт: https://veto-charts-v73.onrender.com (Render Labssss, static site, last build LIVE)
- Авторизация: https://veto-charts-v73.onrender.com/account
- Изолированный Supabase: https://supabase.com/dashboard/project/zomtqhwbkzvgbaxfzxvs
- Edge Function `veto-charts-telegram`: v5 ACTIVE (HMAC Telegram initData, token hash, 1h expiry, explicit server session revoke)
- Resend: `promptence.tech` подтверждён для отправки; ключ существующего проекта не копировать в открытый код.
- **Внешняя регистрация ПОКА НЕ АКТИВИРОВАНА:** пользовательские SMTP-настройки отсутствуют/не подтверждены; Telegram secret и origin не подтверждены. Статус LIVE означает успешный хостинг, а не сертифицированную регистрацию.

## 1. Email OTP (обязательно)

Проект Supabase: https://supabase.com/dashboard/project/zomtqhwbkzvgbaxfzxvs

1. В Resend создать отдельный API key с **Sending access only**, ограниченный проверенным доменом `promptence.tech`. **Не выкладывать API key в GitHub или чат.** Можно сделать это через Resend UI, чтобы пароль сразу попал в защищённые поля Supabase.
2. Supabase → Authentication → SMTP / Custom SMTP:
   - Enable Custom SMTP: ON
   - Sender name: **VETO Charts**
   - Sender email: **charts@promptence.tech** (временная отправляющая идентичность; домен уже подтверждён, убедиться, что владелец согласен)
   - Host: **smtp.resend.com**
   - Port: **465** (SSL)
   - Username: **resend**
   - Password: **Resend Sending API key**
3. Supabase → Authentication → Email Templates:
   - **Magic Link / OTP**: загрузить `docs/charts-v73/emails/confirm-otp.html`, subject `VETO Charts — код доступа`.
   - **Confirm signup**: использовать тот же шаблон, subject `VETO Charts — подтвердите email` (проверить оба сценария).
   - В шаблоне оставить буквальное **`{{ .Token }}`** — это реальный OTP, а не `{{ .ConfirmationURL }}`.
4. Supabase → Authentication → URL Configuration:
   - Site URL: `https://veto-charts-v73.onrender.com`
   - Redirect allow list: `https://veto-charts-v73.onrender.com/**`
5. Протестировать регистрацию нового email, существующий email (режим «Вход»), неверный код, повторные запросы и реальное сохранение избранного. Не заявлять о готовности без реального теста.

Официальные источники:
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://resend.com/changelog/smtp-service

## 2. Telegram Mini App (обязательно)

1. Создать **отдельного** Telegram-бота в @BotFather или сознательно выбрать принадлежащего проекту бота.
2. Supabase LABS2 → Edge Functions → Secrets (project-wide secrets):
   - `TELEGRAM_BOT_TOKEN` = реальный токен @BotFather; **не публиковать**.
   - `VETO_CHARTS_ALLOWED_ORIGIN` = `https://veto-charts-v73.onrender.com` (**опционально**, точный адрес V73 уже зафиксирован безопасным значением по умолчанию; задавать переменную нужно при смене домена)
3. В @BotFather → Menu Button / Mini App URL указать `https://veto-charts-v73.onrender.com/account`.
4. Проверить запуск прямо из Telegram, валидную HMAC-подпись, срок `initData`, сохранение рынка, выход и реальный отзыв токена; обычный браузерный заход не должен заявлять Telegram-авторизацию.
5. Не использовать токен Vetogram без отдельного разрешения владельца.

## 3. Состояние запуска

- Render V73 и новый Supabase Free существуют, build и Unit Tests прошли.
- OTP UI и Telegram HMAC/сессии — реализованы в коде, но подтверждение реальной доставки/входа не выполнено.
- Decision Command / VETO Intelligence, платежи, Telegram Stars, юридическое согласование и market-data rights — отдельные незавершённые production gates.
- Секреты должны оставаться в секретном хранилище провайдеров, не в публичных переменных `VITE_*`.
