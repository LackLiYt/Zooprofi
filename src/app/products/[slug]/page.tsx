import { notFound } from 'next/navigation'
import { getProductBySlug, getActiveProductSlugs } from '@/lib/queries/products'
import { AddToCartButton } from '@/components/add-to-cart-button'
import { BuyNowButton } from '@/components/buy-now-button'
import { WishlistDetailButton } from '@/components/wishlist-detail-button'
import { ProductViewTracker } from '@/components/product-view-tracker'
import { ProductGallery } from '@/components/product-gallery'
import { ProductReviews } from '@/components/product-reviews'
import { ProductStickyBar } from '@/components/product-sticky-bar'
import { formatPrice, ukPlural } from '@/lib/format'
import { FREE_SHIPPING_THRESHOLD } from '@/lib/cart/utils'
import { getPetByType } from '@/lib/pet-categories'
import { ChevronDown, Star, Store, Truck } from 'lucide-react'
import Link from 'next/link'
import type { Metadata } from 'next'

export const revalidate = 300

export async function generateStaticParams() {
  const slugs = await getActiveProductSlugs()
  return slugs.map((slug) => ({ slug }))
}

interface Props {
  params: Promise<{ slug: string }>
}

const ATTRIBUTE_LABELS: Record<string, string> = {
  weight: 'Вага',
  fat: 'Жири',
  protein: 'Білки',
  fiber: 'Клітковина',
  ash: 'Зола',
  moisture: 'Вологість',
  breed_size: 'Розмір породи',
  age: 'Вік',
  life_stage: 'Вікова група',
  stage: 'Вікова група',
  flavor: 'Смак',
  flavour: 'Смак',
  ingredient: 'Основний інгредієнт',
  country: 'Країна',
  origin: 'Країна виробник',
  brand: 'Бренд',
  type: 'Тип',
  color: 'Колір',
  size: 'Розмір',
  material: 'Матеріал',
  volume: 'Обʼєм',
  pack_size: 'Фасування',
}

const ATTRIBUTE_VALUE_LABELS: Record<string, string> = {
  small: 'Малий',
  medium: 'Середній',
  large: 'Великий',
  giant: 'Гігантський',
  mini: 'Міні',
  adult: 'Дорослі',
  puppy: 'Цуценята',
  kitten: 'Кошенята',
  senior: 'Літні',
  all: 'Усі',
  chicken: 'Курка',
  beef: 'Яловичина',
  salmon: 'Лосось',
  lamb: 'Ягня',
  turkey: 'Індичка',
  fish: 'Риба',
  duck: 'Качка',
  pork: 'Свинина',
}

function formatAttributeLabel(key: string): string {
  const normalized = key.trim().toLowerCase()
  return ATTRIBUTE_LABELS[normalized] ?? key.replaceAll('_', ' ')
}

