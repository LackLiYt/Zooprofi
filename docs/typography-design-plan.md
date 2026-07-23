# Zooprofi Typography & Design Plan (2026)

## 1. Font Strategy

### Current: Geist Sans + Geist Mono
- Single sans family, limited Cyrillic optimization, no display/body contrast
- No type scale — ad-hoc Tailwind sizes everywhere

### Recommended: **Inter** (body/UI) + **Poppins** (headings/display)

| Role | Font | Why |
|------|------|------|
| Body / UI | **Inter** (variable) | Neo-grotesque, tall x-height, excellent Cyrillic/Ukrainian support, industry standard for UI (GitHub, Figma). ~70KB WOFF2 for 2 weights. |
| Headings / Display | **Poppins** (variable) | Geometric sans, friendly rounded shapes good for pet brand. Cyrillic fork available. Strong contrast with Inter. |
| Monospace | **JetBrains Mono** (optional, keep Geist Mono or remove) | Rarely used — only for code if needed. |

### Why not keep Geist?
- Single-family lacks heading/body contrast
- Less tested for Cyrillic UI text
- Poppins+Inter is most proven e-commerce pairing in 2026 research

### Font loading (next/font/google)
```ts
// layout.tsx
const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin', 'cyrillic'],
})

const poppins = Poppins({
  variable: '--font-poppins',
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600', '700', '800'],
})
```

---

## 2. Fluid Type Scale (CSS Custom Properties)

Replace ad-hoc sizes with systematic fluid scale using `clamp()`.

```
--text-xs:   clamp(0.75rem, 0.7rem + 0.25vw, 0.8125rem);   /* 12-13px */
--text-sm:   clamp(0.875rem, 0.8rem + 0.3vw, 0.9375rem);   /* 14-15px */
--text-base: clamp(1rem, 0.9rem + 0.5vw, 1.125rem);        /* 16-18px */
--text-lg:   clamp(1.125rem, 1rem + 0.75vw, 1.375rem);     /* 18-22px */
--text-xl:   clamp(1.25rem, 1rem + 1.25vw, 1.625rem);      /* 20-26px */
--text-2xl:  clamp(1.5rem, 1.25rem + 1.75vw, 2rem);        /* 24-32px */
--text-3xl:  clamp(1.875rem, 1.5rem + 2.5vw, 2.5rem);      /* 30-40px */
--text-4xl:  clamp(2.25rem, 1.75rem + 3.5vw, 3.25rem);     /* 36-52px */
--text-5xl:  clamp(2.75rem, 2rem + 4.5vw, 4rem);           /* 44-64px */
--text-6xl:  clamp(3.25rem, 2.25rem + 5.5vw, 4.75rem);     /* 52-76px */
```

### Ratio: 1.25 (Major Third)
- H1 = 2.44rem base (~39-48px fluid)
- H2 = 1.95rem base (~31-38px fluid)
- H3 = 1.56rem base (~25-30px fluid)
- H4 = 1.25rem base (20-24px fluid)
- Body = 1rem base (16-18px fluid)
- Small = 0.875rem base (14-15px fluid)

### Tailwind v4 integration
```css
/* globals.css @theme */
--font-sans: var(--font-inter);
--font-heading: var(--font-poppins);
--text-xs: clamp(0.75rem, 0.7rem + 0.25vw, 0.8125rem);
--text-sm: clamp(0.875rem, 0.8rem + 0.3vw, 0.9375rem);
--text-base: clamp(1rem, 0.9rem + 0.5vw, 1.125rem);
/* etc */
```

---

## 3. Logo Sizing

### Current
- Header: `width={113} height={36}` → `h-9` (36px)
- Footer: `width={170} height={54}` → `h-10` (40px)

### Target
- **Header desktop**: `h-14` (56px) — 55% increase, proper brand presence
- **Header mobile**: `h-12` (48px) — minimum tap target size
- **Footer**: `h-14` (56px) — match header

### Logo SVG
Current logo has viewBox `0 0 113 36` with embedded PNG base64. If clarity degrades at larger sizes, prefer:
- Clean SVG rebuild as proper vector paths (no embedded raster)
- Or replace with higher-res PNG source

---

## 4. Text Size Improvements (by page)

