# Admin Console — Zooprofi

## Доступ

1. Перейдіть на `/zooprofiadmin`
2. Введіть email + пароль Supabase Auth
3. Після успішного входу — редірект на `/admin`
4. Доступ мають лише користувачі з роллю `admin` або `manager` (поле `role` у таблиці `profiles`)

## Розділи

### `/admin` — Dashboard
Привітальна сторінка. Наразі без статистики.

### `/admin/products` — Товари
Таблиця всіх товарів: SKU, назва, категорія, бренд, ціна, залишок, активність, джерело.
- **Додати товар** → `/admin/products/new` — форма створення
- **Редагувати** → `/admin/products/{id}` — форма редагування

Поля форми:
- SKU, Назва, Slug — обов'язкові
- Ціна, Кількість — числові
- Стара ціна — для акційної ціни
- Категорія, Бренд — випадаючі списки
- Опис — textarea
- Атрибути (JSON) — для додаткових характеристик

### `/admin/orders` — Замовлення
Таблиця замовлень: ID, клієнт, сума, статус, оплата, дата.
- **Деталі** → `/admin/orders/{id}` — перегляд + зміна статусу

### `/admin/orders/{id}` — Деталі замовлення
- Зміна статусу (випадаючий список → кнопка "Оновити")
- Інформація про оплату (статус, провайдер)
- Дані клієнта (ім'я, email, телефон)
- Адреса доставки
- Список товарів + загальна сума

Статуси: Очікує → Підтверджено → В обробці → Відправлено → Доставлено | Скасовано | Повернено

### `/admin/users` — Користувачі
Таблиця: ім'я, телефон, роль, дата реєстрації.
- Зміна ролі: `customer` ↔ `manager` (адмінів не можна змінити)
- Ролі: `customer` (клієнт), `manager` (менеджер), `admin` (адмін, безпека)

### `/admin/sync` — Синхронізація Excel
Інструкція з налаштування синхронізації з OneDrive/Excel.
- Таблиця вебхуків (підписки Graph API + статус активності)
- Журнал синхронізації: час, SKU, напрямок (Excel→DB або DB→Excel), змінені поля, конфлікти

#### Налаштування синхронізації
1. Створити Azure AD app registration
2. Встановити змінні середовища: `ONEDRIVE_FILE_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_TENANT_ID`
3. Розгорнути Edge Functions `sync-excel-inbound` + `sync-excel-outbound`
4. Підписатися на вебхуки Graph API

## Технічні деталі

- **Auth**: Supabase Auth + сесія в cookies (Next.js server components via `createClient`)
- **Role gate**: завантаження профілю в middleware, перевірка `role IN ('admin','manager')`
- **Server Actions**: `@/lib/admin/actions` — `updateOrderStatus`, `updateUserRole`, `getAdminOrders`, `getAdminProducts`, `getAdminUsers`, `createProduct`, `updateProduct`
- **Дизайн**: стандартні HTML-форми з Tailwind, без shadcn/ui (окрім сторінки входу)