function formatAttributeValue(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Так' : 'Ні'
  if (Array.isArray(value)) return value.map(formatAttributeValue).join(', ')
  if (typeof value === 'object') return JSON.stringify(value)
  const str = String(value).trim()
  return ATTRIBUTE_VALUE_LABELS[str.toLowerCase()] ?? str
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) return {}

  return {
    title: `${product.name} — ${formatPrice(product.price)}`,
    description: product.description?.slice(0, 155) ?? undefined,
    openGraph: {
      images: product.images[0] ? [{ url: product.images[0] }] : [],
    },
  }
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params
  const product = await getProductBySlug(slug)

  if (!product) notFound()

  const hasDiscount =
    product.compare_at_price != null && product.compare_at_price > product.price
  const discountPct = hasDiscount
    ? Math.round((1 - product.price / product.compare_at_price!) * 100)
    : 0
  const parentPet = product.category ? getPetByType(product.category.pet_type) : null

  const avgRating =
    product.reviews.length > 0
      ? product.reviews.reduce((s, r) => s + r.rating, 0) / product.reviews.length
      : null

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: product.name,
    image: product.images,
    description: product.description,
    sku: product.sku,
    ...(product.brand && {
      brand: { '@type': 'Brand', name: product.brand.name },
    }),
    offers: {
      '@type': 'Offer',
      price: product.price,
      priceCurrency: product.currency,
      availability:
        product.stock_qty > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
    },
    ...(avgRating && {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: avgRating,
        reviewCount: product.reviews.length,
      },
    }),
  }).replace(/</g, '\\u003c')

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 pb-24 md:py-8 lg:pb-10">
      <ProductViewTracker productId={product.id} />

      <nav
        aria-label="Навігація"
        className="mb-5 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground"
      >
        <Link href="/" className="hover:text-foreground hover:underline">
          Головна
        </Link>
        {parentPet && (
          <>
            <span aria-hidden="true">/</span>
            <Link href={`/categories/${parentPet.slug}`} className="hover:text-foreground hover:underline">
              {parentPet.label}
            </Link>
          </>
        )}
        {product.category && (
          <>
            <span aria-hidden="true">/</span>
            <Link
              href={`/categories/${product.category.slug}`}
              className="hover:text-foreground hover:underline"
            >
              {product.category.name}
            </Link>
          </>
        )}
        <span aria-hidden="true">/</span>
        <span className="truncate text-foreground">{product.name}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-2 lg:gap-12">
        <ProductGallery images={product.images} name={product.name} />

        <div>
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {product.brand && (
              <Link
                href={`/search?brand=${encodeURIComponent(product.brand.slug)}`}
                className="font-semibold text-amber-800 hover:underline"
              >
                {product.brand.name}
              </Link>
            )}
            <span className="font-mono text-xs">Артикул: {product.sku}</span>
            {avgRating && (
              <span className="inline-flex items-center gap-1 font-medium text-foreground tabular-nums">
                <Star size={14} className="fill-star text-star" aria-hidden="true" />
                {avgRating.toFixed(1)}
                <span className="font-normal text-muted-foreground">
                  ({product.reviews.length}{' '}
                  {ukPlural(product.reviews.length, ['відгук', 'відгуки', 'відгуків'])})
                </span>
              </span>
            )}
          </div>

          <h1 className="mb-4 text-2xl font-bold leading-tight tracking-tight text-balance text-foreground md:text-3xl">
            {product.name}
          </h1>

          <div className="mb-6 rounded-xl border border-border/80 bg-muted/25 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span
                className={`text-3xl font-bold tabular-nums md:text-4xl ${
                  hasDiscount ? 'text-discount-bg' : 'text-foreground'
                }`}
              >
                {formatPrice(product.price, product.currency)}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-lg text-muted-foreground line-through tabular-nums">
                    {formatPrice(product.compare_at_price!, product.currency)}
                  </span>
                  {discountPct >= 1 && (
                    <span className="rounded-md bg-discount-bg px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                      −{discountPct}%
                    </span>
                  )}
                </>
              )}
            </div>

            <div className="mb-4">
              {product.stock_qty > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                  <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  В наявності ({product.stock_qty} шт.)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive">
                  Немає в наявності
                </span>
              )}
            </div>

            {/* Observed by ProductStickyBar (id must match PRODUCT_CTA_ID) */}
            <div id="product-main-cta" className="flex flex-wrap gap-2.5">
              <AddToCartButton
                productId={product.id}
                slug={product.slug}
                name={product.name}
                price={product.price}
                compareAtPrice={product.compare_at_price}
                sku={product.sku}
                image={product.images[0] ?? null}
                stockQty={product.stock_qty}
              />
              <BuyNowButton
                productId={product.id}
                slug={product.slug}
                name={product.name}
                price={product.price}
                compareAtPrice={product.compare_at_price}
                sku={product.sku}
                image={product.images[0] ?? null}
                stockQty={product.stock_qty}
              />
              <WishlistDetailButton productId={product.id} />
            </div>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-border/70 pt-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Truck size={14} className="text-brand-dark" aria-hidden="true" />
                Нова Пошта: безкоштовно від {formatPrice(FREE_SHIPPING_THRESHOLD)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Store size={14} className="text-brand-dark" aria-hidden="true" />
                Самовивіз із магазинів у Львові
              </span>
            </div>
          </div>

          {product.description && (
            <details className="group mb-4 border-b border-border/80 pb-4" open>
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-base font-semibold [&::-webkit-details-marker]:hidden md:pointer-events-none md:cursor-default">
                Опис
                <ChevronDown
                  className="size-5 text-muted-foreground transition-transform group-open:rotate-180 md:hidden"
                  aria-hidden="true"
                />
              </summary>
              <div className="pt-2">
                <p className="max-w-[68ch] text-base leading-relaxed text-muted-foreground">
                  {product.description}
                </p>
              </div>
            </details>
          )}

          {product.attributes && Object.keys(product.attributes).length > 0 && (
            <details className="group mb-4 border-b border-border/80 pb-4" open>
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-base font-semibold [&::-webkit-details-marker]:hidden md:pointer-events-none md:cursor-default">
                Характеристики
                <ChevronDown
                  className="size-5 text-muted-foreground transition-transform group-open:rotate-180 md:hidden"
                  aria-hidden="true"
                />
              </summary>
              <div className="pt-2">
                <dl className="divide-y divide-border/60 text-sm sm:text-base">
                  {Object.entries(product.attributes).map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
                      <dt className="shrink-0 font-medium text-foreground">
                        {formatAttributeLabel(key)}
                      </dt>
                      <dd className="text-right text-muted-foreground">
                        {formatAttributeValue(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </details>
          )}
        </div>
      </div>

      <ProductReviews productId={product.id} initialReviews={product.reviews} />

      <ProductStickyBar
        productId={product.id}
        slug={product.slug}
        name={product.name}
        price={product.price}
        compareAtPrice={product.compare_at_price}
        currency={product.currency}
        sku={product.sku}
        image={product.images[0] ?? null}
        stockQty={product.stock_qty}
      />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
    </div>
  )
}
