# Інструкція для команди: перевірка нових функцій

Гілка: `feat/tg-orders-notifications-sms` (містить усі зміни поверх `main` / `d2ce330`, включно з `feat/promotions-import-staging`).
Гілка **`main` не змінена** до моменту схвалення та merge Pull Request.

## 1. Швидкий старт

```bash
git fetch origin
git checkout feat/tg-orders-notifications-sms
npm install
```

> **Важливо:** після переключення обов'язково виконайте `npm install` — у `package.json` додано `exceljs` та `tsx`.

## 2. Налаштування `.env.local`

Перегляньте шаблон [`.env.example`](../.env.example) і переконайтесь, що у вашому локальному `.env.local` є потрібні ключі (секрети беріть у менеджера / власника проєкту, **не** комітьте `.env.local`):

- **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Сайт (локально):** `NEXT_PUBLIC_SITE_URL=http://localhost:3000`
- **Telegram-бот:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`
  - Опційно: `TELEGRAM_ADMIN_CHAT_ID` (особистий або груповий chat ID для сповіщень про нові замовлення)
- **SMS (локально для тесту):** `SMS_PROVIDER=mock` (код показується у формі та в консолі сервера — реальні SMS не витрачаються)
- **Cron (опційно):** `CRON_SECRET`

## 3. База даних (Supabase)

- Усі **8 міграцій** (`20261223000001` … `20261224000006`) адитивні й **уже застосовані** на спільному проєкті Supabase.
- **Не** запускайте `supabase db reset` і не застосовуйте міграції повторно вручну.
- У живій БД є тестовий імпортований товар без категорії (`imp-8010276042316-16`) — у цій гілці це вже оброблено (`null`-перевірки на `/products/[slug]`), але на старому `main` `npm run build` може впасти на цій сторінці до merge PR.

## 4. Запуск і попередження про Telegram polling

```bash
npm run dev
# в окремому терміналі (за потреби тестування бота):
npm run tg:poll
```

> **Увага (`409 Conflict`):** `npm run tg:poll` із тим самим `TELEGRAM_BOT_TOKEN` може працювати **лише в одного розробника одночасно**. Якщо тестуєте паралельно — використовуйте окремий тестовий бот або домовляйтесь про чергу.
>
> **Нагадування:** `npm run tg:poll` не має hot-reload — після змін у `src/lib/telegram/*` перезапускайте процес (`Ctrl+C`, потім `npm run tg:poll`).

## 5. Що перевірити вручну

1. **Бренди та імпорт (`/admin/brands`, `/admin/products`, `/admin/promotions/import`):**
   - Створення/редагування бренду, додавання бренду прямо зі сторінки імпорту.
   - Імпорт `.xlsx` / `.xls` або вставленого тексту → перегляд → публікація → 1-click rollback.
   - Контекстне повернення (`from`) на сторінку, з якої відкрили імпорт.
2. **Telegram-авторизація та live-статус (`/login`, `/account`):**
   - Вхід/реєстрація через Telegram (кнопка `Поділитися номером телефону`).
   - Підтвердження номера в `/account` — бейдж має оновитися автоматично без перезавантаження сторінки.
3. **Telegram-замовлення та сповіщення:**
   - Оформити замовлення → клієнт і адмін отримують повідомлення в Telegram.
   - Натиснути `✅ Підтвердити` / `⚙️ В обробку` / `🚚 Відправлено` (анімація кнопки має завершуватися миттєво, помилок у терміналі немає).
   - Перевірити `/orders`, `/order #ID`, `/notifications`, `/help` у боті.
   - Скасувати нове `pending`-замовлення клієнтом у боті — у `admin_audit_log` зайвого запису **не** створюється.
4. **Історія та логи на сайті:**
   - `/admin/orders/[id]` → «Історія змін статусу» та «Лог сповіщень» (українські мітки, джерела).
   - `/orders/[id]` → «Історія замовлення».
   - `/account/communications` → перемикачі Telegram і журнал доставки з посиланнями `#ID`.
5. **SMS-реєстрація (`SMS_PROVIDER=mock`):**
   - `/login` → «Увійти / Реєстрація за SMS» (таймер `60 с`, помилка на невірний код, блокування після 5 спроб).
   - `/account` → «Підтвердити по SMS» (зелений бейдж «Підтверджено через SMS»).

## 6. Автоперевірки

```bash
npm run test:imports
npm run test:telegram
npm run test:notifications
npm run test:sms
npx tsc --noEmit
npm run build
```

## 7. Перед деплоєм у production

- Задати реальні `NEXT_PUBLIC_SITE_URL=https://...` (увімкнуться inline-кнопки з URL у Telegram), `CRON_SECRET`, `TELEGRAM_ADMIN_CHAT_ID`.
- Явно задати `SMS_PROVIDER` (`turbosms` | `smsclub` | `twilio`) та ключі провайдера (тихий fallback на `mock` у production заблоковано).
- Зареєструвати Telegram webhook: `npm run tg:webhook`.
