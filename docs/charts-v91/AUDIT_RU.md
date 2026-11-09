# VETO Charts V91 — аудит лендинга, регистрации и безопасности
**Дата:** 2026-11-09  
**Исходная версия:** V90 на ветке `feature/veto-charts-v73-production-auth-telegram-20261108`, PR #751  
**Изолированная работа:** `feature/veto-charts-v91-intelligence-red-audit-20261109`, PR #755  
**Статус:** изменения в коде, **не production release**.

## A. Проверено по реальному коду и подключённой базе
| Компонент | Результат | Доказательство |
| --- | --- | --- |
| Бренд | Исправлен конфликт: VETO Intelligence `#ff553d`, прежний Charts `#e5364b` | `src/veto-red-theme.css`, V91 override |
| Landing ↔ Terminal | Переходы `/` → `/veto-charts`; public market chart без аккаунта | `review/charts/main.tsx` |
| Landing ↔ Sign-up | `/register`, `/login`, `/account` зарегистрированы в isolated router | `review/charts/main.tsx` |
| Старые deep-link | `/?market=...` и `/?perf=...` перенаправляются на terminal без подмены host | `veto-charts-v86-entry.ts` |
| Demo chart | SVG; deterministic synthetic sample; timeframes, replay, speed, scrub, overlays, pivots, selected candle | `veto-charts-v87-motion-chart.tsx` |
| Market truth | Демо явно не live data и не trading signal | UI disclaimer |
| Motion performance | Не требует WebGL; tab visibility, IntersectionObserver, prefers-reduced-motion; V91 mouse glow без React state | chart TSX + V91 CSS |
| Auth mode | `signInWithOtp`, `shouldCreateUser` только в режиме register | `veto-charts-account.tsx` |
| Подтверждение | шестизначный `verifyOtp`, лимит повторной отправки на UI | `veto-charts-account.tsx` |
| Данные аккаунта | `vc_profiles`, `vc_watchlist`, `vc_entitlements` — RLS enabled, owner predicates `auth.uid() = user_id` | Supabase SQL, проект `veto-charts` |
| Тарифные права | `vc_entitlements` только owner SELECT, без клиентского WRITE | Supabase policy |
| Telegram | `veto-charts-telegram` deployed / ACTIVE (v5). Реальное устройство+подпись и конфигурация secret не проверялись | Supabase Function list |
| Paper function | `veto-chart-paper-worker` ACTIVE (v4); Paper execution не изменялся | Supabase Function list |
| Supabase | `ACTIVE_HEALTHY`, регион Frankfurt | Supabase project state |

## B. Исправлено в V91
1. Канонический красный Intelligence `#ff553d` в hero, логотипах, интерактивном графике, CTA, авторизации и кнопке регистрации терминала. Старые copper/gold-значения в source account/signup CSS заменены прямо в исходниках.
2. Один поздний scoped CSS-слой, изолированный по `.vc86-landing` и `.vc73-auth`, без перекраски внутренних workspace и торговых решений.
3. Плавная атмосфера hero, проходящий световой луч на графике и реакция на положение мыши без React-rerender; все движения отключаются при `prefers-reduced-motion`.
4. В email-форме кнопка «Продолжить» неактивна до валидного email; OTP не отправляется на проверку до шести цифр. Server validation и RLS не ослаблены.
5. Добавлен отдельный regression suite V91 в цепочку Charts account tests.

## C. Неподтверждённое, блокеры запуска
**P0 — Email OTP delivery:** до подключения custom SMTP Supabase встроенный email sender рассчитан на командные адреса, не на публичную регистрацию. Требуется SMTP (в Supabase Auth), проверенный Sender/Domain и email template, в котором отправляется реальный шестизначный OTP, затем реальный signup → email → verify → session → profile → logout тест. Никаких секретов в Vite/public env.

**P0 — CI/browser proof:** GitHub Actions на V91 PR завершился `startup_failure`, Vercel status `build-rate-limit`. Это блокировка проверки, **не успешный тест**. Нужно выполнить `npm ci && npm run typecheck:charts && npm run test:charts-account-v73 && npm run build:charts-review && npm run qa:charts:review-browser` в доступном runner/staging; далее проверить на Android 360/390px, desktop 1440px и reduced motion.

**P1 — Telegram login:** Function ACTIVE, но секреты `TELEGRAM_BOT_TOKEN`, allowed origin, реальная подпись `initData` и logout/expiry не подтверждены end-to-end. `verify_jwt=false` для Edge Function допустим только при строгой собственной проверке.

**P1 — SECURITY DEFINER:** Supabase security advisors сообщили о публичных `veto_chart_paper_observer` и `veto_chart_paper_public_runs` и authenticated `veto_chart_paper_control` / `veto_chart_paper_dashboard`. SQL preview показывает, что публичные read RPC выбирают только `public_observer`-записи; private RPC используют `auth.uid()` и owner filter. Это оправдывает отдельный аудит полного JSON-представления, но само по себе не доказывает уязвимость. Права БД не изменены.

**P2 — Performance/browser polish:** lighthouse/CLS/FPS/interactions реальные измерения на Android не получены; тестировать анимацию, клавиатуру, touch, charts, OTP paste, отказы сети и ожидание повторного email.

## D. Не изменено намеренно
- Институциональная база VETO Intelligence.
- Реальные свечи/передача данных Hyperliquid, аналитические алгоритмы и paper trading.
- RLS grants, auth users, сервисные секреты.
- Production deployment, пользовательские счета и тарифные права.

## E. Принцип релиза
**Не выпускать публичную регистрацию** по одному UI-скриншоту. Не считать SMTP/бота/CI пройденными без реального end-to-end результата. Готовый публичный график и тестовая регистрация должны быть явно разделены.
