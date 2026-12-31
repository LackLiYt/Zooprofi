import { getActiveProducts, getBrands } from '@/lib/queries/products'
import { getLocations } from '@/lib/queries/locations'
import { FREE_SHIPPING_THRESHOLD } from '@/lib/cart/utils'
import { formatPrice } from '@/lib/format'
import { ProductCard } from '@/components/product-card'
import { ProductCarousel } from '@/components/product-carousel'
import { MapSection } from '@/components/map-section'
import { ArrowRight, ChevronRight } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

export const revalidate = 300

export default async function HomePage() {
  const [{ products }, { products: saleProducts }, brands, locations] = await Promise.all([
    getActiveProducts({ limit: 16 }),
    getActiveProducts({ onSale: true, limit: 4 }),
    getBrands(),
    getLocations(),
  ])

  const featuredBrands = brands.slice(0, 8)

  return (
    <div>
      <section className="relative overflow-hidden border-b border-brand/20 bg-[radial-gradient(ellipse_at_74%_50%,#ffffff_0%,#fff8e6_58%,#fce7b2_100%)]">
        <div className="mx-auto max-w-7xl px-4 py-6 md:py-14">
          <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-center gap-3 md:grid-cols-2 md:gap-10">
            <div className="relative z-10">
              <span className="inline-flex items-center rounded-lg bg-discount-bg px-2.5 py-1 text-xl font-extrabold tracking-tight text-white tabular-nums shadow-xs md:px-3.5 md:py-1.5 md:text-3xl">
                −15%
              </span>
              <h1 className="mt-2.5 text-[clamp(1.25rem,5.4vw,1.7rem)] font-bold leading-[1.15] tracking-tight text-balance text-text-on-brand md:mt-4 md:text-5xl">
                <span className="md:hidden">Ласощі для улюбленців</span>
                <span className="hidden md:inline">Ласощі — маленька радість для великого друга!</span>
              </h1>
              <p className="mt-4 hidden max-w-lg text-lg leading-relaxed text-text-on-brand/75 md:block">
                Смаколики для вашого улюбленця зі знижкою до 15% та швидкою доставкою по Україні
              </p>
              <div className="mt-3.5 flex flex-wrap items-center gap-2.5 md:mt-7">
                <Link
                  href="/promotions"
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-text-on-brand shadow-xs transition-all hover:bg-brand-dark hover:text-white md:gap-2 md:px-6 md:py-3 md:text-base"
                >
                  <span className="md:hidden">До акцій</span>
                  <span className="hidden md:inline">Переглянути акції</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link
                  href="/search"
                  className="hidden min-h-11 items-center justify-center rounded-xl border border-text-on-brand/20 bg-white/80 px-5 py-3 text-base font-medium text-text-on-brand transition-colors hover:border-text-on-brand/40 hover:bg-white md:inline-flex"
                >
                  Увесь каталог
                </Link>
              </div>
            </div>
            <div className="relative flex min-w-0 items-center justify-center md:self-stretch">
              <Image
                src="/zooprofi-treats-hero.webp"
                alt="Золотистий ретривер і кіт поруч із ласощами"
                width={1280}
                height={853}
                preload
                fetchPriority="high"
                sizes="(max-width: 767px) 44vw, (max-width: 1280px) 48vw, 600px"
                className="h-auto w-full max-w-[600px] object-contain"
              />
            </div>
          </div>
        </div>
      </section>

      <ProductCarousel>
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </ProductCarousel>

      <section id="benefits" className="scroll-mt-4 border-y border-brand/20 bg-brand-light/30 py-8 md:py-10">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid gap-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-brand/20">
            <div className="flex items-start gap-4 md:px-6 md:first:pl-0 md:last:pr-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs ring-1 ring-brand/20">
                <Image src="/Delivery.svg" alt="" width={36} height={28} className="h-8 w-auto" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-foreground md:text-lg">Доставка по Україні</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Безкоштовно від {formatPrice(FREE_SHIPPING_THRESHOLD)} або самовивіз
                </p>
              </div>
            </div>
            <div className="flex items-start gap-4 md:px-6 md:first:pl-0 md:last:pr-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs ring-1 ring-brand/20">
                <Image src="/Consultations.svg" alt="" width={36} height={34} className="h-8 w-auto" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-foreground md:text-lg">Допоможемо з вибором</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Підкажемо корм і догляд під породу та вік
                </p>
              </div>
            </div>
            <div className="flex items-start gap-4 md:px-6 md:first:pl-0 md:last:pr-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs ring-1 ring-brand/20">
                <Image src="/Satisfied Pets.svg" alt="" width={44} height={22} className="h-8 w-auto" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-foreground md:text-lg">Свіжі та перевірені товари</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Офіційні бренди та актуальні терміни придатності
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {saleProducts.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-10 md:py-14">
          <div className="mb-6 flex items-baseline justify-between gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">Акції</h2>
            <Link
              href="/promotions"
              className="shrink-0 whitespace-nowrap text-sm font-semibold text-amber-800 underline-offset-4 hover:underline md:text-base"
            >
              Всі акції →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {saleProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
          <div className="mt-8 text-center">
            <Link
              href="/promotions"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-text-on-brand shadow-xs transition-colors hover:bg-brand-dark hover:text-white md:text-base"
            >
              Більше акцій
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {featuredBrands.length > 0 && (
        <section id="brands" className="scroll-mt-4 bg-muted/40 py-10 md:py-14">
          <div className="mx-auto max-w-7xl px-4">
            <div className="mb-6 flex items-baseline justify-between gap-3 md:mb-8">
              <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                Популярні бренди
              </h2>
              <Link
                href="/search"
                className="shrink-0 whitespace-nowrap text-sm font-semibold text-amber-800 underline-offset-4 hover:underline md:text-base"
              >
                Усі товари →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4">
              {featuredBrands.map((brand) => (
                <Link
                  key={brand.slug}
                  href={`/search?brand=${encodeURIComponent(brand.slug)}`}
                  className="group flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-5 py-5 transition-all hover:border-brand/60 hover:bg-brand-light/15 hover:shadow-sm"
                >
                  <span className="truncate text-base font-semibold tracking-tight text-foreground md:text-lg">
                    {brand.name}
                  </span>
                  <ChevronRight
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-dark"
                  />
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <MapSection locations={locations} />
    </div>
  )
}
