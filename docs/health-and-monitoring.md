# Health-чеки та моніторинг Zooprofi

Документ описує `/api/health`, smoke-скрипт `npm run check:api` і налаштований моніторинг продакшену (`https://zooprofi.pp.ua`).

## 1. `GET /api/health`

Ендпоінт публічний (виключений з Clerk у `src/proxy.ts`), нічого не змінює, повертає `Cache-Control: no-store`.

**Звичайний режим (без авторизації):**

```http
GET https://zooprofi.pp.ua/api/health
```

```json
{ "status": "ok", "time": "2026-12-28T11:53:56.068Z", "checks": { "db": "ok" } }
```

| Поле / стан | Значення |
|---|---|
| HTTP `200`, `status: "ok"` | Обовʼязкові env задані, БД відповідає |
| HTTP `503`, `status: "error"` | БД недоступна (таймаут 3 с) або немає обовʼязкового env |
| `checks.db` | `"ok"` або `"down"` |

Секрети й значення env у публічну відповідь не потрапляють.

**Детальний режим (тільки з секретом):**

```http
GET https://zooprofi.pp.ua/api/health
Authorization: Bearer <CRON_SECRET>
```

Додатково повертає `version`, `env`, `region`, `checks.db.latencyMs`, `checks.env` (`missingRequired`, `missingOptional`, `warnings` — лише назви змінних, не значення) і `checks.wayforpay` (`configured` / `disabled`).

- Без `CRON_SECRET` у Vercel детальний режим недоступний (публічна відповідь працює як зазвичай).
- Якщо `NEXT_PUBLIC_SITE_URL` не заданий або не `https://`, у `warnings` буде попередження: від нього залежать `returnUrl` / `webhookUrl` платежів.
- Якщо заданий лише один із `WAYFORPAY_MERCHANT_ACCOUNT` / `WAYFORPAY_SECRET_KEY`, буде попередження про half-configured WayForPay.

**Обовʼязкові env:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

**Бажані env:** `NEXT_PUBLIC_SITE_URL=https://zooprofi.pp.ua`, `CRON_SECRET`, `WAYFORPAY_MERCHANT_ACCOUNT`, `WAYFORPAY_SECRET_KEY`, `TELEGRAM_*`, `GOOGLE_PLACES_API_KEY`.

Приклад перевірки детального режиму (підставте значення з Vercel → Settings → Environment Variables, не зберігайте його в репозиторії):

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" https://zooprofi.pp.ua/api/health
```

Health перевіряє лише БД та env. Зовнішні сервіси (WayForPay, Telegram, SMTP, Google) навмисно не пінгуються, щоб їхні збої не давали фальшивий 503 у моніторингу доступності сайту.

## 2. Smoke-скрипт `npm run check:api`

```bash
npm run check:api                      # https://zooprofi.pp.ua
npm run check:api -- http://localhost:3000
npm run check:api -- https://zooprofi.pp.ua --json
CHECK_BASE_URL=http://localhost:3100 node scripts/check-api.mjs
```

Скрипт **read-only**: лише GET і POST із неповними/некоректними даними, які мусять бути відхилені. Нічого не створює в БД, не потребує секретів. Код виходу `0` — усі перевірки пройдено, `1` — є FAIL.

Що перевіряється (18 пунктів):

- головна сторінка: `200`, `text/html`, заголовки `x-content-type-options`, `referrer-policy`, `strict-transport-security`, `permissions-policy`;
- `/checkout`: `X-Frame-Options: DENY` (або CSP `frame-ancestors`);
- `robots.txt` закриває `/api/`, `sitemap.xml` валідний;
- `GET /api/health` → `200`, `status: "ok"`;
- `GET /api/search/suggest?q=корм`, `GET /api/wishlist-products?ids=1`, `POST /api/cart/validate` → `200` з очікуваними полями;
- `POST /api/cart/validate` з битим JSON → `400`, порожній `POST /api/promos/validate` → `400`, порожній `POST /api/orders` → `400`;
- захист без авторизації: `GET /api/addresses` → `401`, `GET /api/cron/notifications` → `401`, `POST /api/admin/imports/parse` → `401`;
- WayForPay webhook: непідписаний POST → `401`, GET → `405`;
- `GET /api/sync/cart` без auth → `200` і `authenticated: false`;
- невідомий API-роут → `404`.

Після деплою змін у проді обовʼязково прогнати `npm run check:api` ще до пушу наступної задачі.

## 3. Що вже налаштовано: GitHub Actions монітор

Файл: `.github/workflows/health-monitor.yml`.

- Запускається за розписом **кожні 15 хвилин** (`*/15 * * * *`) і вручну з GitHub → Actions → **API health monitor** → Run workflow.
- Виконує `node scripts/check-api.mjs https://zooprofi.pp.ua --json` на `ubuntu-latest`.
- Якщо є FAIL: створює відкритий issue `[monitor] API health check failed` з переліком проблемних перевірок і посиланням на лог запуску (повторні запуски не спамлять новими issue), а сам job падає — GitHub надсилає email про failed workflow (якщо увімкнені сповіщення).
- Коли API знову здоровий: коментує issue «API знову в нормі» і закриває його.

