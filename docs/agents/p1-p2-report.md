# P1 + P2 — звіт про виконання

**Дата:** 2026-12-26
**Статус:** P1 (1–9) і P2 (1–7) виконані; перевірки нижче — на локальній production-збірці (`npm run build && npm run start`, `http://localhost:3000`), без деплою.

## P1 — змінені/додані файли

| Задача | Файли |
|---|---|
| 1. Нижня навігація | `src/components/mobile-bottom-nav.tsx` (новий), `src/app/layout.tsx`, `src/components/mobile-category-menu.tsx` (подія `OPEN_CATEGORIES_EVENT`), `src/components/product-sticky-bar.tsx`, `src/components/cart-client.tsx` (підняті над панеллю на `< md`) |
| 2. Розумний пошук | `src/app/api/search/suggest/route.ts` (новий), `src/components/search-bar.tsx` (новий), `src/app/search/page.tsx` (порожній результат + «Скинути пошук») |
| 3. Фільтри в drawer | `src/components/search-filters.tsx` (`<dialog>` на `< md`, `Select` на `md+`) |
| 4. Компактний опис товару | `src/app/products/[slug]/page.tsx`, `src/components/product-reviews.tsx` (`<details>`/`<summary>`, на `md+` вміст завжди видимий) |
| 5. Маска телефону | `src/lib/phone-input.ts` (новий), `src/lib/__tests__/phone-input.test.ts` (новий), `package.json` (`test:phone`), `src/app/checkout/checkout-form.tsx` |
| 6. PWA | `src/app/manifest.ts`, `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `public/sw.js`, `public/offline.html`, `src/components/pwa-register.tsx`, `src/components/providers.tsx`, `src/app/layout.tsx` (`viewport`, `appleWebApp`) |
| 7. Safe-area | `src/app/layout.tsx` (футер `pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-12`), `mobile-bottom-nav.tsx`, `product-sticky-bar.tsx`, `cart-client.tsx`, `search-filters.tsx` |
| 8. Комбобокс | `src/components/combobox.tsx` (опції `min-h-11 text-base`, `max-h-[min(50dvh,20rem)] overscroll-contain`, `autoComplete`), `checkout-form.tsx` (місто `address-level2`, решта `off`) |
| 9. Баг після замовлення | `checkout-form.tsx`: `orderCompletedRef` блокує `router.replace('/cart')` після успішного `clearCart()` |

## P2 — змінені файли

| Задача | Файли |
|---|---|
| 1. Один preload на головній | `src/app/page.tsx` (прибрано `priority={i < 3}`), `src/components/product-card.tsx` (прибрано проп `priority`, `preload`, `fetchPriority`), `src/app/layout.tsx` (прибрано `preload` у логотипу в шапці) |
| 2. AVIF + WebP | `next.config.ts`: `images.formats: ["image/avif", "image/webp"]` |
| 3. Менше ререндерів | `src/context/cart.tsx`: функції вже були в `useCallback`; значення провайдера обгорнуто в `useMemo`. Логіка валідації/промокодів не змінювалась |
| 4. Шрифт ≥12px | `cart-client.tsx`, `contacts.tsx`, `ui/progress-bar.tsx`, `account/layout.tsx`, `cart-button.tsx` (бейдж `h-5 min-w-5 text-xs`), `wishlist-link.tsx` (аналогічно). У `src/app/admin`, `src/app/zooprofiadmin`, `src/components/admin` `text-[10px]/[11px]` лишились (адмінку не чіпали) |
| 5. Карусель і заголовки | `src/components/product-carousel.tsx` (стрілки `hidden md:flex`, заголовок `text-2xl md:text-3xl`), `src/app/page.tsx`, `src/app/promotions/page.tsx`, `src/app/categories/[slug]/page.tsx` (`text-2xl md:text-3xl`) |
| 6. Чекаут `name` | `src/app/checkout/checkout-form.tsx`: `name={key}` (`fullName`, `phone`, `email`) |
| 7. Мертвий код | `checkout-form.tsx`, `src/app/checkout/page.tsx`: прибрано `isSyntheticUser` |

## Як перевірено

- `npm run lint` — без помилок; `npx tsc --noEmit` — без помилок; `npm run build` — успішно (у т.ч. `/manifest.webmanifest`).
- Тести: `test:phone` 3/3, `test:cart` 4/4, `test:imports` 13/13, `test:telegram` 10/10, `test:notifications` 9/9, `test:support` 5/5.
- **Playwright Chromium (production-збірка, `p1/verify.cjs`): 115/115 перевірок** на 360×800, 390×844, 320×800 (mobile/touch) і 1280×800 (desktop):
  - нижня панель: fixed, 4 пункти 63×~98px, активний/бейдж кошика, «Каталог» відкриває той самий `<dialog>` (top-layer), Escape закриває; на 1280 панель `display:none`;
  - sticky-панелі товару/кошика рівно над панеллю без перекриття (barBottom 736 = navTop 736 на 360 і 320; `sticky.cjs`);
  - `/search`: `корм` → 6 підказок (200 `/api/search/suggest`), опції 56px, Escape закриває, клік веде на `/products/...`; drawer фільтрів full-screen 390×844, рядки 48px, «Застосувати» → `?pet_type=dog`; порожній результат з кнопкою скидання;
  - картка товару: «Опис»/«Характеристики»/відгуки згорнуті на мобільному, відкриваються; на 1280 вміст видимий; галерея-зум працює;
  - чекаут: `0501234567` → `+38 050 123 45 67`; `name/type/autocomplete` коректні; mock `POST /api/orders` без email → редірект на `/orders/mock-order-999` (не `/cart`), payload `email: ""`, телефон `+380501234567`;
  - PWA: `/manifest.webmanifest` 200 (`application/manifest+json`), іконки, `theme-color`, `viewport-fit=cover`, `apple-touch-icon`, SW `activated`, офлайн-навігація показує `offline.html`;
  - горизонтального скролу немає на 320px для `/`, `/search`, `/products/<slug>`, `/cart`, `/checkout`;
  - P2: на `/` рівно 1 `<link rel="preload" as="image">` (hero), картки `loading="lazy"` без `fetchpriority=high`; `/_next/image` → `content-type: image/avif`; стрілки каруселі приховані на 360 і видимі на 1280; заголовки на десктопі лишились 30px; мобільний `Фільтри` прихований на десктопі, `Select` на місці.
- **WebKit (iPhone-подібний 390×844, `p3/webkit.cjs`): 23/23**, 0 page errors: `/`, `/search`, товар, `/cart`, `/checkout`, drawer фільтрів, меню категорій, зум галереї, маска телефону, manifest/theme-color/SW.
- Скріншоти: `%TEMP%\opencode\p1\shots\*` (mobile + desktop стани, офлайн-сторінка), `%TEMP%\opencode\p3\webkit\*`.
- Візуальна вибіркова перевірка (`opencode-vision`): `home-390x844.png`, `offline-390x844.png` — без глітчів; dropdown підказок і sticky-футер drawer — очікувані оверлеї; `checkout-filled-390x844.png` — нижня панель перекриває нижній край viewport, контент скролиться.

## Lighthouse mobile (локальна production-збірка, після P1/P2)

| URL | Perf | LCP | TBT | CLS | FCP | SI |
|---|---|---|---|---|---|---|
| `/` | 81 | 4.3 s | 10 ms | 0 | 2.7 s | 2.7 s |
| `/products/acana-heritage-adult-large-17kg` | 81 | 4.4 s | 20 ms | 0 | 2.7 s | 2.7 s |
| `/cart` | 84 | 3.9 s | 20 ms | 0 | 2.7 s | 2.7 s |
| `/search` | 82 | 4.1 s | 40 ms | 0 | 2.8 s | 2.8 s |

**Не порівнювати напряму з базою з P3:** базова таблиця — прод-URL `https://zooprofi.pp.ua`, ця — локальний `localhost:3000` (інший TTFB/кеш/CDN). Для чесного before/after на проді потрібен деплой і повторний прогін.

