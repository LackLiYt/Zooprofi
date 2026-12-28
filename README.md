# Zooprofi

Інтернет-магазин зоотоварів: каталог, кошик, оформлення замовлень, адмінка, оплата онлайн через WayForPay.

- **Продакшен:** https://zooprofi.pp.ua
- **Репозиторій:** https://github.com/LackLiYt/Zooprofi (гілка `main` → продакшен на Vercel)

## Стек

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- Авторизація: Clerk; база даних і файли: Supabase (Postgres)
- Онлайн-оплата: WayForPay (`CREATE_INVOICE` + вебхук, див. [docs/wayforpay-production.md](docs/wayforpay-production.md))
- Деплой: Vercel (регіон `dub1`, див. `vercel.json`); моніторинг API: GitHub Actions

## Локальний запуск

### Що потрібно

- Node.js 20+ (рекомендовано 22 LTS) і npm
- Git
- Доступи: проєкт Supabase і застосунок Clerk (ті самі, що в продакшені, якщо не використовуєте окремі dev-проєкти)

### Кроки

```bash
git clone https://github.com/LackLiYt/Zooprofi.git
cd Zooprofi
npm install
```

Далі налаштувати змінні оточення (див. розділ нижче), потім:

```bash
npm run dev        # дев-сервер на http://localhost:3000
```

Продакшен-збірка локально (необовʼязково):

```bash
npm run build
npm run start      # після build
```

### Змінні оточення

Скопіюйте шаблон і заповніть свої значення:

```bash
cp .env.example .env.local   # Windows: copy .env.example .env.local
```

Файл `.env.local` у git не потрапляє (`.gitignore` його ігнорує) — секрети в репозиторій не комітити. Значення можна взяти з Vercel (проєкт → Settings → Environment Variables, оточення Production/Development) або стягнути CLI, якщо локально прилінковано проєкт Vercel:

```bash
vercel env pull .env.local
```

**Обовʼязкові:**

| Змінна | Звідки |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Settings → API |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk → API Keys |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` (`/sign-in`), `NEXT_PUBLIC_CLERK_SIGN_UP_URL` (`/sign-up`) та redirect-змінні | Clerk-налаштування застосунку (див. `.env.example`) |

**Потрібні для продакшену / повної роботи:** `NEXT_PUBLIC_SITE_URL=https://zooprofi.pp.ua` (від нього залежать `returnUrl`/вебхук оплати, sitemap, посилання в листах), `SUPABASE_SERVICE_ROLE_KEY` (серверні операції: замовлення, вебхуки, адмінка), `CRON_SECRET`, `WAYFORPAY_MERCHANT_ACCOUNT`, `WAYFORPAY_SECRET_KEY`, `TELEGRAM_*`, `WEBHOOK_SECRET`.

**Опційні:** `GOOGLE_PLACES_API_KEY`, `OPENROUTER_API_KEY` + `SUPPORT_AI_ENABLED=true` (AI-підтримка), `ONEDRIVE_FILE_ID` (синхронізація з Excel), `SMTP_*` (листи).

Повний перелік — у [`.env.example`](.env.example).

> **Увага:** локальний `.env.local` зазвичай вказує на ті самі Supabase/Clerk, що й продакшен (окремого dev-проєкту немає). Не тестуйте локально реальне оформлення замовлень і оплату без потреби — це створює записи в прод-БД. Для перевірок підходять read-only скрипти (нижче).

### Корисні команди

| Команда | Що робить |
|---|---|
| `npm run dev` | Дев-сервер (http://localhost:3000) |
| `npm run build` / `npm run start` | Продакшен-збірка і запуск |
| `npm run lint` | ESLint |
| `npm run test:health` | Тести health-логіки (`src/lib/__tests__/health.test.ts`) |
| `npm run test:cart`, `test:telegram`, `test:notifications`, `test:support`, `test:phone`, `test:imports` | Unit-тести відповідних модулів |
| `npm run check:api` | Read-only smoke-перевірки продакшену (18 пунктів); локально: `npm run check:api -- http://localhost:3000` |
| `npm run tg:poll` / `tg:webhook` | Polling / встановлення вебхука Telegram-бота |

Детальніше про перевірки: [docs/health-and-monitoring.md](docs/health-and-monitoring.md), [docs/testing-new-features.md](docs/testing-new-features.md).

## Деплой на Vercel (як оновлюється продакшен)

Зараз налаштовано так (Git-інтеграція Vercel ⇄ GitHub):

1. Зміни комітяться в `main` і пушаться в `origin` (`git push origin main`).
2. Vercel автоматично збирає і деплоїть **Production** — саме цю збірку бачить https://zooprofi.pp.ua. Ручний `vercel --prod` у звичайному флоу не потрібен.
3. Інші гілки/PR за замовчуванням отримують Preview-деплої; у продакшен потрапляє тільки `main`.

**Змінні оточення продакшену** живуть у Vercel (Settings → Environment Variables → Production), а не в репозиторії. Після зміни env треба зробити redeploy (кнопка Redeploy на останньому деплої або новий пуш у `main`), інакше працюватиме стара збірка — особливо для `NEXT_PUBLIC_*`, які «запікаються» під час білда.

**Після деплою перевірити:**

```bash
npm run check:api    # 18/18 на https://zooprofi.pp.ua
curl https://zooprofi.pp.ua/api/health
```

Детальний health (лише з `Authorization: Bearer <CRON_SECRET>`) показує версію комita, регіон і статус WayForPay/env — див. [docs/health-and-monitoring.md](docs/health-and-monitoring.md).

**Відкат:** Vercel → Deployments → виберіть попередній успішний деплой → Promote to Production.

## Моніторинг і платежі

- **Health/API:** `GET /api/health` (публічна відповідь — лише статус БД; деталі — з `CRON_SECRET`). GitHub Actions (`.github/workflows/health-monitor.yml`) кожні 15 хв запускає `scripts/check-api.mjs`; при FAIL створює issue на GitHub, при відновленні закриває його; опційно шле алерт у Telegram (repo secrets `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`). Повний гайд: [docs/health-and-monitoring.md](docs/health-and-monitoring.md).
- **WayForPay:** інтеграція в коді готова (рахунок → оплата → вебхук → статус замовлення), але магазин у кабінеті WayForPay досі в статусі `tested` — для реальних платежів потрібна активація магазину, реквізити відшкодування та зміни на сайті (оферта, умови повернення, реквізити продавця). Що зробити — покроково в [docs/wayforpay-production.md](docs/wayforpay-production.md).

## Структура проєкту

```
src/app/          Page роути (App Router) і src/app/api/** — API-ендпоінти
src/components/   UI-компоненти
src/lib/          Supabase, платежі (WayForPay), Telegram, нотифікації, промо тощо
scripts/          check-api.mjs, Telegram/seed утиліти
docs/             Гайди та довідкові документи (покажчик — docs/README.md)
public/           Статичні файли
vercel.json       Регіон функцій (dub1)
```

## Документація

Усі документи лежать у [`docs/`](docs/README.md) — там покажчик із короткими описами. Звідси швидко: [health і моніторинг](docs/health-and-monitoring.md), [WayForPay у продакшені](docs/wayforpay-production.md), [адмінка](docs/admin-console.md), [підключення Supabase](docs/supabase-connection-and-changes.md).

## Перед пушем у `main`

1. `npm run lint` і релевантні `npm run test:*` — без помилок.
2. За потреби — `npm run build` локально.
3. Коміт → `git push origin main` → дочекатися деплою на Vercel → `npm run check:api` по продакшену.
