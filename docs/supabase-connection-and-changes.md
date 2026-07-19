# Zooprofi — Supabase Integration: Connection & Changes

## Overview

This document explains how the Zooprofi pet shop frontend connects to its Supabase backend, describes each component of the integration, and details every change made during the setup.

---

## 1. Supabase Project Connection

### 1.1 Credentials

Stored in `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=https://ddddzrqoffmnpdltcrkr.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_Ord3yFVCQWtykXdXGTjnIA_MxxhZXWE
```

| Variable | Value | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ddddzrqoffmnpdltcrkr.supabase.co` | API endpoint for all Supabase requests |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `sb_publishable_...` | Public anon key for client-side auth (RLS-enforced) |

### 1.2 Supabase Client Setup

Three client configurations exist, each for a different runtime context:

| File | Function | Context |
|---|---|---|
| `src/lib/supabase/server.ts` | `createClient()` | Server Components (RSC) & Server Actions |
| `src/lib/supabase/client.ts` | `createClient()` | Browser (Client Components) |
| `src/lib/supabase/proxy.ts` | `updateSession()` | Middleware (request/response interception) |

All use `@supabase/ssr` package for cookie-based auth session management.

#### Server Client (`server.ts`)
- Uses `createServerClient` from `@supabase/ssr`
- Reads/writes cookies via `next/headers` `cookies()`
- Called by all data-fetching functions (`getActiveProducts`, `getProductBySlug`, etc.)

#### Browser Client (`client.ts`)
- Uses `createBrowserClient` from `@supabase/ssr`
- No cookie management — browser handles cookies natively
- Used on pages that need real-time auth state (e.g., login, checkout)

#### Proxy/Middleware (`proxy.ts`)
- Wraps `updateSession()` to refresh auth session on every request
- Reads `request.cookies`, writes `response.cookies` to keep session alive

---

## 2. Database Schema (12 Tables)

Applied via migration `20260705000001_schema` through the Supabase MCP.

### 2.1 Custom Enums

```sql
user_role         → 'customer' | 'manager' | 'admin'
sync_direction    → 'excel_to_db' | 'db_to_excel'
product_source    → 'manual' | 'excel_sync'
order_status      → 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'
payment_provider  → 'wayforpay' | 'liqpay' | 'fondy' | 'stripe'
payment_status    → 'pending' | 'paid' | 'failed' | 'refunded'
```

### 2.2 Table Summary

| Table | Purpose | Key Relationships |
|---|---|---|
| `profiles` | Extended user profile (full_name, phone, role) | FK → `auth.users(id)`, auto-created on signup via trigger |
| `categories` | Product categories with hierarchy (parent_id) and pet_type | Self-referencing FK for subcategories |
| `brands` | Product brands | Referenced by `products.brand_id` |
| `products` | Core product catalog with SKU, price, stock, attributes, images | FK → categories, brands |
| `carts` | Shopping cart (user session or authenticated user) | FK → auth.users, session_id fallback |
| `cart_items` | Items in a cart (unique per product per cart) | FK → carts, products |
| `orders` | Customer orders with shipping, payment, status tracking | FK → auth.users |
| `order_items` | Line items within an order (snapshot of product at purchase) | FK → orders, products |
| `reviews` | Product ratings and comments (1-5 stars, unique per user+product) | FK → products, auth.users |
| `sync_log` | Excel import/export audit trail | References product_sku |
| `admin_audit_log` | Admin action logging | FK → auth.users |
| `webhook_subscriptions` | External webhook tracking | Standalone |

### 2.3 Row-Level Security (RLS)

All 12 tables have RLS enabled. Policies follow consistent patterns:

| Pattern | Tables | Rule |
|---|---|---|
| **Public read** | categories, brands, products | Active rows visible to all; staff sees inactive too |
| **Own data** | profiles, carts, cart_items, orders, order_items | User sees only their own |
| **Staff write** | categories, brands, products | manager/admin can INSERT/UPDATE/DELETE |
| **Customer insert** | orders, reviews | auth.uid() must match user_id |
| **Staff read-all** | sync_log, admin_audit_log, webhook_subscriptions | manager/admin only |

### 2.4 Triggers

| Trigger | Event | Action |
|---|---|---|
| `on_auth_user_created` | `AFTER INSERT ON auth.users` | Auto-creates profile row via `handle_new_user()` |
| `trg_*_updated_at` | `BEFORE UPDATE ON` categories/brands/products/carts/orders | Sets `updated_at = now()` |

---

## 3. Seed Data

Applied via migration `20260705000002_seed`.

### 3.1 Brands (8)

Royal Canin, Hill's, Acana, Orijen, Purina Pro Plan, Whiskas, Pedigree, Kitekat

### 3.2 Categories (10)

| Name | Slug | Pet Type |
|---|---|---|
| Сухий корм | dry-food | dog |
| Вологий корм | wet-food | dog |
| Ласощі | treats | dog |
| Іграшки | toys | dog |
| Засоби догляду | grooming | dog |
| Сухий корм | cat-dry-food | cat |
| Вологий корм | cat-wet-food | cat |
| Котячий туалет | cat-litter | cat |
| Аксесуари | accessories | dog |
| Вітаміни | vitamins | dog |

### 3.3 Products (18)

Including: dry dog food (Royal Canin, Hill's, Acana, Orijen, Purina), wet dog food, cat food (Royal Canin, Whiskas), treats (Royal Canin, Kitekat, Acana), and grooming (Hill's Dental).

Each product has:
- Unique `sku` (e.g. `RC-DRY-001`, `HS-DRY-001`)
- `compare_at_price` for discount display
- `attributes` JSONB (weight, protein, fat, breed_size, grain_free, etc.)
- `images` text array

---

## 4. Code Changes

### 4.1 `src/lib/queries/products.ts` — Average Rating in Product List

#### What Changed

**Before:** `getActiveProducts()` fetched product fields plus related category and brand, but no review data.

**After:** Added embedded aggregate query:
```ts
avg_rating:reviews(rating.avg())
```

This uses **postgREST embedded aggregate** syntax — it instructs the Supabase API to compute `AVG(rating)` across the `reviews` table (joined via FK `products.id → reviews.product_id`) and return it as `avg_rating` alongside product fields.

#### Why

- The product card needs to display star ratings (1-5)
- Previously `rating` was hardcoded to `5` — not real
- Fetches average in a single SQL query instead of N+1

#### Type Change

`ProductRow` interface gained:
```ts
avg_rating: number | null
```
`null` when product has zero approved reviews.

#### Product Detail Page (`getProductBySlug`)

Already computes average in JS:
```ts
const avgRating = product.reviews.length > 0
  ? product.reviews.reduce((s, r) => s + r.rating, 0) / product.reviews.length
  : null
