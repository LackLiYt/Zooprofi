# Zooprofi — SEO Strategy, Templates & Suggestions

## 1. Core Principles

- Every product/category page = server-rendered (Next.js SSR/SSG) — Google must see content, not a loading spinner
- Unique title + description per page — no duplicates
- Structured data (JSON-LD) for rich snippets in search results
- Fast Core Web Vitals (LCP < 2.5s, FID < 100ms, CLS < 0.1)

---

## 2. Metadata Strategy

### 2.1 Root Layout (`app/layout.tsx`)

```ts
// app/layout.tsx
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: {
    default: 'Zooprofi — товари для тварин в Україні',
    template: '%s | Zooprofi',
  },
  description:
    'Корми, іграшки, аксесуари для котів, собак та інших улюбленців. Доставка по Україні.',
  openGraph: {
    siteName: 'Zooprofi',
    locale: 'uk_UA',
    type: 'website',
  },
}
```

### 2.2 Dynamic Pages (`generateMetadata`)

**Product page** (`app/products/[slug]/page.tsx`):

```ts
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProductBySlug(params.slug)
  return {
    title: `${product.name} — ${product.price} грн`,
    description: truncate(product.description, 155),
    openGraph: {
      images: [{ url: product.images[0], width: 800, height: 800 }],
    },
  }
}
```

**Category page** (`app/categories/[slug]/page.tsx`):

```ts
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = await getCategoryBySlug(params.slug)
  return {
    title: `${category.name} — купити в Україні`,
    description: `Широкий вибір ${category.name.toLowerCase()} для ваших улюбленців. ${category.productCount} товарів у наявності.`,
  }
}
```

### 2.3 Canonical URLs

Every page must have `<link rel="canonical" href={...} />` to prevent duplicate content from query params (`?page=2`, `?sort=price`).

```ts
// app/categories/[slug]/page.tsx
const canonical = `https://zooprofi.ua/categories/${params.slug}`

