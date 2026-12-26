# P3 — Перевірки перед стартом (read-only аудит)

**Пріоритет:** P3 (можна запускати паралельно з P0; фінальний прогін — після P0–P2)
**Залежності:** для задач 1–3 коду не змінює; задача 4 (повторна перевірка) виконується після P0–P2
**Репо:** `C:\Users\User\Desktop\Zooprofi\Zooprofi`

## Мета

Зняти всі невідомості перед стартом і після релізу: чи коректно бекенд/платежі працюють без обовʼязкового email, як увімкнути Apple/Google Pay, які реальні Core Web Vitals і що ламається на справжніх мобільних браузерах.

**Правило:** цей агент не змінює код застосунку (ніяких правок у `src/`, `next.config.ts`, `package.json`). Єдиний дозволений запис — звіт `docs/agents/p3-preflight-report.md` (за бажанням, можна обмежитись відповіддю в чаті) і тимчасові скріншоти/артефакти в `%TEMP%` (не в репо). Якщо знайдено проблему — опиши її як follow-up з посиланням на файл/рядок, не виправляй.

## Інструменти

- **Playwright** (MCP або CLI): Chromium (Pixel 7 / 360×800) і WebKit (iPhone 13/14 / 390×844). Використай для скріншотів, перевірки overflow/тач-таргетів, офлайн-режиму.
- **MCP Supabase** (підключений глобально, project_ref `ddddzrqoffmnpdltcrkr`): read-only SQL для перевірки схеми `orders`, обмежень, RPC.
- **Vercel** (плагін/MCP): статус деплою, `get_runtime_errors`/`get_runtime_logs` для продакшн-помилок.
- **opencode-vision**: візуальна оцінка скріншотів.
- **PageSpeed Insights API** (`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=…&strategy=mobile&category=performance` — без ключа має працювати з обмеженнями) або `npx lighthouse <url> --only-categories=performance --form-factor=mobile --screenEmulation.mobile=true --output=json`. Якщо інструмент недоступний — не вигадуй цифри, напиши «не перевірено».
- Точні назви MCP-інструментів подивись у списку доступних інструментів; якщо Playwright MCP не підключений — повідом користувача і не намагайся ставити глобальні пакети без потреби.

## Задачі

### 1. Замовлення без email
Перевір статично (читання коду) і через MCP/Playwright:
- [ ] `src/app/api/orders/route.ts`: порожній/відсутній email приймається? Знайди всі місця, де `email` береться/валідується (`rawAddress.email`, `shippingAddress.email`, `customer_email: email || null`).
- [ ] `src/lib/payment/wayforpay.ts` + `src/lib/payment/provider.ts`: `customerEmail` має fallback (`orders@zooprofi.ua`?) — перевір, що порожній email не ламає створення платежу.
- [ ] Сповіщення/шаблони: `src/lib/notifications/templates.ts`, `src/lib/notifications/dispatcher.ts`, `src/lib/telegram/*` — чи не падають/не друкують «null»/порожнє, якщо email немає.
- [ ] Supabase MCP (read-only): `information_schema.columns` для `public.orders` — чи `customer_email` nullable, чи немає NOT NULL/CHECK/унікальних обмежень, що вимагають email; RPC `decrement_product_stock_atomic`, `restore_product_stock_atomic`, `search_products` — існують і доступні.
- [ ] Верифікація маски телефону: перевір, як `normalizePhoneE164` (`src/lib/telegram/phone.ts`) обробляє формат `+38 050 123 45 67`.
- [ ] Підсумок: вердикт `OK` / `потрібна правка` + конкретні рядки.

### 2. Apple Pay / Google Pay у WayForPay
- [ ] Прочитай `src/lib/payment/wayforpay.ts`: які поля йдуть у підпис/запит, чи передається `paymentSystems`/`methods` (залежить від реалізації). Зафіксуй, що зараз увімкнено.
- [ ] Перевір документацію WayForPay (webfetch, офіційні docs) щодо Apple Pay/Google Pay на сторінці оплати: чи достатньо ввімкнути методи в кабінеті мерчанта, чи потрібен файл верифікації домену (Apple Pay domain association) / окремі поля. Не здогадуйся — посилайся на джерело.
- [ ] Верифікація домену: перевір, чи є в `public/.well-known/` потрібний файл (зараз його не бачив) і чи потрібен він для WayForPay. Якщо потрібен — опиши follow-up.
- [ ] Перевір, що на етапі кошика не треба окремої інтеграції: оплата онлайн обирається в чекауті й веде на сторінку WayForPay. Зафіксуй, чи справді в чекауті опція «Карткою онлайн» активна лише коли `isWayForPayConfigured()` (перевір env-ключі в Vercel без виводу значень — лише наявність/назви змінних).
- [ ] Підсумок: що вже працює, що ввімкнути в кабінеті WayForPay, які зміни коду потрібні (якщо є).

