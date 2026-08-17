# Zooprofi — Pet Products E-Commerce Platform: Project Spec & Roadmap

## 0. Cleaned-up idea

> **Zooprofi** is an e-commerce website selling pet products — cat food, dog food, toys, accessories, and general zoo/pet supplies.
>
> - **Database & Auth**: built on **Supabase** (Postgres + Auth + Storage + Realtime).
> - **Inventory integration**: the product catalog is **dynamically linked** to an **Excel spreadsheet stored in OneDrive** — staff who are comfortable with Excel can manage stock/pricing there, and it stays in sync with the live `products` table in the database.
> - **Admin panel**: a protected area for **store admins/staff** to manage products, orders, and users, separate from the regular customer-facing storefront.

---

## 1. Recommended Tech Stack

| Layer | Pick | Why |
|---|---|---|
| Frontend | **Next.js (App Router) + TypeScript + Tailwind CSS** | Unlike a pure SPA, Next.js gives you server-rendered/static product pages — essential for e-commerce SEO (Google needs to index product pages) and fast first paint on mobile. |
| UI components | **shadcn/ui** | Copy-in components you own and can restyle for a pet-store brand identity (playful, warm), no heavy UI-kit lock-in. |
| Backend/DB/Auth | **Supabase** (managed Postgres + Auth + Storage + Realtime + Edge Functions) | One platform covers database, authentication, file storage (product images), row-level security, and serverless functions — minimal infrastructure to run yourself. |
| Payments | **WayForPay / LiqPay / Fondy** (Ukrainian gateways) as primary, **Stripe** only if you incorporate a business entity in a Stripe-supported country | Stripe does not currently onboard merchants registered in Ukraine directly — Ukrainian businesses selling to Ukrainian customers generally use a local gateway (card payments, Apple Pay/Google Pay, installments) instead. Keep payment logic behind an internal `PaymentProvider` interface so you can add Stripe later without a rewrite if you register abroad. |
| Search & filtering | **Postgres full-text search + `pg_trgm`** (built into Supabase) to start; **Meilisearch** or **Algolia** later if catalog grows large and you need typo-tolerant instant search | Free and "good enough" for a catalog of a few thousand SKUs; upgrade only if search quality becomes a bottleneck. |
| Images/CDN | **Supabase Storage** (with its CDN) for product photos | Keeps images in the same platform/permission model as the rest of the data. |
| Excel/OneDrive sync | **Microsoft Graph API** + a small **sync service** (Node.js, deployed as a scheduled job or Supabase Edge Function) | See Section 2 — this is the most non-standard piece and has real platform constraints worth knowing up front. |
| Transactional email | **Resend** or **SendGrid** (free tiers) for order confirmations, password resets (Supabase Auth can also send these directly) | |
| Hosting | **Vercel** (frontend) + **Supabase Cloud** (managed backend) | Near-zero ops for a store of this size; both have generous free/low tiers to start, scale with traffic. |
| Admin panel | Same Next.js app, `/admin` route group, gated by role | See Section 4 — no separate app needed unless the admin surface grows very large. |

This stack keeps monthly cost close to **$0–25** at low traffic (Supabase and Vercel free tiers), scaling with usage as the store grows — no Docker host to babysit unless you deliberately choose to self-host Supabase later.

---

## 2. The Excel/OneDrive ↔ Supabase integration: what's actually true in 2026

This is the part most likely to trip you up, so a few load-bearing facts first:

### Critical constraint: personal vs. business OneDrive
Microsoft Graph's **Excel workbook API** (`/workbook/worksheets`, `/workbook/tables/{id}/rows`, etc. — the API that lets you read/write individual rows and cells) is **officially only supported for OneDrive for Business and SharePoint**, not personal/consumer OneDrive accounts. Microsoft has stated this remains the case with no published timeline to change it. This one fact determines your whole integration design:

- **If the spreadsheet lives in OneDrive for Business / SharePoint** (i.e., the store has a Microsoft 365 Business/organizational account): you get the full, elegant API — read/write individual table rows, near-real-time **webhooks** (Graph change notifications) when the file is edited, no need to touch the raw file.
- **If it's a personal Microsoft/OneDrive account**: the workbook/table/cell endpoints are unsupported. The practical workaround is to download the raw `.xlsx` file via the plain **file content API**, parse it locally (e.g., with `exceljs` or `openpyxl`), diff it against the database, then re-upload the modified file. This works but is coarser-grained (whole-file swap, poll-based, no live webhook) and risks conflicts if someone has the file open in Excel Desktop.

**Recommendation**: if this integration matters to the business, budget for a Microsoft 365 Business Basic subscription (~$6/user/month) so the spreadsheet sits in OneDrive for Business — it upgrades you from "polling a file" to a "real, event-driven sync."

