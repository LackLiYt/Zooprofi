# P3 preflight — звіт

**Дата базової частини:** 2026-12-26
**Статус:** базова частина (задачі 1–3) і фінальна перевірка (задачі 4–5) виконані на локальній production-збірці; деплою не було.

> Примітка: продакшн-домен проєкту в Vercel — **`https://zooprofi.pp.ua`** (`zooprofi.ua` з цього середовища недоступний: connect timeout). Усі перевірки нижче — для `zooprofi.pp.ua`.

## 1. Замовлення без email — `OK` (правок бекенду не потрібно)

| Перевірка | Результат | Доказ |
|---|---|---|
| API приймає порожній/відсутній email | OK | `src/app/api/orders/route.ts:79` — `email` береться як `''`, якщо рядка немає; валідації формату/обовʼязковості email немає (перевіряються лише `fullName` і `normalizedPhone`, рядки 83–88) |
| `shipping_address.email` | OK | `route.ts:99,116` — пишеться `email` (може бути `''`) |
| `customer_email` у БД | OK | `route.ts:288` — `email \|\| null`; Supabase MCP: `public.orders.customer_email` — `text`, `is_nullable = YES`, default `null`; CHECK/UNIQUE на email відсутні (лише `orders_total_check`, `orders_delivery_fee_nonneg`, `orders_payment_method_chk`) |
| RPC залишків | OK | Supabase MCP: `decrement_product_stock_atomic(bigint, integer)` і `restore_product_stock_atomic(bigint, integer)` існують; `anon`/`authenticated` не мають EXECUTE (очікувано — викликаються з `createAdminClient()` у `route.ts:243,233` під service role) |
| WayForPay `customerEmail` | OK | `route.ts:351` — `customerEmail: email \|\| user?.email \|\| 'orders@zooprofi.ua'`; fallback гарантує непорожній `clientEmail` у `src/lib/payment/wayforpay.ts:119` |
| Сповіщення/шаблони | OK | `src/lib/notifications/templates.ts` — `escapeHtml(null)` → `''`; `formatAdminNewOrderMessage` email не виводить узагалі; `formatOrderCreatedCustomerMessage` використовує лише `shipping_address`, `items`, `total`; `dispatcher.ts:209-218` передає payload як є (`customer_email: null` не падає) |
| Telegram-бот (`handler.ts`) | OK | `customer_email` лише вибирається в `select` (рядки 175, 298), у текст повідомлень не підставляється |
| Телефон `+38 050 123 45 67` | OK | `normalizePhoneE164('+38 050 123 45 67') === '+380501234567'` (перевірено `npx tsx -e`; кейси `0501234567`, `380501234567`, `+38 (050) 123-45-67` — усі → `+380501234567`) |
| `search_products` RPC | OK | Supabase MCP: `search_products(text,text,text,text,boolean,integer,integer)`, EXECUTE для `anon`/`authenticated` = true |

**Вердикт:** обовʼязковий email можна прибрати в UI без змін бекенду/БД. Єдине обмеження: для гостя без email лист-підтвердження не надсилається (його й так немає — сповіщення лише Telegram), а для онлайн-оплати WayForPay отримає службовий `orders@zooprofi.ua`.

## 2. Apple Pay / Google Pay у WayForPay — `OK` для hosted-сторінки (код не потрібен)

