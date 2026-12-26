# P2 — Швидкість, візуальне полірування, дрібниці

**Пріоритет:** P2 (після P0 і P1)
**Залежності:** P0 і P1 завершені (усі три агенти редагують `checkout-form.tsx` по черзі)
**Репо:** `C:\Users\User\Desktop\Zooprofi\Zooprofi` (Next.js 16.2.10, React 19, Tailwind v4, base-ui, Supabase)

## Мета

Зменшити зайвий трафік і роботу на мобільних, прибрати візуальні дрібні огріхи на вузьких екранах, довести автозаповнення чекаута до браузерних стандартів.

## Перед початком

1. Прочитай `AGENTS.md`; Next.js 16 — звіряйся з `node_modules/next/dist/docs/` перед змінами конфігурації.
2. Прочитай `src/app/page.tsx`, `src/components/product-card.tsx`, `src/components/product-carousel.tsx`, `src/components/cart-client.tsx`, `src/app/checkout/checkout-form.tsx`, `src/app/layout.tsx`, `next.config.ts`, `src/context/cart.tsx`, `src/components/product-card-skeleton.tsx`, `src/app/search/page.tsx`, `src/app/categories/[slug]/page.tsx`.
3. Не додавай залежностей. Не чіпай адмінку.

## Задачі

### 1. LCP: один головний preload на головній
Файл: `src/app/page.tsx`, за потреби `src/components/product-card.tsx`.
- [ ] Прибери `priority`/`preload`/`fetchPriority="high"` у карток товарів на головній (`<ProductCard ... priority={i < 3} />`) — hero-зображення вже має `preload` і `fetchPriority="high"`. Перевір, чи `priority` ще десь передається (`grep "priority"` по `src/`) і прибери зайве або залиш пропс, якщо він десь реально потрібен для першого екрана іншої сторінки.
- [ ] Переконайся, що hero на мобільному не тягне зайве велике зображення: `sizes` має бути адекватним (`(max-width: 767px) 42vw`), `width/height` лишити.
- [ ] Не змінюй візуал.

### 2. AVIF + WebP
Файл: `next.config.ts`.
- [ ] У `images` додай `formats: ["image/avif", "image/webp"]` (перевір, що Next 16 це підтримує). Переконайся, що `remotePatterns`/`sharp` не ламаються, `npm run build` проходить.
- [ ] Перевір у Playwright/DevTools, що для фото товару (Supabase Storage) віддається `image/avif` або `image/webp` (заголовок `content-type` у відповіді `/_next/image?...`), для AVIF — браузер Chromium.

### 3. Менше ререндерів у кошику/чекауті
Файли: `src/context/cart.tsx`, `src/components/cart-client.tsx`, `src/app/checkout/checkout-form.tsx`.
- [ ] Подивись, чи стабільні функції контексту (`addItem`, `updateQty`, `removeItem`, `syncItems`, `clearCart`, ...) — обгорни в `useCallback`, значення контексту — в `useMemo`, якщо зараз воно перестворюється на кожен рендер. Це найдешевший виграш для INP.
- [ ] Ефекти валідації кошика/чекаута не повинні запускати повторний fetch, якщо `itemsKey` не змінився (зараз `validationKeyRef` є — перевір, що залежності ефекту не викликають його зайвий раз через нестабільні функції).
- [ ] Не змінюй бізнес-логіку валідації цін/залишків/промокодів і не ламай тести `npm run test:cart`.
- [ ] Якщо суттєвого виграшу без ризику немає — нічого не змінюй і зафіксуй це у звіті (краще нічого, ніж рефакторинг заради рефакторингу).

