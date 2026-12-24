import { notFound } from 'next/navigation'
import { getProductBySlug, getActiveProductSlugs } from '@/lib/queries/products'
import { AddToCartButton } from '@/components/add-to-cart-button'
import { BuyNowButton } from '@/components/buy-now-button'
import { WishlistDetailButton } from '@/components/wishlist-detail-button'
import { ProductViewTracker } from '@/components/product-view-tracker'
import { ReviewForm } from '@/components/review-form'
import { ReviewCard } from '@/components/review-card'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import Image from 'next/image'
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

  const avgRating =
    product.reviews.length > 0
      ? product.reviews.reduce((s, r) => s + r.rating, 0) / product.reviews.length
      : null

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <ProductViewTracker productId={product.id} />
      <div className="grid gap-8 md:grid-cols-2">
        <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
          {product.images[0] ? (
            <Image
              src={product.images[0]}
              alt={product.name}
              fill
              priority
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              Немає фото
            </div>
          )}
        </div>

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
            {product.compare_at_price && (
              <span className="text-xl text-muted-foreground line-through">
                {formatPrice(product.compare_at_price, product.currency)}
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
            <div className="mb-6">
              <h2 className="mb-2 font-semibold">Опис</h2>
              <p className="text-base text-muted-foreground">{product.description}</p>
            </div>
          )}

          {product.attributes && Object.keys(product.attributes).length > 0 && (
            <div className="mb-6">
              <h2 className="mb-2 font-semibold">Характеристики</h2>
              <dl className="space-y-1 text-base">
                {Object.entries(product.attributes).map(([key, value]) => (
                  <div key={key} className="flex gap-2">
                    <dt className="w-24 font-medium capitalize">{key}:</dt>
                    <dd className="text-muted-foreground">{String(value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="mb-6 flex flex-wrap gap-3">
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
                Середня оцінка: {avgRating.toFixed(1)} / 5 ({product.reviews.length} відгуків)
              </span>
            </div>
          )}
        </div>
      </div>

      {product.reviews.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-2xl font-semibold">Відгуки</h2>
          <div className="space-y-4">
            {product.reviews.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                reviewUserId={review.user_id ?? ''}
              />
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-4 text-2xl font-semibold">Залишити відгук</h2>
        <ReviewForm productId={product.id} />
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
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
              availability: product.stock_qty > 0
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
          }),
        }}
      />
    </div>
  )
}