```
This was unchanged — it fetches individual reviews (with `user:profiles(full_name)`) and computes client-side because the detail page needs the full review list anyway.

#### Data Flow

```
HomePage / SearchPage / CategoryPage
  → getActiveProducts()
    → supabase.from('products').select(`
         ..., avg_rating:reviews(rating.avg())
       `)
       → postgREST generates: SELECT p.*, (SELECT AVG(rating) FROM reviews WHERE product_id = p.id) AS avg_rating
  → ProductCard({ product: { ..., avg_rating } })
    → renders stars from product.avg_rating
```

### 4.2 `src/components/product-card.tsx` — SKU & Dynamic Rating

#### Change 1: Interface — SKU replaces ID

**Before:**
```ts
interface ProductCardProps {
  product: {
    id?: number | string
    rating?: number
    // ...
  }
}
```

**After:**
```ts
interface ProductCardProps {
  product: {
    sku: string
    avg_rating: number | null
    // ...
  }
}
```

Removed `id` and `rating` (optional, unused), added `sku` (required) and `avg_rating` (nullable).

#### Change 2: Article Number

**Before:** `const articleId = product.id ? String(product.id).padStart(7, '0') : '0000000'`
- Generated fake article number from database primary key
- Not meaningful to customers or staff

**After:** `const articleId = product.sku`
- Displays real SKU like `RC-DRY-001`
- Matches what staff see in Excel sync, invoices, and inventory

#### Change 3: Star Rating

**Before:** `const rating = product.rating ?? 5`
- Defaulted to 5 stars — dishonest for products without reviews

**After:** `const rating = product.avg_rating ?? 0`
- Shows real average from reviews
- Displays 0 stars (no fill) when product has no reviews

#### Star Rendering Logic (unchanged)
```tsx
{Array.from({ length: 5 }).map((_, j) => (
  <svg fill={j < Math.floor(rating) ? 'currentColor' : 'none'} ... />
))}
```
- `Math.floor(rating)` converts e.g. `4.3` → `4` filled stars
- Empty/zero shows 0 filled stars (all outlines)

---

## 5. Database Changes via MCP

### 5.1 Schema Migration

First attempt failed with two errors:
1. `text search configuration "ukrainian" does not exist` — no Ukrainian FTS locale in this Supabase project. Removed the FTS index line.
2. `CREATE POLICY IF NOT EXISTS` syntax not supported — this was replaced with `DROP POLICY IF EXISTS` + `CREATE POLICY` (without IF NOT EXISTS).

### 5.2 Seed Migration

Inserted 18 products with realistic SKU, prices, attributes, and varied `compare_at_price` for discount display.

### 5.3 Cleanup

Dropped two old unused tables:
- `public.tovars` (0 rows, RLS-on)
- `public.zamovlena` (0 rows, RLS-on)

These were pre-existing in the Supabase project but never referenced by the Zooprofi codebase.

---

## 6. Architecture Diagram

```
Browser                         Next.js Server                   Supabase
──────                         ────────────                     ────────
                               
