# Changelog

Усі значущі зміни у проєкті **Zooprofi** документуються в цьому файлі.
Формат відповідає [Keep a Changelog](https://keepachangelog.com/uk/1.1.0/), нумерація версій — [SemVer](https://semver.org/lang/uk/).

## [Unreleased]

### Added
- **Техпідтримка у Telegram-боті з ШІ-агентом через OpenRouter** (`20261225000001_telegram_support.sql`):
  - Таблиці `public.support_tickets` (не більше 1 активного звернення на чат) і `public.support_messages` з покриваючими індексами, тригером `set_updated_at()` і RLS (лише `SELECT` для власника / staff; запис виключно через сервер).
  - Беззалежний модуль `src/lib/support/` (`knowledge.ts`, `context.ts`, `openrouter.ts`, `service.ts`): live-контекст із `locations`, `search_products()` і знеособлених власних замовлень + ТТН (без PII), `AbortController` 8 с, optional fallback-модель, kill-switch `SUPPORT_AI_ENABLED`, DB-based rate-limit, автоескалація при скаргах / ветпитаннях / помилках API.
  - Команда `/support`, кнопка `💬 Підтримка`, `sendChatAction('typing')`, inline-дії клієнта (`sup:escalate`, `sup:close`) і менеджера (`sup:take`, `sup:adm_close` із суворою перевіркою ролі в БД), алерти `support_escalation` / `support_user_message` у `notification_log`.
  - Сторінка менеджерів `/admin/support` (`SupportInbox`) із фільтрами, повною історією (`Клієнт`, `AI` + модель/токени, `Менеджер`), призначенням, відповіддю прямо в Telegram і закриттям звернень.
  - Юніт-тести `npm run test:support` і шаблон змінних `OPENROUTER_*` у `.env.example`.
- **Повноцінна система відгуків на сторінках товарів** (`20261224000017_reviews_enhancement.sql`):
  - Поля `reviews.{pros,cons,is_verified_purchase,admin_reply,admin_reply_at,admin_replied_by}`, посилений тригер `protect_review_moderation()` та таблиця голосів `public.review_votes` (RLS + 1 голос на користувача на схвалений відгук).
  - На сторінці товару: зведення рейтингу з розподілом `5★..1★`, сортування (`Найновіші` / `Корисні` / `Висока` / `Низька`), фільтр «Тільки підтверджені покупки», бейдж **«Підтверджена покупка»** (автоперевірка `delivered`-замовлень), поля «Переваги / Недоліки», редагування зірок, блок **«Відповідь Zooprofi»** та голосування **«Корисно»** (`POST /api/reviews/[id]/vote`).
  - Сторінка модерації `/admin/reviews` (фільтри, схвалити/приховати, офіційна відповідь, видалення).
- **Модернізація архітектури БД (Фази 1–3, стратегія Expand & Contract)**:
  - **Фаза 1 (`20261224000013_db_foundation_hardening.sql`)**: захист історії (`orders.user_id` і `admin_audit_log.actor_id` → `ON DELETE SET NULL`, `admin_audit_log` append-only), `profiles.updated_at` + тригер, адитивні поля (`categories.sort_order`, `locations.working_hours`/`is_pickup_available`, `products.variant_group_key`, `orders.pickup_location_id`/`delivery_fee`/`tracking_number`/`payment_method`), видалення 5 дубльованих і додавання 8 покриваючих FK-індексів, нормалізація RLS (`auth_rls_initplan` / `multiple_permissive_policies` / `unindexed_foreign_keys` → **0**), генерація `src/lib/supabase/database.types.ts`.
  - **Фаза 2A (`20261224000014_suppliers_price_history_and_search.sql`)**: довідник `suppliers` (backfill `ТРІПЛЕКС`, `products.supplier_id`, `import_batches.supplier_id`), append-only журнал `price_history` з автоматичним тригером на зміну цін і блоком «Історія цін» у `/admin/products/[id]`, ранжований пошук `search_products()` (`SECURITY INVOKER`, `search_vector` + `barcode` + `pg_trgm` + бренд) у `src/lib/queries/products.ts`.
  - **Фаза 2B (`20261224000015_payments_and_shipments.sql`)**: ідемпотентний журнал `payment_transactions` у WayForPay webhook (з перевіркою `currency` та підтримкою `Refunded`), таблиця відправлень `order_shipments`, форма «Доставка та ТТН» в `/admin/orders/[id]` і показ ТТН клієнту на `/orders/[id]`.
  - **Фаза 3 (`20261224000016_store_inventory_bonuses_and_media.sql`)**: `store_inventory` (залишки по магазинах), append-only `bonus_transactions` + `get_user_bonus_balance()` (показ балансу в `/account/promotions` і `adjustUserBonus()` в адмінці), `product_images` (+ backfill з `products.images`), `orders.guest_token_hash` (SHA-256 з fallback), унікальний індекс `carts(user_id)` та API синхронізації між пристроями (`/api/sync/wishlist`, `/api/sync/cart`, `/api/addresses`).
- **Повернення соцмереж та плавного прокруту у футері**: блок «Наші соцмережі» (Facebook, Instagram, TikTok) і компонент `SmoothAnchorLink` для `#brands`, `#benefits`, `#stores`.
- **Фіналізація кошика та персоналізовані акції користувача** (`supabase/migrations/20261224000009_personalized_promotions.sql`):
  - Атрибути `profiles.personal_promo_enabled` (керований користувачем) і `profiles.promo_tags` (захищений тригером, лише для staff/сервера), таргетинг у `promo_codes` (`is_personalized`, `target_user_id`, `target_tag`, `description`) із закриттям публічного читання чужих персональних промокодів у RLS.
  - Поля `orders.subtotal` і `orders.discount_amount`, атомарні RPC `decrement_product_stock_atomic()` і `claim_promo_code_use()`.
  - Перероблений адаптивний `/cart` (`CartClient`): прогрес безкоштовної доставки (`1500 ₴`), live-валідація цін/залишків (`POST /api/cart/validate`), серверні промокоди (`POST /api/promos/validate`), підказка про доступні персональні коди, Undo-тост, «Очистити кошик», синхронізація між вкладками та рекомендації.
  - `AddToCartButton` показує степер `− qty +` і швидкий лінк у кошик для вже доданого товару.
  - Нова сторінка `/account/promotions` (персональні промокоди + підбірка акцій під улюбленців + перемикач згоди), перемикач у `/account/communications`, керування `promo_tags` і видача одноразових персональних промокодів у `/admin/users`.
  - **Персональні акції та бонуси у Telegram-боті**: автоматичні сповіщення `personal_promo_granted` при видачі коду чи додаванні нового `promo_tag` у `/admin/users` (лише якщо `personal_promo_enabled = true` і `telegram_promo_opt_in = true`), кнопка меню `🎁 Мої акції` (`/promos`, `/bonuses`), inline-перегляд (`promo:list`) і 3-й перемикач `notif:toggle:personal` у `/notifications`.
  - Виправлено баги кошика/checkout: гонку `localStorage` до гідратації, втрату `notes` у `POST /api/orders`, автопідстановку синтетичного TG/SMS email, українське відмінювання товарів (`pluralizeProducts`).
- **Оновлений дизайн Особистого кабінету (`/account/*`)**:
  - Двоколонкова структура карток за референсним макетом зі збереженням кольорової гами Zooprofi (`#F7A823`, `#FCE4A2`, `#C47D0A`, `#2F3640`).
  - Sticky-сайдбар із монограмою профілю, карткою прогресу акаунта (реальні `pet_tier`, `progress`, лічильники замовлень і улюбленців), оновленою навігацією (включно з «Обрані товари») та адаптивним горизонтальним меню на мобільних.
  - Перероблені секції `Особисті дані` (з рядком улюбленців і `Редагувати`), `Контакти` (зі збереженням Telegram/SMS верифікації та Realtime), `Остання доставка` та нижній блок `Підказка`.
  - Уніфіковано підсторінки `/account/orders`, `/account/pets`, `/account/communications`, `/account/viewed` (без зайвої вкладеності карток).
  - `ProgressBar` переведено на бренд-токени `bg-brand` / `text-text-on-brand`, а `LogoutButton` отримав компактний `variant="nav"`.
- **Історія змін замовлень та outbox-сповіщення** (`supabase/migrations/20261224000004_orders_history_and_notifications.sql`):
  - Незмінна (append-only) таблиця `public.order_status_history` із тригером на `public.orders` (фіксує `old_status → new_status`, автора, джерело `web` / `admin` / `telegram_bot` / `system`, примітку).
  - Таблиця-черга доставки `public.notification_log` (idempotent `dedupe_key`, ретраї, помилки, RLS).
  - Безпечний RPC `public.set_order_status_with_audit(...)` із записом у `order_status_history` та `admin_audit_log`.
  - Поля налаштувань сповіщень у `public.profiles` (`telegram_notifications_enabled`, `telegram_promo_opt_in`, `telegram_staff_alerts`) із захистом `telegram_staff_alerts` у тригері.
- **Шар сповіщень Telegram**:
  - HTML-шаблони з обов'язковим `escapeHtml()` (`src/lib/notifications/templates.ts`).
  - Диспетчер черги з атомарним claim і fan-out на `TELEGRAM_ADMIN_CHAT_ID` та staff-профілі (`src/lib/notifications/dispatcher.ts`).
  - Cron-ендпоінт `GET /api/cron/notifications` (повторна доставка + очищення протермінованих токенів і OTP).
  - Ендпоінт `POST /api/orders/[id]/notify` для сповіщення адмінів після клієнтського скасування/редагування через RPC.
  - Інтеграція з `POST /api/orders` (нове замовлення + алерт низьких залишків `≤ 5 шт.`) та `updateOrderStatus`.
- **Telegram-бот із замовленнями та inline-керуванням**:
  - Команди та меню: `/orders` (`📦 Мої замовлення`), `/order #ID`, `/notifications` (`🔔 Сповіщення`), `/help` (`ℹ️ Допомога`).
  - Inline-перегляд деталей і підтвердження скасування власних `pending`-замовлень (з перевіркою власника на кожен клік).
  - Inline-кнопки швидкої зміни статусу для адмінів/менеджерів (`adm:st:...`) із суворою перевіркою ролі в БД і записом у `admin_audit_log`.
  - Автоматична синхронізація меню команд (`setMyCommands`) у `tg:poll` і `tg:webhook`.
- **SMS-реєстрація та підтвердження номера**:
  - Серверна таблиця `public.sms_otp_codes` (`supabase/migrations/20261224000005_sms_otp_auth.sql`) — тільки HMAC-SHA256 геш коду, TTL 5 хв, ліміт спроб і rate-limit.
  - Провайдерний інтерфейс `SmsProvider` (`mock`, `turbosms`, `smsclub`, `twilio`) із блокуванням тихого fallback на `mock` у production (`src/lib/sms/providers.ts`).
  - Ендпоінти `POST /api/auth/sms/send` і `POST /api/auth/sms/verify` (reusing SSR `magiclink` + `verifyOtp`).
  - Універсальний компонент `SmsAuthForm` на `/login` та у `/account` (поряд із Telegram).
- **UI історії та налаштувань**:
  - Перемикачі сповіщень Telegram і журнал доставки на `/account/communications`.
  - Таймлайн «Історія змін статусу» та «Лог сповіщень» на `/admin/orders/[id]`.
  - Таймлайн «Історія замовлення» для клієнтів на `/orders/[id]`.
- **Тести та конфігурація**:
  - Юніт-тести `npm run test:notifications`, `npm run test:sms` та розширені тести `npm run test:telegram`.
  - Додано шаблон змінних середовища `.env.example` (без секретів).

### Changed
- Змінено значення за замовчуванням для Telegram-сповіщень про акції (`public.profiles.telegram_promo_opt_in`) на `true` (`supabase/migrations/20261224000007_promo_notifications_default_on.sql`, backfill наявних профілів та fallback у `/account/communications`); користувачі можуть будь-коли вимкнути підписку.

### Fixed
- **Верстка карток товарів у каруселі «Хіти продажів»**: виправлено ширину та однакову висоту карток після переходу кореня `ProductCard` з `<a>` на `<article>` (`.bestsellers-slide>*` у `src/components/product-carousel.css`, flex-колонка та `mt-auto` для ціни у `src/components/product-card.tsx`).
- **Повний аудит безпеки, БД, вітрини, checkout, адмінки та бота** (`20261224000010_site_audit_security_and_integrity.sql`, `20261224000011_site_audit_rpc_and_catalog.sql`):
  - **БД та RLS**: закрито self-escalation `profiles.role`/`progress`/`pet_tier` у тригері та нескінченну рекурсію політик через `private.is_admin()`; закрито анонімне читання гостьових замовлень, прямі клієнтські INSERT у `orders`/`order_items`/`reviews` і самореапрув відхилених відгуків; додано серверний тригер `trg_pets_promote_pet_owner` (без пониження staff); додано атомарні RPC відновлення залишків/промокодів при скасуванні, блокування воскресіння скасованих замовлень, generated-колонки `products.is_in_stock`/`is_on_sale`, `notification_log.claimed_at` та усунено колізію міграції `20261224000009_personalized_promotions.sql`.
  - **Безпека та API**: додано `sanitizeRedirectPath()`, `sanitizePostgrestSearch()`, CSP/безпекові HTTP-заголовки у `next.config.ts`, перевірку `locations.google_place_id` (SSRF-захист) + кеш у `/api/reviews/google`, `timingSafeEqual` у cron та sync-webhook, автентифікований `/api/reviews`, збереження `search` та auth-cookies у `src/proxy.ts`.
  - **Вітрина, пошук, карта й SEO**: виправлено десктопний пошук у хедері, реальний фільтр `onSale` та сортування `is_in_stock`, інтерактивну галерею товару (`ProductGallery`), автентифіковані відгуки (`ProductReviews`), роботу карти (`pointer-events-auto`, валідна HTML-вкладеність, статус роботи по Києву), `not-found.tsx`/`error.tsx`/`global-error.tsx`, `sitemap.ts` (пагінація >1000 товарів), `robots.ts` та редірект `/messages → /account/communications`.
  - **Кошик, checkout, оплата та акаунт**: переведено `WayForPayProvider` на ESM, виправлено підписи `CREATE_INVOICE`/`CHECK_STATUS` та додано webhook `POST /api/payments/wayforpay/webhook`; при відсутності ключів WayForPay checkout чесно показує оплату при отриманні / після підтвердження менеджером; уніфіковано поріг безкоштовної доставки (`1500 ₴`); додано live-валідацію кошика і промокодів на `/checkout`, відновлення чернетки, збереження полів доставки при редагуванні замовлення, виправлено `SmsAuthForm` (`sentPurpose`), `TelegramAuthButton` (backoff + пауза на фонових вкладках) та `PetsManager`.
  - **Адмінка, імпорт і Telegram-бот**: додано `requireStaff()` у всі server actions (`src/lib/admin/actions.ts`), allowlist полів, синхронізацію `base_price`, посилання «Магазини» в навігації, підтвердження видалення локацій, пагінацію >1000 рядків у каталозі й імпорті, повернення stale `'sending'` у диспетчері сповіщень, кнопку `📦 Доставлено` для `shipped`-замовлень у боті та регресійні тести.
- Усунуто 6 знахідок фінального аудиту (`supabase/migrations/20261224000006_audit_hardening.sql`):
  - `set_order_status_with_audit()` тепер перевіряє `p_expected_status` під `FOR UPDATE` (закрито TOCTOU-гонку у `cancelOrderAsUser`) та пише в `admin_audit_log` лише для верифікованих `admin`/`manager`.
  - Додано атомарний `record_sms_otp_failure()` RPC (`service_role` only), що усуває гонку лічильника `attempts` у `/api/auth/sms/verify`.
  - `/api/auth/sms/send` перевіряє зайнятість номера для `verify_phone` **до** відправки платної SMS.
  - `parseSmsClubResponse()` у `src/lib/sms/providers.ts` відхиляє HTTP 200 відповіді SMSClub із помилковим JSON.
  - `/api/orders/[id]/notify` передає оновлені ім'я, телефон і `shipping_address` при редагуванні замовлення клієнтом.
  - Винесено спільні українські мапи `orderSourceLabels`, `notificationEventLabels`, `notificationStatusLabels` у `src/lib/order-labels.ts`, додано клікабельні посилання `#ID` у `/account/communications` та `revalidatePath('/account/orders')` у `updateOrderStatus`.
- Захищено `editMessageText()` у `handleCallbackQuery()` та гарантовано виклик `answerCallbackQuery()` навіть при помилках редагування (`message is not modified` тощо), щоб анімація натиснутої кнопки в Telegram ніколи не зависала; додано per-update `try/catch` у `scripts/telegram-poll.ts`.
- Прибрано непублічні URL-кнопки (`localhost`, `127.0.0.1`, `*.local`) із Telegram `inline_keyboard` через `isPublicTelegramButtonUrl()` / `optionalUrlButton()`, щоб локальна розробка не отримувала `Bad Request: inline keyboard button URL ... is invalid`.
- Прибрано невикористаний `useRouter` warning у `src/app/login/page.tsx`.
- Підсилено `isSyntheticEmail()` для одночасної підтримки синтетичних Telegram і SMS email-адрес.

## [0.1.0] — 2026-12-24 (`ccb1712`)

### Added
- **Система акцій та двоетапного імпорту прайсів/акцій (staging)**:
  - Міграції `20261223000001_promotions_and_imports.sql` та `20261223000002_add_supplier_brands.sql`.
  - Парсинг `.xlsx` / `.xls` / вставленого тексту (`exceljs`), review workbench `/admin/promotions/import`, атомарна публікація та 1-click rollback.
  - Сторінка керування брендами `/admin/brands`, додавання брендів і прайсів напряму з `/admin/products`, контекстна навігація `from`.
  - Cron-ендпоінт `GET /api/cron/promotions`.
- **Telegram-авторизація та live-підтвердження номера**:
  - Міграції `20261224000001_telegram_auth.sql` та `20261224000002_profiles_realtime.sql`.
  - Вхід/реєстрація та верифікація номера через нативну кнопку `request_contact` із захистом від підміни (`contact.user_id === from.id`).
  - Автоматичне оновлення статусу без перезавантаження сторінки (polling + Supabase Realtime).
  - Локальний long-polling runner `npm run tg:poll` і скрипт реєстрації webhook `npm run tg:webhook`.

### Fixed
- Аудит безпеки й логіки (`20261224000003_audit_fixes.sql`): захист `auth.role()` у тригері верифікації, коректний strip кириличних брендів у правилах акцій, `NULL array_agg` у `deactivate_expired_promotions`, `SET search_path = ''`, covering FK indexes.
- Таймаут `getUpdates` у `src/lib/telegram/api.ts`, порядок перевірки сесії у `/api/telegram/complete`, валідація календарних дат та DST-безпечні дати Києва.
- Захист від `null` у `product.brand` / `product.category` на `/products/[slug]` для імпортованих товарів.
