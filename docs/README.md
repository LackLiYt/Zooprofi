# Документація Zooprofi

Покажчик документів у цій теці. Загальний вступ, локальний запуск і деплой на Vercel — у кореневому [`README.md`](../README.md).

## Експлуатація

| Документ | Про що |
|---|---|
| [health-and-monitoring.md](health-and-monitoring.md) | `GET /api/health` (публічний і детальний режими), smoke-скрипт `npm run check:api`, GitHub Actions-моніторинг кожні 15 хв, Telegram-алерти, ротація `CRON_SECRET`, деплой-чеклист |
| [wayforpay-production.md](wayforpay-production.md) | WayForPay у продакшені: активація магазину і документи, вимоги до сайту, env у Vercel, потік оплати/вебхука/повернення, чекліст запуску |
| [admin-console.md](admin-console.md) | Адмін-консоль (`/zooprofiadmin`): доступ, замовлення, товари, промо |
| [testing-new-features.md](testing-new-features.md) | Інструкція для команди: як перевіряти нові функції перед merge в `main` |

## Інтеграції та архітектура

| Документ | Про що |
|---|---|
| [supabase-connection-and-changes.md](supabase-connection-and-changes.md) | Як фронтенд підключений до Supabase і що змінювалося під час інтеграції |
| [zooprofi-excel-sync.md](zooprofi-excel-sync.md) | Архітектура синхронізації Excel / OneDrive ↔ Supabase |
| [zooprofi-image-hosting.md](zooprofi-image-hosting.md) | Вибір і нотатки щодо хостингу зображень товарів |

## Плани та продуктова документація

| Документ | Про що |
|---|---|
| [zooprofi-spec-and-roadmap.md](zooprofi-spec-and-roadmap.md) | Специфікація платформи e-commerce і дорожня карта |
| [roadmap.md](roadmap.md) | Покроковий roadmap розробки |
| [zooprofi-seo.md](zooprofi-seo.md) | SEO-стратегія, шаблони та пропозиції |
| [typography-design-plan.md](typography-design-plan.md) | План типографіки та дизайну (2026) |

> Деякі плани в цій теці історичні (описують рішення на момент написання). Актуальний стан продакшену — у `health-and-monitoring.md`, `wayforpay-production.md` і кореневому `README.md`.