[HomePage] ───RSC──> getActiveProducts() ───> supabase.from('products')
  │                                                .select(.. + avg_rating)
  │                                                .eq('is_active', true)
  │                                                .range(0, 7)
  │                                                .returns<ProductRow[]>()
  │                                                  │
  │                               postgREST ────> SELECT with subquery AVG rating
  │                                                  │
  │                              JSON ←───────── [{ sku, name, price, avg_rating, ... }]
  │                              JSON ←───────── [{ sku, name, price, avg_rating, ... }]
  │
  └──> ProductCard({ product })
        ├── Артикул: product.sku          (e.g. "RC-DRY-001")
        ├── Stars: product.avg_rating     (e.g. 4.3 → 4 filled + 1 outline)
        └── Price: formatPrice(product.price, product.currency)

[Product Detail Page] ──> getProductBySlug(slug)
  ──> supabase.from('products')
       .select(.. + reviews(id, rating, comment, user:profiles(full_name)))
  ──> computes avgRating in JS from reviews[]
  ──> renders Schema.org JSON-LD with aggregateRating
```

---

## 7. Auth Flow

```
Request → Next.js Middleware
  → proxy.ts: updateSession()
    → supabase.auth.getUser() refreshes session
    → sets response cookies

  Server Component:
    → server.ts: createClient()
      → reads cookies via next/headers
      → supabase.auth.getUser() → authenticated user

  Client Component:
    → client.ts: createClient()
      → browser cookies handled automatically
      → supabase.auth.onAuthStateChange() for real-time UI updates
```

---

## 8. Cart Architecture

The cart system runs **client-side** with localStorage (no DB integration yet):

| Layer | File | Description |
|---|---|---|
| Context | `src/context/cart.tsx` | React Context + useReducer, persisted to `localStorage('zooprofi-cart')` |
| Provider | `src/components/providers.tsx` | Wraps entire app with `CartProvider` |
| Key | `productId` (number) | References product DB id |
| Items | `{ productId, slug, name, price, image, qty, maxQty }` | Snapshot for display/checkout |

Future migration path: when a user logs in, merge localStorage cart with `public.carts` + `public.cart_items` tables via a server action.

---

## 9. File Reference

| File | Role |
|---|---|
| `.env.local` | Supabase URL + anon key |
| `src/lib/supabase/server.ts` | Server-side Supabase client |
| `src/lib/supabase/client.ts` | Browser-side Supabase client |
| `src/lib/supabase/proxy.ts` | Middleware session refresh |
| `src/lib/queries/products.ts` | Product/category/brand queries with avg_rating |
| `src/components/product-card.tsx` | Card component with SKU + dynamic rating |
| `src/app/products/[slug]/page.tsx` | Product detail with review list + JSON-LD |
| `src/context/cart.tsx` | Client-side localStorage cart |
| `src/app/page.tsx` | Homepage showing product cards from DB |
| `src/app/categories/[slug]/page.tsx` | Category page listing products |
| `src/app/search/page.tsx` | Search/filter page with pagination |

---

## 10. Migration Summary

| Migration | Status | Content |
|---|---|---|
| `20260705000001_schema` | ✅ Applied | 12 tables, enums, RLS, triggers, auto-profile |
| `20260705000002_seed` | ✅ Applied | 8 brands + 10 categories + 18 products |
| `20260705000003_cleanup_old_tables` | ✅ Applied | Dropped `tovars`, `zamovlena` |