### Sync architecture (assuming OneDrive for Business)
1. **Azure AD app registration** in the Microsoft Entra portal, with delegated or application permissions (`Files.ReadWrite.All`) — needed to call Graph on behalf of the store's Microsoft account.
2. **Excel → Supabase (inbound)**: the spreadsheet has one Excel Table (e.g., named `Products`) with columns matching the product schema (SKU, name, category, price, stock, description, image URL, etc.).
   - Register a **Graph webhook subscription** on the workbook file. Whenever it changes, Graph POSTs a notification to your sync endpoint (a Supabase Edge Function or small Node service).
   - On notification, read the table's rows (`GET .../workbook/tables/Products/rows`), diff against `products` by SKU, and `upsert` into Supabase.
   - Because Graph subscriptions expire (max ~a few days), also run a **fallback poll** (e.g., hourly) that re-reads the table in case a webhook was missed.
3. **Supabase → Excel (outbound)**: when an order is placed and `stock_qty` changes in the database, a **Postgres trigger** (or Supabase Database Webhook) fires an Edge Function that `PATCH`es the matching row's stock cell back in the Excel table, so warehouse staff always see current stock in the spreadsheet they're used to.
4. **Conflict handling**: give every row an `updated_at`/`source` pair (`'excel'` or `'app'`). On conflict, last-write-wins by timestamp, but log every overwrite to a `sync_log` table so an admin can review and manually fix anything that looks wrong. Never silently drop a change.

```
   [Excel workbook in OneDrive for Business]
                  |  ^
   (Graph webhook)|  |(Graph row PATCH)
                  v  |
        [Sync service / Edge Function] ---- writes ----> [sync_log table]
                  |  ^
     (upsert)     |  |(Postgres trigger on stock change)
                  v  |
             [Supabase: products table]
                  |
                  v
         [Next.js storefront + Admin panel]
```

### Bottom line
Treat the Excel integration as an **importer/exporter behind an interface**, not the source of truth itself — the Supabase `products` table is the single source of truth the website reads from; Excel is a convenient, familiar *editing surface* that stays synced to it, not a second database.

---

## 3. Database schema (Supabase / Postgres)

| Table | Key columns | Notes |
|---|---|---|
| `profiles` | `id` (FK → `auth.users`), `full_name`, `phone`, `role` (`customer` / `manager` / `admin`), `created_at` | Extends Supabase Auth users with app-specific fields and the role used for RLS. |
| `categories` | `id`, `name`, `slug`, `parent_id`, `pet_type` (`cat`/`dog`/`small_pet`/`bird`/`aquatic`/...) | Self-referencing for subcategories (e.g., Dog → Dog Food → Dry Food). |
| `brands` | `id`, `name`, `logo_url` | |
| `products` | `id`, `sku`, `name`, `slug`, `description`, `category_id`, `brand_id`, `price`, `compare_at_price`, `currency`, `stock_qty`, `attributes` (jsonb: weight, age group, flavor, size), `images` (array of Storage URLs), `is_active`, `source` (`manual`/`excel_sync`), `updated_at` | `attributes` as `jsonb` avoids constant schema migrations as new pet-product types are added. |
| `carts` / `cart_items` | per-user or per-session cart | Can also be handled client-side/local-storage pre-checkout if you want to keep it simple initially. |
| `orders` | `id`, `user_id`, `status`, `total`, `currency`, `shipping_address` (jsonb), `payment_provider`, `payment_status`, `created_at` | |
| `order_items` | `order_id`, `product_id`, `qty`, `unit_price_at_purchase` | Snapshot price at purchase time, don't rely on live `products.price`. |
| `reviews` | `product_id`, `user_id`, `rating`, `comment`, `created_at` | Optional but good for trust/SEO. |
| `sync_log` | `id`, `product_id`, `direction` (`excel_to_db`/`db_to_excel`), `changed_fields`, `conflict` (bool), `synced_at` | Audit trail for the Excel integration — essential for debugging "why did this price change." |
| `admin_audit_log` | `id`, `actor_id`, `action`, `target_table`, `target_id`, `created_at` | Who changed what in the admin panel. |

### Row-Level Security (RLS) sketch
- `products`: public `SELECT` where `is_active = true`; `INSERT`/`UPDATE`/`DELETE` restricted to `role IN ('admin','manager')`.
- `orders`/`order_items`: a user can `SELECT`/`INSERT` only rows where `user_id = auth.uid()`; admins/managers can see all.
- `profiles`: a user can read/update their own row; only `admin` can change another user's `role`.
- `sync_log`/`admin_audit_log`: readable only by `admin`/`manager`.

---

## 4. Admin panel

No separate application needed — a `/admin` route group in the same Next.js app, gated by:
1. Supabase Auth session check (middleware) — redirect to login if unauthenticated.
2. Role check against `profiles.role` — redirect/403 if not `admin` or `manager`.
3. RLS as the actual security boundary (never trust the frontend gate alone — a user who found the URL should still be blocked by Postgres RLS if they call the API directly).