return (
  <>
    <link rel="canonical" href={canonical} />
    ...
  </>
)
```

---

## 3. JSON-LD Structured Data

### 3.1 Product (most important)

Inject into product detail page:

```ts
// app/products/[slug]/page.tsx
function productJsonLd(product: Product) {
  return {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: product.name,
    image: product.images,
    description: product.description,
    sku: product.sku,
    mpn: product.sku,
    brand: {
      '@type': 'Brand',
      name: product.brand_name,
    },
    category: product.category_name,
    offers: {
      '@type': 'Offer',
      url: `https://zooprofi.ua/products/${product.slug}`,
      priceCurrency: 'UAH',
      price: product.price,
      priceValidUntil: addMonths(new Date(), 6).toISOString(),
      itemCondition: 'https://schema.org/NewCondition',
      availability: product.stock_qty > 0
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      seller: {
        '@type': 'Organization',
        name: 'Zooprofi',
      },
    },
    aggregateRating: product.avgRating
      ? {
          '@type': 'AggregateRating',
          ratingValue: product.avgRating,
          reviewCount: product.reviewCount,
        }
      : undefined,
  }
}
```

Render via `<script type="application/ld+json" dangerouslySetInnerHTML={...} />`.

### 3.2 Organization (site-wide)

```ts
// app/layout.tsx
const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Zooprofi',
  url: 'https://zooprofi.ua',
  logo: 'https://zooprofi.ua/logo.png',
  contactPoint: {
    '@type': 'ContactPoint',
    telephone: '+380-XX-XXX-XX-XX',
    contactType: 'customer service',
    availableLanguage: ['Ukrainian'],
  },
  sameAs: [
    'https://facebook.com/zooprofi',
    'https://instagram.com/zooprofi',
  ],
}
```

### 3.3 BreadcrumbList (category + product pages)

```ts
function breadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: `https://zooprofi.ua${item.url}`,
    })),
  }
}
```

### 3.4 Review (on product page)

```ts
function reviewJsonLd(review: Review) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Review',
    reviewRating: {
      '@type': 'Rating',
      ratingValue: review.rating,
      bestRating: 5,
    },
    author: {
      '@type': 'Person',
      name: review.user_name,
    },
    datePublished: review.created_at,
    description: review.comment,
  }
}
```

---

## 4. Sitemap

```ts
// app/sitemap.ts
import type { MetadataRoute } from 'next'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://zooprofi.ua'

  const [categories, products] = await Promise.all([
    getCategories(),
    getActiveProducts(),
  ])

  const categoryUrls = categories.map((cat) => ({
    url: `${baseUrl}/categories/${cat.slug}`,
    lastModified: cat.updated_at,
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }))

  const productUrls = products.map((prod) => ({
    url: `${baseUrl}/products/${prod.slug}`,
    lastModified: prod.updated_at,
    changeFrequency: 'daily' as const,
    priority: 1.0,
  }))

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    ...categoryUrls,
    ...productUrls,
  ]
}
```

### Sitemap index

If > 50 000 URLs, split into `sitemap-products.xml`, `sitemap-categories.xml` and use a sitemap index. For a pet store starting out, a single sitemap is fine.

### robots.txt

```ts
// app/robots.ts
import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin/', '/api/'],
    },
    sitemap: 'https://zooprofi.ua/sitemap.xml',
  }
}
```

---

## 5. URL Structure

| Page | URL | Notes |
|---|---|---|
| Home | `/` | |
| Category | `/categories/[slug]` | e.g. `/categories/dog-food` |
| Subcategory | `/categories/[parent-slug]/[slug]` | e.g. `/categories/dog-food/dry-food` |
| Product | `/products/[slug]` | e.g. `/products/acana-dry-dog-food-2kg` |
| Brand | `/brands/[slug]` | e.g. `/brands/acana` |
| Search | `/search?q=...` | |
| Cart | `/cart` | |
| Checkout | `/checkout` | |
| Admin | `/admin/...` | gated by role |
| About | `/about` | |
| Contact | `/contact` | |

### URL best practices

- Use `[slug]` not `[id]` — keyword-rich URLs rank better
- Hyphens, not underscores
- Lowercase only
- Avoid query params for main content — `/categories/dog-food?page=2` is OK, but `/category?id=5` is bad
- 301 redirect old URLs if slugs change (maintain a redirect map in DB or `next.config.js`)

---

## 6. Image SEO

- Use `next/image` with explicit `width`/`height` to prevent CLS
- Alt text: descriptive, keyword-rich, unique per product
- File naming: `acana-dry-dog-food-2kg.jpg` not `IMG_001.jpg`
- WebP format (auto via `next/image`)
- CDN: Supabase Storage transforms handle resizing; serve via their CDN
- Lazy load below-fold images (`loading="lazy"` — default in `next/image`)

---

## 7. Performance SEO (Core Web Vitals)

| Metric | Target | How |
|---|---|---|
| LCP | < 2.5s | SSR product pages, `next/image`, CDN, avoid large JS bundles |
| FID | < 100ms | Minimize/ defer third-party JS, code-split heavy libs |
| CLS | < 0.1 | Explicit `width`/`height` on images, reserve space for ads/banners |

Additional:
- Use `next/font` (Google Fonts self-hosted, no extra network request)
- Enable Vercel Edge Cache for static pages
- Preconnect to Supabase API domain from `<head>`
- Tree-shake unused Tailwind classes (built-in)

---

## 8. Off-Page SEO Suggestions

- **Google Merchant Center** feed: generate XML with product data, submit for free Shopping listings
- **Google Business Profile**: register Zooprofi as a local business (even if primarily online, a physical address builds trust)
- **Backlinks**: pet blogger collaborations, guest posts on Ukrainian pet-care sites, directory listings (catalog.ua, torg.ua)
- **Social signals**: Instagram/Facebook product posts with direct links; TikTok for viral pet content with link in bio
- **Reviews**: encourage Google Reviews + on-site reviews; rich snippets from `aggregateRating` improve CTR

---

## 9. Content Marketing Ideas

- Blog at `/blog/...`: "How to choose dry food for your dog", "Top 10 cat toys 2026" — drives organic traffic via informational queries
- Each blog post links to relevant product/category pages
- Blog posts also indexed with `Article` schema

---

## 10. Monitoring & Tools

- **Google Search Console**: monitor indexing, submit sitemap, fix crawl errors
- **Google Analytics 4**: track organic traffic, conversion funnels
- **Lighthouse CI**: catch regressions in CI before deploy
- **Ahrefs / Semrush** (optional): keyword gap analysis vs competitors

---

## 11. Checklist Before Launch

- [ ] `generateMetadata` on every dynamic page
- [ ] Canonical links on all pages
- [ ] robots.txt disallows `/admin/` and `/api/`
- [ ] Sitemap submitted to Google Search Console
- [ ] Product JSON-LD on every product page
- [ ] Organization JSON-LD in root layout
- [ ] BreadcrumbList JSON-LD on category + product pages
- [ ] `next/image` with alt text on all product images
- [ ] `next/font` configured (no Google Fonts render-blocking)
- [ ] Open Graph tags for social sharing
- [ ] 404 page (not default Next.js 404)
- [ ] Google Analytics / GTM installed
- [ ] Server-side rendering confirmed (view page source — product text must be present, not loaded by JS)
