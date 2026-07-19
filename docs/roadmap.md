# Zooprofi — Step-by-Step Roadmap

## ✅ Done

### Phase 0: Foundation
- [x] Figma design analyzed (layout, colors, components)
- [x] Supabase schema applied (12 tables, RLS, triggers, auto-profile)
- [x] Seed data loaded (8 brands, 10 categories, 18 products)
- [x] DB connection via `@supabase/ssr` (server + browser + middleware clients)
- [x] Product list fetches `avg_rating` from reviews aggregate
- [x] Product card shows real SKU + dynamic star rating
- [x] Old unused tables (`tovars`, `zamovlena`) dropped

### Phase 1: Brand & Design
- [x] Brand color `#F7A823` set in CSS (`globals.css`)
- [x] SVG icon system created (`src/components/icons.tsx`)
- [x] Logo components: `LogoZooprofi` (square badge) + `LogoHorizontal` (wordmark)
- [x] Logo placed in header (`<LogoZooprofi>`) + footer (`<LogoHorizontal>`)
- [x] Accessibility: dark text (`#2F3640`) on brand bg instead of white (contrast fix)
- [x] Header/footer/buttons/badges all use `text-text-on-brand`

### Phase 2: Map & Locations
- [x] 4 Lviv stores in `src/data/locations.ts` (coords, ratings, hours, features)
- [x] Interactive map section with OpenStreetMap embed + all markers
- [x] Clickable location cards: open/closed status, star rating, address, phone, hours
- [x] Google Maps directions + "Open in Google Maps" links
- [x] Features section bg softened to `bg-brand-light/40` (matches Figma)

### Phase 3: Reviews Infrastructure
- [x] `GET /api/reviews/google?placeId=...` — Google Places API proxy
- [x] Returns: name, rating, totalRatings, individual reviews

---

## 📋 Remaining Steps (Priority Order)

### Step 1 — Real Product Images

Seed data references placeholder paths like `/img/products/rc-maxi-adult.jpg`. No actual images exist.

**Do this:**
- Upload real product photos to `public/img/products/`
- Or use placeholder service like `https://placehold.co/400x400/F7A823/white?text=RC+Maxi`

### Step 2 — Google Reviews: Live Data

API route exists but needs a key.

**Do this:**
1. Go to https://console.cloud.google.com/apis/credentials
2. Enable **Places API** (旧 Google Places API)
3. Create API key, restrict to Place Details
4. Add to `.env.local`: `GOOGLE_PLACES_API_KEY=your_key_here`
5. Replace placeholder `googlePlaceId` values in `src/data/locations.ts` with real Place IDs
6. Build a `<GoogleReviewsSection>` component that calls `/api/reviews/google` and displays reviews on homepage

To find Place IDs: https://developers.google.com/maps/documentation/places/web-service/place-id

### Step 3 — Hero Section: Real Content

Hero banner has gradient boxes instead of product images.

**Do this:**
- Replace placeholder `<div>` gradients with actual product images (or `next/image` with placeholder blur)
- Add carousel functionality (swiper/embla) or keep static layout

### Step 4 — Cart → Order Flow

Cart is localStorage-only. Need to persist to DB on checkout.

**Do this:**
1. On "Оформити замовлення" click:
   - If logged in → create row in `public.carts`, items in `public.cart_items`
   - Create `public.orders` + `public.order_items`
   - Clear localStorage cart
2. If guest → store in `session_id` column, prompt login at checkout
3. Add order confirmation page with status

### Step 5 — Auth UI

Routes exist (`/login`, `/auth/callback`) but need UI.

**Do this:**
1. Build login form with email + password (Supabase auth)
2. Add Google OAuth button
3. Auth callback page handles session
4. Add "My Orders" page for logged-in users
5. Add profile page with order history

### Step 6 — Admin Panel

Routes exist: `/admin`, `/admin/products`, `/admin/orders`, `/admin/users`, `/admin/sync`

**Do this:**
1. Auth guard: redirect non-admin to login
2. Products table with CRUD (edit name, price, stock, toggle active)
3. Orders list with status management
4. Excel sync page: upload XLSX → `sync_log` entries

### Step 7 — Ivano-Frankivsk Locations

When new stores open, just append to the array in `src/data/locations.ts`:

```ts
{
  id: 'if-st1',
  name: 'Zooprofi',
  address: 'вулиця ...',
  lat: 48.9226,
  lng: 24.7111,
  rating: 0,
  reviewCount: 0,
  hours: { open: '09:00', close: '19:00' },
  features: [],
  googlePlaceId: '',
  imageUrl: null,
}
```

Map updates automatically — re-center if needed in the iframe `bbox` param.

---

## SVG System Reference

### Where SVGs live

| File | Contents |
|---|---|
| `src/components/icons.tsx` | All reusable SVG components |
| `public/` | Static SVG files (future use) |

### How to add a new SVG icon

**Option A — Inline component** (preferred, typed, styleable):

```tsx
// In src/components/icons.tsx
export function IconDog({ size = 24, className, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className={className}
      {...props}
    >
      <circle cx="12" cy="7" r="4" />
      <path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
    </svg>
  )
}
```

Usage: `<IconDog size={32} className="text-brand" />`

**Option B — Static file** (for large/complex SVGs):

1. Save as `public/icons/dog.svg`
2. Use: `<img src="/icons/dog.svg" alt="Dog" className="h-6 w-6" />`
3. Or use `next/image`: `<Image src="/icons/dog.svg" alt="Dog" width={24} height={24} />`

### Replacing nav category emojis with SVG icons

The category nav in the header uses emoji (`🐶`, `🐱`, etc). To replace with custom SVGs:

1. Add icon components to `icons.tsx`
2. Update `categories` array in `layout.tsx` to reference components instead of emoji strings
3. Render inline in the nav loop