### Globals (layout.tsx)
| Element | Current | Target |
|---------|---------|--------|
| Header nav category links | `text-sm` (14px) | `text-sm` (keep, fine for UI) |
| Header phone | `text-sm` | `text-sm` (keep) |
| Footer headings | `text-sm` | `text-base` (16px) |
| Footer links | `text-sm` | `text-sm` / `text-base` mix |
| Footer copyright | `text-xs` (12px) | `text-sm` (14px) |
| Footer phone | `text-lg` → `font-semibold text-lg` | `text-xl` |

### Home Page (page.tsx)
| Element | Current | Target |
|---------|---------|--------|
| Hero discount badge | `text-4xl md:text-6xl` | Fluid `text-5xl` (44-64px) |
| Hero H1 | `text-3xl md:text-4xl lg:text-5xl` | Fluid `text-4xl` or `text-5xl` |
| Hero subtitle | `text-base md:text-lg` | `text-lg` fluid |
| Section headings (Хіти, Акції, etc.) | `text-2xl md:text-[28px]` | Fluid `text-3xl` |
| Feature card titles | `text-lg` | `text-xl` |
| Feature card text | `text-sm` | `text-base` |
| Brand names in grid | `text-lg font-semibold` | `text-lg` → `text-xl` |
| Review text | `text-sm` (14px) | `text-base` (16-18px) |
| CTA buttons | `text-sm font-semibold` | `text-base font-semibold` |

### Product Card (product-card.tsx)
| Element | Current | Target |
|---------|---------|--------|
| SKU label | `text-xs` (12px) | `text-xs` (keep) |
| Product name | `text-sm font-medium` (14px) | `text-base font-medium` (16px) |
| Price | `font-semibold text-gray-900` | `text-base` or `text-lg` |
| Discount badge | `text-xs` (12px) | `text-sm` (14px) |
| Compare-at price | `text-xs` (12px) | `text-sm` (14px) |

### Product Detail (products/[slug]/page.tsx)
| Element | Current | Target |
|---------|---------|--------|
| Product name H1 | `text-2xl font-bold` | `text-3xl` or `text-4xl` |
| Price | `text-3xl font-bold` | `text-4xl font-bold` |
| Compare-at | `text-lg` (18px) | `text-xl` |
| Description | `text-muted-foreground` (14px default) | `text-base` |
| Specs dt/dd | `text-sm` | `text-base` |
| Reviews section title | `text-xl font-semibold` | `text-2xl` |

### Cart Page
| Element | Current | Target |
|---------|---------|--------|
| Page title | `text-2xl font-bold` | `text-3xl` |
| Item name | `font-medium` | `text-lg font-semibold` |
| Item price | `text-sm` | `text-base` |
| Qty buttons | `text-sm` | `text-base` |
| Total label | `text-lg font-semibold` | `text-xl font-semibold` |
| Checkout button | `text-sm font-medium` | `text-base font-semibold` |

### Checkout Page
| Element | Current | Target |
|---------|---------|--------|
| Page title | `text-2xl font-bold` | `text-3xl` |
| Form labels | `text-sm font-medium` | `text-base font-medium` |
| Form inputs | `text-sm` | `text-base` |
| Order summary heading | `font-semibold` | `text-lg font-semibold` |
| Order line items | `text-sm` | `text-base` |
| Submit button | `text-sm font-medium` | `text-base font-semibold` |

### Search Page
| Element | Current | Target |
|---------|---------|--------|
| Search input | `text-sm` | `text-base` |
| Search button | `text-sm font-medium` | `text-base font-semibold` |
| Results count | `text-muted-foreground` | `text-base` |
| Pagination | `text-sm` | `text-base` |

---

## 5. Line Height & Spacing

Consistent spacing tokens to add:

```
--leading-tight:   1.15;   /* headings */
--leading-snug:    1.3;    /* small headings */
--leading-normal:  1.5;    /* body text */
--leading-relaxed: 1.625;  /* long-form */

--tracking-tight:  -0.025em;  /* headings */
--tracking-normal: 0em;       /* body */
--tracking-wide:   0.05em;    /* uppercase labels */
```

Pricing font weight: current `font-semibold` → use `font-bold` for prices to match e-commerce convention (highest visual priority after CTA).

---

## 6. Responsive / Mobile Considerations