## Обмеження / ризики

- **LCP на головній (важливо):** у локальному Lighthouse mobile LCP-елементом на `/` є зображення першої картки товару (вона більша за hero на мобільному), а не hero. Після P2 task 1 картки стали `lazy` без `priority`, тож LCP-кандидат вантажиться пізніше. Це прямо вимагалося брифом P2 («лише hero має preload»), але за метрикою може погіршити LCP; follow-up: або зробити hero більшим на мобільному, або прелоадити першу картку замість hero. На картці товару LCP-зображення (головне фото галереї) без `fetchPriority="high"` — теж кандидат на follow-up.
- **Typo tolerance:** `search_products` RPC не має fuzzy-пошуку; евристику «можливо, ви мали на увазі» не додавали — позначено як обмеження.
- **Голосовий пошук:** кнопка мікрофона рендериться лише за наявності `SpeechRecognition`/`webkitSpeechRecognition`; у headless-браузерах API немає, реальний голосовий ввід на пристрої не перевірявся.
- **PWA:** встановлення на реальний пристрій (iOS/Android) і робота офлайн на справжньому телефоні не перевірялись; офлайн-фолбек і SW перевірені в Chromium і WebKit.
- **Safe-area:** `env(safe-area-inset-*)` у десктопному/емульованому Chromium = 0; реальний виріз/індикатор iPhone не перевірявся (є CSS + `viewport-fit=cover`).
- **Карусель:** свайп на мобільному — нативний горизонтальний скрол (`bestsellers-track`), окремого жесту не додавали; напрямок/інерція залежать від браузера.
- Бейдж кошика у шапці трохи більший (`h-5 min-w-5`), висота шапки не змінюється (перевірено).