### 4. Мінімальний розмір шрифту 12px у магазині
- [ ] Заміни `text-[10px]` і `text-[11px]` на `text-xs` (12px) у вітрині: `src/app/layout.tsx` (немає?), `src/components/cart-client.tsx`, `src/app/checkout/checkout-form.tsx`, `src/components/product-card.tsx`, `src/components/product-card-skeleton.tsx`, `src/app/search/page.tsx`, `src/app/categories/[slug]/page.tsx`, `src/components/product-reviews.tsx`, `src/components/review-card.tsx`, `src/components/mobile-category-menu.tsx`, `src/components/user-nav.tsx`, `src/components/cart-button.tsx`, `src/components/account-nav.tsx`, `src/app/account/layout.tsx`. Знайди всі через `grep -rn "text-\[1[01]px\]" src/` і виключи `src/app/admin`, `src/app/zooprofiadmin`, `src/components/admin` (адмінку не чіпаємо).
- [ ] Перевір, що бейджі не розповзаються: бейдж кошика в шапці (зараз `h-4 min-w-4 text-[10px]`) після збільшення має лишатися акуратним (`h-5 min-w-5 text-xs`, не перекривати іконку).
- [ ] Перевір 320px і 360px: нічого не обрізається.

### 5. Карусель хітів і заголовки секцій на мобільному
Файли: `src/components/product-carousel.tsx`, `src/app/page.tsx`.
- [ ] Стрілки каруселі (кнопки `ChevronLeft/Right`) сховати на `< md` (`hidden md:flex`) — на телефоні свайпають пальцем; на `md+` лишити.
- [ ] Заголовок «Хіти продажів» і заголовки секцій головної (`text-3xl`): `text-2xl md:text-3xl` (або перевір, що при 320px немає переносу/накладання з лінком праворуч). Лінки «Всі акції →», «Усі товари →» не мають вилазити за екран.
- [ ] Сторінка `/promotions`, `/categories/[slug]`, `/search` — заголовки `text-2xl md:text-3xl`, якщо зараз `text-3xl` без мобільного варіанта. Не змінюй типографіку десктопу.
- [ ] Перевір `/` на 320px: `scrollWidth <= innerWidth`, заголовки не обрізані.

### 6. Чекаут: `name` і autocomplete
Файл: `src/app/checkout/checkout-form.tsx`.
- [ ] Додай атрибут `name` інпутам (`fullName`, `phone`, `email`) — зараз його немає. `autocomplete` лишити (`name`, `tel`, `email`).
- [ ] Поле ПІБ не розділяй на два (щоб не змінювати контракт з `api/orders` і `shipping_address.full_name`); достатньо `name="fullName" autocomplete="name" placeholder="Іван Петренко"`.
- [ ] Перевір, що після змін автозаповнення не конфліктує з маскою телефону з P1 і чернеткою в `localStorage` (`DRAFT_KEY`).

### 7. Прибрати мертвий код після P0
- [ ] `isSyntheticUser` у `CheckoutInitialData` / `checkout/page.tsx` більше не використовується логікою чекаута (P0 зробив email необовʼязковим) — прибери поле й проп із `src/app/checkout/checkout-form.tsx` та `src/app/checkout/page.tsx`, якщо ніде більше не потрібне (`grep isSyntheticUser`).

## Перевірка (обовʼязково)

1. `npm run lint`, `npm run build`, `npm run test:cart` (та інші наявні тести з `package.json`) — зелені.
2. Playwright (MCP або CLI), viewport **320×800**, **360×800**, **390×844**, **1280×800**:
   - `/`: у мережі лише hero має `high` пріоритет/preload (перевір DOM: кількість `<link rel="preload" as="image">`), картки нижче — lazy.
   - Відповіді `/_next/image` для фото товару мають `content-type` `image/avif` (Chromium) / `image/webp`.
   - Стрілки каруселі невидимі на 360px, видимі на 1280px; свайп каруселі працює.
   - Немає горизонтального скролу на 320px на `/`, `/search`, `/cart`, `/checkout`.
   - `/checkout`: поля мають `name` і очікувані `type/inputMode/autocomplete` (перевір через `page.locator('#phone').getAttribute(...)`).
3. За можливості зніми Lighthouse mobile (`npx lighthouse` або PageSpeed) до/після для `/` і картки товару; якщо інструмент недоступний — зафіксуй це і не вигадуй цифри.
4. Зміни в контексті кошика перевір сценарієм: додати товар на картці → змінити кількість у кошику → перейти в чекаут (mock `POST /api/orders`, без реального замовлення).

## Definition of Done

- Усі чекбокси виконані або аргументовано пропущені з поясненням.
- Немає змін у бізнес-логіці цін/залишків/промокодів.
- Звіт: файли, перевірки (viewport/результати), цифри Lighthouse (якщо є), ризики.