### 3. Core Web Vitals: базові цифри
- [ ] PageSpeed Insights / Lighthouse (mobile) для продакшн-URL (перевір домен із `NEXT_PUBLIC_SITE_URL` або `https://zooprofi.ua`): головна `/`, картка товару (візьми slug із sitemap `src/app/sitemap.ts` або `/sitemap.xml`), `/cart` (порожній кошик — теж показник статичної сторінки), `/search`.
- [ ] Запиши таблицею: URL, LCP, INP/TBT, CLS, Performance score, розмір JS/CSS. Познач дату/режим (mobile).
- [ ] Окремо перевір у Playwright (Chromium, mobile viewport, throttle не потрібен): чи немає зсувів контенту після завантаження (візуально — порівняння скріншотів до/після `networkidle`), чи не стрибає шапка при появі бейджа кошика.
- [ ] Відзнач, які проблеми вже відомі з аудиту (hero preload + картки priority, AVIF), щоб після P2 перевірити повторно.

### 4. Справжні мобільні браузери та фінальна перевірка (після P0–P2)
- [ ] Перевір у Playwright **WebKit** (симуляція iPhone) і **Chromium** (Pixel): `/`, `/search`, `/products/<slug>`, `/cart` з товаром, `/checkout`, відкритий drawer фільтрів, відкрите меню категорій, галерея із зумом.
- [ ] Overflow на 320px: `document.documentElement.scrollWidth <= window.innerWidth` на всіх сторінках вище + `/promotions`, `/categories/<slug>`, `/wishlist`.
- [ ] Аудит тач-таргетів: збери всі `a, button, input, select, [role="button"], summary` з видимим bounding box і виведи ті, що менші за 44×44px (окрім інлайн-лінків у тексті — їх познач окремо). Приклади проблемних місць із аудиту: `cart-client.tsx`, `checkout-form.tsx`, `wishlist-button.tsx`, іконки шапки.
- [ ] Перевір safe-area: скріншоти з iPhone-подібним viewport; переконайся, що нижні панелі не перекривають контент/футер, а `viewport-fit=cover` і `theme-color` присутні в `<head>`.
- [ ] PWA: `/manifest.webmanifest` 200, іконки 192/512 доступні, SW реєструється в production-збірці; офлайн-режим (`context.setOffline(true)` після прогріву) показує фолбек, а не браузерну помилку.
- [ ] Перевір, що `npm run lint`, `npm run build` і тести проходять на поточному HEAD.
- [ ] Vercel MCP (якщо є доступ до проєкту): після деплою — `get_runtime_errors` / `get_runtime_logs` за останні 24 год; перевір, що немає нових 5xx/клієнтських помилок на `/checkout`, `/api/orders`, `/api/search/suggest`.
- [ ] Повтори PageSpeed для `/` і картки товару, порівняй із базою (задача 3).

### 5. Повний цикл замовлення
- [ ] **Без створення реального замовлення:** Playwright перехоплює `POST /api/orders`, проходить форму (гість, без email, без реєстрації), перевіряє payload `shipping_address` (імʼя, телефон у форматі E164, місто, відділення, `payment_method`), редірект на сторінку замовлення після mock-відповіді.
- [ ] Реальне тестове замовлення в прод-БД — лише за явним дозволом користувача; якщо дозволу немає, познач «не перевірено в проді» і вкажи ризик (шлях `api/orders` → БД → Telegram/WayForPay перевірений лише статично).
- [ ] Перевір гостьовий сценарій `COD` і `online_wayforpay` (mock): для онлайн-оплати переконайся, що при порожньому email використовується fallback.

## Формат звіту

1. Таблиця вердиктів: задача → `OK` / `потрібна дія` / `не перевірено (причина)`.
2. Для кожної «потрібна дія»: файл/рядок, суть, мінімальна рекомендація (P0/P1/P2/P3).
3. Таблиця Core Web Vitals (URL, LCP, INP/TBT, CLS, score, дата).
4. Список скріншотів/артефактів (шляхи в `%TEMP%`).
5. Що саме не вдалося перевірити і чому (немає MCP, немає доступу, потрібен реальний пристрій тощо).

## Definition of Done

- Жодного файлу застосунку не змінено (перевір `git status`).
- Є конкретні відповіді на 3 питання: (а) чи можна прибрати обовʼязковий email без правок бекенду, (б) що зробити для Apple/Google Pay, (в) які базові CWV і що змінилось після P0–P2.
- Усі твердження підкріплені посиланням на файл або виміром; невідоме позначене як невідоме.
