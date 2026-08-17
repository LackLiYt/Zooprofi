# Image Hosting — Decision Notes (Zooprofi)

Status: revisit when real product images are ready or traffic grows.
Last updated: 2026-08-17.

## Current State

- Product `images` column (JSONB array of URL strings) currently holds **broken local paths**:
  `"/img/products/rc-maxi-adult.jpg"`. No such files exist in `public/img/products/`.
  All 18 active products render broken `<img>`.
- `next/image` is already wired in: product hero (`priority`), `ProductCard`, cart line items.
  Uses `fill` + `sizes`, lazy loading, and (once images resolve) automatic WebP + resizing.
- `next.config.ts` already has `images.remotePatterns` allowing:
  - `https://ddddzrqoffmnpdltcrkr.supabase.co/storage/v1/**` (Supabase Storage)
  - Local `/img/...` paths need no config.
- Catalog pages are ISR (revalidate 300s). Image URLs can change without code deploys;
  `revalidateCatalog()` in `src/lib/admin/actions.ts` revalidates on product edits.

## The Core Idea

`next/image` does the optimization (resize, format, LQIP via blur). The hosting layer only
needs to: (1) store bytes, (2) serve them fast. This doc is about choosing (1)+(2).

## Options Compared (2026 ballpark)

| Option | Cost | Edge caching | Transform on edge | Migration effort | Good until |
|---|---|---|---|---|---|
| Supabase Storage (free tier / PRO) | Free 1GB, 5GB bandwidth; PRO ~$25/mo | CDN built-in (S3-backed) | No (relies on next/image /img/ loader) | Low — upload + update `images` column | ~5–10k images |
| Vercel Image Optimization only | Free within plan (on-demand) | Yes (Vercel CDN) | Yes | Minimal — nothing to host, keep URLs | Good long-term, no extra host needed |
| Cloudflare Images | $5/mo per 100k images, $0.50/1k delivered | Yes (Cloudflare CDN) | Yes, `cdn-images.cloudflare.com` | Medium | High scale |
| imgix | ~$0.30/GB + $10/mo min | Yes | Yes, URL params | Medium | High scale / dynamic transforms |
| S3 + CloudFront | ~$0.023/GB storage, $0.085/GB egress | Yes (CloudFront) | Yes (via Lambda@Edge, complex) | High | Very high scale |

## Recommended Path

### Phase 1 (now) — Supabase Storage + next/image (approved)

1. Create bucket, e.g. `product-images`, public (or signed URLs if private).
2. Upload real images for all 18 products. Either:
   - CLI script: `supabase storage upload` / REST PUT to
     `https://ddddzrqoffmnpdltcrkr.supabase.co/storage/v1/object/product-images/<sku>.webp`,
     or
   - Admin UI path (build an upload control in `/admin/products/[id]` — currently absent).
3. Update `products.images` to real URLs
   (`https://ddddzrqoffmnpdltcrkr.supabase.co/storage/v1/object/public/product-images/...`).
4. `remotePatterns` for this host is already configured — no code change needed.

Result: broken images fixed, WebP + responsive sizes served automatically, CDN in front.

### Phase 2 (traffic trigger) — move transforms to edge

If images exceed ~5–10k or global latency matters, swap the source URL prefix and point
`images.remotePatterns` at the new host. `next/image` keeps working unchanged.

## Decision Triggers (revisit when)

- Real product images are ready to upload → do Phase 1.
- Product count > ~500 or image requests > ~1M/mo → evaluate Cloudflare Images.
- Team wants URL-param transforms everywhere (crops, watermarks) → imgix.
- Need private images (gated by auth) → Supabase signed URLs or Cloudflare signed tokens.

## Migration Notes

- Keep URL shape stable: `.../object/public/<bucket>/<path>` → path segment should be
  derivable from `sku` so sync scripts can rebuild it.
- Do NOT bake image URLs into ISR-static HTML via long-lived caches: `s-maxage=300` +
  `stale-while-revalidate` means an image URL swap propagates within ~5 min.
  For instant propagation, call `revalidateCatalog()` (already wired in admin actions).
- If a product has no image, render the "Немає фото" fallback (already implemented).

## Misc

- `public/img/products/` path still referenced by seed data is the legacy location;
  prefer Storage URLs going forward.
- `metadataBase` warning in build: unrelated to images; fix by setting site URL in
  `metadata` export when the production domain is known.