| Concern | Current State | Target |
|---------|-------------|--------|
| Body min size | Some `text-sm` (14px) on mobile | Everywhere >= 16px (`text-base` equivalent) |
| Tap targets (44x44px) | Header icons are ~20px with small padding | Ensure min 44x44 clickable area via `p-3` |
| Heading scaling | Manual breakpoint overrides | Fluid via clamp() — no breakpoints needed |
| Line length | Not controlled | Max-width `max-w-prose` (65ch) on product descriptions |
| Checkout forms | `text-sm` inputs | `text-base` inputs (prevents iOS auto-zoom) |

### Mobile-specific checks
- Header logo: `h-12` (48px) on mobile, `h-14` (56px) on desktop
- Category nav hidden on mobile — hamburger menu future improvement
- Search input on mobile opens `/search` page (keep, but make input text `text-base`)

---

## 7. Weight/Font Variation Strategy

Create clear hierarchy via weight progression:

| Role | Font | Weight |
|------|------|--------|
| Hero heading (H1) | Poppins | 700 (Bold) or 800 (ExtraBold) |
| Section heading (H2) | Poppins | 600 (SemiBold) |
| Card title / H3 | Inter | 600 (SemiBold) |
| Body text | Inter | 400 (Regular) |
| Price (primary) | Inter | 700 (Bold) |
| Price (compare/sale) | Inter | 400 (Regular) with line-through |
| Caption / meta | Inter | 400 (Regular) at text-sm |
| CTA buttons | Inter | 600 (SemiBold) |
| Nav links | Inter | 500 (Medium) |

---

## 8. Implementation Files

| # | File | Change |
|---|------|--------|
| 1 | `src/app/layout.tsx` | Swap Geist → Inter + Poppins fonts, update CSS variables |
| 2 | `src/app/globals.css` | Add fluid type scale tokens, heading font var, spacing tokens |
| 3 | `src/app/layout.tsx` | Increase logo to `h-14` header / `h-14` footer, adjust width prop |
| 4 | `public/Logo.svg` | Clean SVG vector rebuild (or higher-res raster) for larger rendering |
| 5 | `src/app/page.tsx` | Bump all text sizes per table above |
| 6 | `src/app/products/[slug]/page.tsx` | Bump product page text sizes |
| 7 | `src/app/cart/page.tsx` | Bump cart text sizes |
| 8 | `src/app/checkout/page.tsx` | Bump checkout text sizes, change input sizes to `text-base` |
| 9 | `src/app/search/page.tsx` | Bump search text sizes |
| 10 | `src/components/product-card.tsx` | Bump card text sizes |
| 11 | `src/app/categories/[slug]/page.tsx` | Bump category page text (check if exists) |

---

## 9. Performance Impact

| Metric | Current | After |
|--------|---------|-------|
| Font file size | Geist Sans ~50KB + Geist Mono ~30KB | Inter variable ~45KB + Poppins ~50KB |
| Font load count | 2 families (3 files) | 2 families (2 variable files) |
| HTTP requests (fonts) | 2-3 | 2 |
| FCP / LCP impact | Neutral | Slightly better (Inter subset optimizations) |

Variable fonts keep total weight under 100KB for full weight spectrum.

---

## 10. Research Sources

- [Shopify Font Pairings 2026](https://shopifont.app/shopify-font-pairings) — Inter+Inter single-family (70KB), Poppins+Inter (95KB)
- [FontCast Best E-commerce Fonts 2026](https://fontcast.app/fonts/for/ecommerce) — Poppins, Montserrat, Open Sans, Lato
- [eComm.design Analysis of 10,000+ Stores](https://ecomm.design/best-fonts-for-ecommerce) — Sans-serif dominant for e-commerce
- [MADGoodDesigns Inter Pairing Guide](https://madegooddesigns.com/inter-font-pairing/) — Inter+Poppins strongest sans-sans pairing
- [CSS Typography Best Practices 2026](https://thecrit.co/resources/css-typography-best-practices) — clamp() fluid scales
- [Web Font Size Guide 2026](https://madegooddesigns.com/web-font-size-guide/) — 16px min body, 1.25 type scale
- [Enerpize UX Trends 2026](https://www.enerpize.com/hub/future-of-ecommerce) — mobile-first, thumb nav, 16px+ body
- [Shift8 E-commerce Best Practices 2026](https://shift8web.ca/ecommerce-web-design-best-practices-in-2026/) — speed, mobile UX, visual hierarchy
- [OptiMonk Top 10 UX Trends 2026](https://www.optimonk.com/ecommerce-ux-trends) — animation, typography, personalization