Обмеження: розклад GitHub Actions може затримуватись на 5–15 хвилин; scheduled workflows вимикаються після 60 днів без активності в репозиторії (достатньо будь-якого коміту/PR).

### Telegram-алерти для GitHub-монітора (опційно)

Щоб отримувати миттєве повідомлення в Telegram про FAIL:

1. GitHub → репозиторій → Settings → Secrets and variables → Actions → New repository secret.
2. Додайте `TELEGRAM_BOT_TOKEN` — токен бота (той самий, що в Vercel).
3. Додайте `TELEGRAM_CHAT_ID` — ваш chat ID (або ID чату адмінів).
4. Перевірте: Actions → API health monitor → Run workflow.

Якщо секретів немає — крок просто нічого не робить, монітор працює через issue + email.

## 4. Зовнішній uptime-монітор (рекомендовано для швидких алертів)

GitHub Actions — безкоштовний резервний шар. Для швидкого алерту (1–5 хв) і історії доступності підключіть безкоштовний uptime-сервіс (Better Stack / UptimeRobot / Healthchecks).

1. Зареєструйтесь на сервісі.
2. Створіть HTTP-монітор:
   - URL: `https://zooprofi.pp.ua/api/health`
   - метод: `GET`
   - очікуваний статус: `200`
   - інтервал: 1–5 хв (на безкоштовному тарифі зазвичай 3–5 хв)
   - регіон: Europe, якщо доступно.
3. Додайте перевірку вмісту (keyword): `"status":"ok"` — щоб ловити випадок, коли проксі/сторінка віддає `200` без здорового JSON.
4. Канал алертів: email + Telegram (у Better Stack можна підключити Telegram-ботів напряму або через вебхук у вашого бота).
5. Перевірте алерт: тимчасово вимкніть БД або вкажіть тестовий URL, дочекайтесь повідомлення, поверніть назад.

Що означає алерт:

- `503` / `status != ok` → проблема з БД Supabase або відсутній обовʼязковий env на Vercel; відкрийте детальний `/api/health` з `CRON_SECRET` (регіон, `checks.db`, `missingRequired`, `warnings`).
- `timeout` / `5xx` від Vercel → проблема деплою/платформи; перевірте Vercel → Deployments → Logs.
- `404` → health-роут не задеплоєний (перевірте останній деплой).

Публічний health не містить чутливих даних, тому його можна безпечно віддавати зовнішньому монітору.

## 5. Деплой і перевірка після змін

```bash
npm run test:health
npm run build
git push origin main          # GitHub-інтеграція Vercel автоматично деплоїть main
npm run check:api             # після завершення деплою
```

Якщо потрібно задеплоїти вручну:

```bash
npx vercel --prod
```

Перевірка після деплою:

1. `curl -i https://zooprofi.pp.ua/api/health` → `200`, `cache-control: no-store`, без `x-powered-by`.
2. `npm run check:api` → `18/18 passed`.
3. Actions → API health monitor → Run workflow → зелений.
4. За бажанням: детальний `/api/health` з `Authorization: Bearer <CRON_SECRET>`.

## 6. Ротація `CRON_SECRET`

1. Згенеруйте новий секрет (наприклад `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`).
2. Vercel → Project → Settings → Environment Variables → `CRON_SECRET` → Edit (Production), збережіть.
3. Redeploy продакшену (env застосовується після нового деплою).
4. Оновіть локальні `.env` / зовнішні виклики; не комітьте секрет.

## 7. Відомі обмеження

- Перевірка БД — `count` по `products` з таймаутом 3 с; вона не перевіряє кожну таблицю/RPC.
- Rate limit у коді — in-memory на інстанс Vercel (`src/lib/rate-limit.ts`), не спільний між інстансами; для захисту від розподіленого флуду потрібен Upstash Redis / Vercel Firewall.
- `check-api.mjs` — smoke-тест, а не повний E2E: не створює замовлень і не перевіряє оплату.