**Admin panel features:**
- Product CRUD (create/edit/deactivate), with a visible **"synced from Excel" badge** and a manual **"re-sync now"** button per product.
- Order management: view/update order status, view customer + shipping info.
- User management: view customers, promote a `customer` to `manager` (only `admin` role can do this).
- **Sync log viewer**: see recent Excel ↔ DB syncs, flagged conflicts, and a one-click "accept database value" / "accept Excel value" resolver.
- Basic analytics: sales over time, top-selling products, low-stock alerts.

`manager` vs `admin` distinction: managers handle day-to-day catalog/orders; only `admin` manages user roles and sync/integration settings — worth having two tiers from day one rather than one flat "admin" role, since it's a cheap decision now and painful to retrofit later.

---

## 5. Step-by-Step Roadmap

**Phase 0 — Foundations**
- Create Supabase project (Postgres, Auth, Storage enabled), init Next.js + Tailwind + shadcn/ui repo, connect to Vercel for preview deploys.
- Define the schema from Section 3 as SQL migrations (Supabase CLI), including RLS policies from day one — retrofitting RLS onto a live table is much more error-prone than building it in.

**Phase 1 — Auth & roles**
- Supabase Auth: email/password + optional Google/Facebook OAuth for customers.
- `profiles` table auto-created via a Postgres trigger on `auth.users` insert, default `role = 'customer'`.
- Build the `/admin` middleware gate; manually promote your own account to `admin` via SQL for initial access.

**Phase 2 — Product catalog core**
- `categories`, `brands`, `products` tables; product listing page (grid, filter by category/pet type/brand/price), product detail page.
- Image upload to Supabase Storage; basic full-text search bar.
- Seed ~20–30 real products manually to validate the schema before wiring up Excel.

**Phase 3 — Cart & checkout**
- Cart (client-side or `cart_items` table), checkout flow, `orders`/`order_items` creation.
- Integrate a Ukrainian payment gateway (WayForPay/LiqPay/Fondy) sandbox first; add Stripe later only if/when a foreign entity is set up.
- Order confirmation email via Resend/SendGrid or Supabase Auth's email sending.

**Phase 4 — Admin panel v1**
- Product CRUD, order list/status updates, basic user list.
- `admin_audit_log` writes on every mutating admin action.

**Phase 5 — Excel/OneDrive integration**
- Decide personal vs. Business OneDrive (see Section 2) — this decision gates everything else in this phase.
- Register the Azure AD app, get Graph API credentials, build the read side first (Excel → Supabase, one-directional) and test thoroughly with a real spreadsheet.
- Add the write-back side (Supabase → Excel) for stock updates.
- Build the `sync_log` viewer and conflict resolver in the admin panel.
- Add the webhook subscription + fallback polling job (only relevant for the Business OneDrive path).

**Phase 6 — Polish, SEO, and trust**
- Product reviews, related-products, recently-viewed.
- SEO: server-rendered metadata, sitemap, structured data (`Product` schema.org markup) for Google Shopping-style rich results.
- Low-stock alerts to admins; abandoned-cart email (optional, later).

**Phase 7 — Launch hardening**
- Backups: Supabase automated backups (available on paid tiers) or your own `pg_dump` schedule.
- Rate limiting on public endpoints, basic monitoring/alerting (e.g., Vercel + Supabase built-in logs, or a free tier of Sentry).
- Load-test checkout flow before any promotional traffic spike.

---

## 6. Things to double-check before you build

- **Confirm which kind of OneDrive account** the spreadsheet will actually live in (personal vs. Microsoft 365 Business/SharePoint) before designing the sync — it changes the entire integration approach (Section 2). This is the single highest-impact unknown in this whole plan.
- **Payment provider reality check**: verify current Stripe eligibility for your business's country of registration close to build time, and get a merchant account with a local Ukrainian gateway sorted early — payment provider approval can take longer than the rest of Phase 3 combined.
- **Azure AD admin consent**: if the Microsoft account is part of an organization (not a fresh personal tenant), your app registration's permissions may need IT/admin approval before Graph API calls will work — don't assume instant access.
- **RLS is your real security boundary**, not the Next.js `/admin` route check — test by calling the Supabase REST/GraphQL API directly as a non-admin user and confirming it's actually blocked, not just hidden in the UI.
- **GDPR/Ukrainian data-protection basics** apply here in a way they wouldn't for a 2-user hobby project — you're storing real customers' names, addresses, and payment metadata. Have a privacy policy, and don't store raw card numbers yourself (let the payment gateway handle PCI scope).
- Treat the Excel sync as **fragile by design** even on the Business OneDrive path (webhooks expire, network hiccups) — the fallback poll and `sync_log` audit trail exist specifically so a missed sync is visible and recoverable, not silent.
