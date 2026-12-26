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
import { Badge } from '@/components/ui/badge'
import { ChevronDown } from 'lucide-react'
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
    <div className="mx-auto max-w-7xl px-4 py-8 pb-24 lg:pb-8">
      <ProductViewTracker productId={product.id} />
      <div className="grid gap-8 md:grid-cols-2">
        <ProductGallery images={product.images} name={product.name} />

        <div>
          {product.brand && (
            <p className="mb-1 text-sm text-muted-foreground">
              {product.brand.name}
            </p>
          )}
          <h1 className="mb-4 text-3xl font-bold">{product.name}</h1>

          <div className="mb-4 flex items-center gap-3">
            <span className="text-4xl font-bold">
              {formatPrice(product.price, product.currency)}
            </span>
            {hasDiscount && (
              <span className="text-xl text-muted-foreground line-through">
                {formatPrice(product.compare_at_price!, product.currency)}
              </span>
            )}
          </div>

          <div className="mb-4">
            <Badge variant={product.stock_qty > 0 ? 'default' : 'destructive'}>
              {product.stock_qty > 0
                ? `В наявності (${product.stock_qty} шт.)`
                : 'Немає в наявності'}
            </Badge>
          </div>

          {product.description && (
            <details className="group mb-4 border-b pb-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden md:pointer-events-none md:cursor-default">
                Опис
                <ChevronDown
                  className="size-5 text-muted-foreground transition-transform group-open:rotate-180 md:hidden"
                  aria-hidden="true"
                />
              </summary>
              <div className="hidden pt-2 group-open:block md:block">
                <p className="text-base text-muted-foreground">{product.description}</p>
              </div>
            </details>
          )}

          {product.attributes && Object.keys(product.attributes).length > 0 && (
            <details className="group mb-4 border-b pb-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden md:pointer-events-none md:cursor-default">
                Характеристики
                <ChevronDown
                  className="size-5 text-muted-foreground transition-transform group-open:rotate-180 md:hidden"
                  aria-hidden="true"
                />
              </summary>
              <div className="hidden pt-2 group-open:block md:block">
                <dl className="space-y-1 text-base">
                  {Object.entries(product.attributes).map(([key, value]) => (
                    <div key={key} className="flex gap-2">
                      <dt className="w-36 shrink-0 font-medium capitalize">{formatAttributeLabel(key)}:</dt>
                      <dd className="text-muted-foreground">{formatAttributeValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </details>
          )}

          {/* Observed by ProductStickyBar (id must match PRODUCT_CTA_ID) */}
          <div id="product-main-cta" className="mb-6 flex flex-wrap gap-3">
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

          {product.category && (
            <div className="flex items-center gap-2 text-base text-muted-foreground">
              <span>Категорія:</span>
              <Link
                href={`/categories/${product.category.slug}`}
                className="text-primary hover:underline"
              >
                {product.category.name}
              </Link>
            </div>
          )}

          {avgRating && (
            <div className="mt-4">
              <span className="text-sm text-muted-foreground">
                Середня оцінка: {avgRating.toFixed(1)} / 5 ({product.reviews.length}{' '}
                {ukPlural(product.reviews.length, ['відгук', 'відгуки', 'відгуків'])})
              </span>
            </div>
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