- `src/lib/payment/wayforpay.ts:106-124`: запит `CREATE_INVOICE` передає `merchantAccount`, `merchantDomainName`, `orderReference`, `orderDate`, `amount`, `currency`, `productName/Count/Price`, `clientEmail`, `clientPhone`, `returnUrl`, `serviceUrl`, `language: 'UA'`. Поля `paymentSystems`/`methods` не передаються (для `CREATE_INVOICE` вони не потрібні — методи обираються на платіжній сторінці WayForPay).
- Офіційна довідка WayForPay ([Apple Pay](https://help.wayforpay.com/uk/apple-pay), [Google Pay](https://help.wayforpay.com/google-pay)):
  - Підключення **через сторінку WayForPay** не потребує додаткових інтеграцій: кнопки Apple Pay / Google Pay показуються на платіжній сторінці автоматично; методи керуються в особистому кабінеті → «Платіжні методи». Окрема угода/сертифікати для цього не потрібні.
  - Пряма інтеграція Apple Pay API (свій `ApplePaySession`, Apple Developer Merchant ID, сертифікат через support@wayforpay.com, підтвердження домену) або Google Pay API (`CHARGE` з `paymentData`) — це окремий проєкт; у нас її немає і для поточної схеми `CREATE_INVOICE` → `invoiceUrl` вона не потрібна.
  - Файл `/.well-known/apple-developer-merchantid-domain-association` потрібен лише для прямої інтеграції Apple Pay (Apple Developer docs). У `public/.well-known/` його немає — і не потрібно.
- `src/app/checkout/page.tsx:45` передає `onlinePaymentEnabled={isWayForPayConfigured()}`; кнопка «Карткою онлайн» у `checkout-form.tsx:810-837` `disabled={!onlinePaymentEnabled}` і підписана «Visa, Mastercard, Apple / Google Pay». Vercel MCP (`filter_project_envs`, лише назви/типи): `WAYFORPAY_MERCHANT_ACCOUNT` і `WAYFORPAY_SECRET_KEY` присутні для `production` і `preview` (тип `sensitive`). `NEXT_PUBLIC_SITE_URL` також присутній (`production`,`preview`).
- **Що зробити:** у кабінеті WayForPay переконатися, що в «Платіжні методи» увімкнені Apple Pay і Google Pay (і що домен `zooprofi.pp.ua` / `zooprofi.ua` доданий як домен магазину). Змін коду не потрібно.
- **Не перевірено:** фактичний вивід кнопок Apple/Google Pay на платіжній сторінці (потрібне реальне замовлення з `online_wayforpay` і вхід у кабінет WayForPay; заборонено без дозволу користувача).

## 3. Core Web Vitals (mobile, baseline до P1/P2)

**PageSpeed Insights API:** недоступний — `429 Quota exceeded ... Queries per day` (анонімна квота вичерпана).
**Lighthouse CLI:** `13.9.1` (з npx cache), Chromium 1259 headless, `--form-factor=mobile --screenEmulation.mobile=true --only-categories=performance`.

| URL | Performance | LCP | TBT (proxy для INP) | CLS | FCP | Speed Index | JS / CSS (transfer) | Дата (UTC) |
|---|---|---|---|---|---|---|---|---|
| `/` | 84 | 2.6 s | 380 ms | 0 | 2.4 s | 3.0 s | 257 / 19 KiB | 2026-12-26 16:22 |
| `/products/acana-heritage-adult-large-17kg` | 79 | 3.6 s | 300 ms | 0 | 2.6 s | 3.9 s | 271 / 19 KiB | 2026-12-26 16:21 |
| `/cart` | 80 | 3.3 s | 360 ms | 0 | 2.3 s | 3.2 s | 272 / 19 KiB | 2026-12-26 16:22 |
| `/search` | 84 | 3.0 s | 300 ms | 0 | 2.4 s | 3.9 s | 276 / 19 KiB | 2026-12-26 16:21 |

Усі сторінки: `total-byte-weight` 491–586 KiB, `unused-javascript` ~46 KiB. Заміри — одиничний лабораторний прогін Lighthouse mobile (не польові дані CrUX); TBT тут як проксі для INP (INP у Lighthouse не вимірюється).

**Відомі проблеми з аудиту, які мають піти після P2:**
- `src/app/page.tsx`: hero має `preload` + `fetchPriority="high"`, але 3 картки товарів нижче теж отримують `priority` → конкуренція за LCP/трафік.
- `next.config.ts`: немає `images.formats: ['image/avif','image/webp']` → зображення не віддаються в AVIF.
- Контекст кошика може перестворювати функції на кожен рендер → зайві ререндери/INP у кошику/чекауті.

**CLS/шапка:** базовий Playwright-прогін і порівняння скріншотів — у задачі 4 (після P0–P2).

## 4. Фінальна перевірка після P0–P2 — `OK локально` (деплой і прод-перемір — `не виконано`)

Усі перевірки — на `npm run build && npm run start` (`http://localhost:3000`), скрипти в `%TEMP%\opencode\p1\verify.cjs` і `%TEMP%\opencode\p3\{final,webkit}.cjs`.

| Пункт | Результат | Доказ |
|---|---|---|
| Chromium (360×800, 390×844, 320×800, 1280×800) | 115/115 | `p1/verify.cjs`, `p1/results.json` |
| WebKit (iPhone-подібний 390×844, DPR 3) | 23/23, 0 page errors | `p3/webkit.cjs`, `p3/webkit-results.json`: `/`, `/search`, товар, `/cart`, `/checkout`, drawer фільтрів, меню категорій, зум галереї, маска телефону, manifest/theme-color/SW |
| Overflow на 320px | OK на всіх 8 сторінках | `p3/final.cjs`: `scrollWidth = innerWidth = 320` для `/`, `/search`, `/products/hills-science-plan-adult-large-14kg`, `/cart` (3 товари), `/checkout`, `/promotions`, `/categories/sobakam`, `/wishlist` |
| Аудит тач-таргетів (360×800) | частково | Нові/змінені контроли ≥44px (нижня панель 63px, опції підказок 56px, рядки фільтрів 48px, кнопки фільтрів/зуму). Поза P0–P2 лишились дрібні цілі: інлайн-лінки футера/категорій (24–40px), іконки соцмереж 40×40, кнопки «Всі акції →»/«Усі товари →» 24px, хлібні крихти на `/categories/sobakam` 38px. Це не регресія P1/P2 — кандидат на окремий follow-up |
| Safe-area / viewport | OK (емуляція) | `viewport-fit=cover`, `theme-color=#F7A823`, `apple-touch-icon`; нижня панель 64px + `pb-[env(safe-area-inset-bottom)]`; sticky-панелі товару/кошика рівно над панеллю (barBottom 736 = navTop 736 на 360 і 320); реальний виріз iPhone не перевірявся |
| PWA | OK | `/manifest.webmanifest` 200 (`application/manifest+json`), `short_name=Zooprofi`, `display=standalone`, `theme_color=#F7A823`, `start_url=/`, `lang=uk`, 3 іконки (є maskable); SW `activated` у Chromium і WebKit; після `context.setOffline(true)` навігація показує `offline.html` («Немає з’єднання») |
| Lint / tsc / build / тести | OK | `npm run lint` без помилок; `npx tsc --noEmit` без помилок; `npm run build` успішно; `test:phone` 3/3, `test:cart` 4/4, `test:imports` 13/13, `test:telegram` 10/10, `test:notifications` 9/9, `test:support` 5/5 |
| Vercel runtime errors (прод) | не перевірено після змін | Депою не було; старі логи нічого не скажуть про новий код. Після деплою — `get_runtime_errors` за 24 год на `/checkout`, `/api/orders`, `/api/search/suggest` |
| Повторний Lighthouse mobile | лише локально, не порівнюване з базою | Див. таблицю нижче |

### Lighthouse mobile після P1/P2 (локальна production-збірка, `localhost:3000`)

| URL | Performance | LCP | TBT | CLS | FCP | SI |
|---|---|---|---|---|---|---|
| `/` | 81 | 4.3 s | 10 ms | 0 | 2.7 s | 2.7 s |
| `/products/acana-heritage-adult-large-17kg` | 81 | 4.4 s | 20 ms | 0 | 2.7 s | 2.7 s |
| `/cart` | 84 | 3.9 s | 20 ms | 0 | 2.7 s | 2.7 s |
| `/search` | 82 | 4.1 s | 40 ms | 0 | 2.8 s | 2.8 s |

**Як читати:** база (розділ 3) — прод `https://zooprofi.pp.ua`; ці цифри — локальний сервер (інший TTFB, без CDN/кешу). Різницю в TBT (300–380 ms → 10–40 ms) не можна записувати в заслуги P1/P2 без деплою і повторного прогону на проді. CLS = 0 на всіх сторінках.

**Знайдено ризик (follow-up, не блокер):** у локальному mobile Lighthouse LCP-елемент на `/`, `/cart`, `/search` — зображення першої картки товару (`article.group ... img.object-cover`), а не hero. Після P2 task 1 картки стали `lazy` без `priority`/`fetchpriority`, тому Lighthouse радить `fetchpriority=high` і не-lazy для LCP-картинки. На картці товару LCP — головне фото галереї: воно eager, але без `fetchpriority="high"`. Це прямий наслідок вимоги «лише hero preload»; рекомендація: або зробити hero LCP-елементом на мобільному (більший блок/текст), або повернути `priority`/`fetchPriority="high"` першому видимому фото товару/галереї.

**Зсуви/шапка:** висота `<header>` не змінюється при появі бейджа кошика (перевірено `p3/final.cjs`); CLS = 0 у Lighthouse на всіх 4 сторінках.

## 5. Повний цикл замовлення — `OK (mock)`; реальний прод — `не перевірено`

Playwright перехоплював `POST /api/orders` (реальне замовлення в БД не створювалось), `GET /orders/mock-order-999` і `https://pay.example.test/**` — mock-відповіді. Форма: гість, без email, без реєстрації; імʼя `Іван Петренко`, телефон `0501234567` → маска `+38 050 123 45 67`, місто `Київ` (combobox), відділення Нової пошти перше зі списку.

| Сценарій | Результат | Payload / редірект |
|---|---|---|
| `cod` («При отриманні») | OK | `payment_method: "cod"`, `payment_provider: null`, `shipping_address`: `full_name: "Іван Петренко"`, `phone: "+380501234567"`, `email: ""`, `delivery_method: "nova_poshta"`, `city: "Київ"`, `np_branch: "№1 — пр-т Берестейський, 12"`; редірект на `/orders/mock-order-999` (не `/cart`) |
| `online_wayforpay` («Карткою онлайн») | OK | Опція активна локально (`.env` містить `WAYFORPAY_MERCHANT_ACCOUNT`/`WAYFORPAY_SECRET_KEY`); `payment_method: "online_wayforpay"`, `payment_provider: "wayforpay"`, `email: ""`, `phone: "+380501234567"`; редірект на `paymentUrl` з mock-відповіді (`https://pay.example.test/invoice/123`) |
| Fallback email для WayForPay | статично OK | `src/app/api/orders/route.ts:351`: `customerEmail: email \|\| user?.email \|\| 'orders@zooprofi.ua'` — при порожньому email і без юзера піде службовий `orders@zooprofi.ua`; `src/lib/payment/wayforpay.ts:119` гарантує непорожній `clientEmail` |
| Реальне замовлення в прод-БД | не перевірено | Потрібен явний дозвіл користувача. Ризик: шлях `api/orders` → БД (списання залишків) → Telegram → WayForPay перевірений статично і на mock-редіректі, але не end-to-end у проді |

**Вердикт:** UI-частина і контракт payload для обох способів оплати без email коректні; після деплою варто зробити одне реальне тестове замовлення (COD) за дозволом.

## Що не вдалося перевірити

- PageSpeed Insights API — квота 429; замінено локальним Lighthouse (результати вище/нижче).
- Домен `zooprofi.ua` недоступний із цього середовища (connect timeout); перевірено `zooprofi.pp.ua`.
- Реальне замовлення в прод-БД і реальна сторінка WayForPay — свідомо не виконувались (потрібен явний дозвіл).
- `search_products` RPC не має typo tolerance (fuzzy-пошуку); у P1 додано лише підказки `/api/search/suggest` на базі того ж пошуку, евристику «можливо, ви мали на увазі» не додавали.
- WebKit перевірено на емульованому iPhone viewport (390×844, DPR 3) у headless WebKit 27.2, не на фізичному пристрої; safe-area-inset у емуляції = 0.
- Голосовий пошук (Web Speech API) у headless Chromium/WebKit недоступний — кнопка мікрофона не рендерилась, реальний голосовий ввід не перевірявся.
- Встановлення PWA на реальний iOS/Android і офлайн на фізичному телефоні не перевірялись.
- Повторний Lighthouse на проді після P1/P2 не виконувався (деплою не було); локальні цифри не порівнювані з прод-базою напряму.
- Vercel runtime errors/logs після деплою не перевірялись (деплою не було).
