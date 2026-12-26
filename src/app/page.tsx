import { getActiveProducts, getBrands } from '@/lib/queries/products'
import { getLocations } from '@/lib/queries/locations'
import { FREE_SHIPPING_THRESHOLD } from '@/lib/cart/utils'
import { formatPrice } from '@/lib/format'
import { ProductCard } from '@/components/product-card'
import { ProductCarousel } from '@/components/product-carousel'
import { MapSection } from '@/components/map-section'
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
      <section className="relative overflow-hidden" style={{ backgroundColor: '#99f0ff' }}>
        <div className="mx-auto max-w-7xl px-4 py-5 md:py-16">
          <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-center gap-2 md:grid-cols-2 md:gap-8">
            <div className="relative z-10">
              <span className="inline-block rounded-md bg-discount-bg px-2.5 py-1 text-2xl font-extrabold text-white md:rounded-lg md:px-4 md:text-5xl">
                -15%
              </span>
              <h1 className="mt-2 text-[clamp(1.2rem,5.6vw,1.6rem)] font-bold leading-tight text-gray-900 md:mt-4 md:text-5xl">
                <span className="md:hidden">Ласощі для улюбленців</span>
                <span className="hidden md:inline">Ласощі — маленька радість для великого друга!</span>
              </h1>
              <p className="mt-4 hidden text-lg text-gray-600 md:block">
                Смаколики для вашого улюбленця зі знижкою до 15%
              </p>
              <Link
                href="/promotions"
                className="mt-3 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-text-on-brand hover:bg-brand-dark transition-colors md:mt-6 md:gap-2 md:px-6 md:py-3 md:text-base"
              >
                <span className="md:hidden">До акцій</span>
                <span className="hidden md:inline">Переглянути акції</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
              </Link>
            </div>
            <div className="relative flex min-w-0 items-center justify-center md:self-stretch">
              <Image
                src="/zooprofi-treats-hero.webp"
                alt="Золотистий ретривер і кіт поруч із ласощами"
                width={1280}
                height={853}
                preload
                fetchPriority="high"
                sizes="(max-width: 767px) 42vw, (max-width: 1280px) 50vw, 600px"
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

      <section id="benefits" className="scroll-mt-4 bg-brand-light/40 py-12">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="rounded-xl bg-card p-6 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand/10">
                <Image src="/Delivery.svg" alt="Доставка" width={36} height={28} className="h-8 w-auto" />
              </div>
              <h3 className="text-xl font-semibold text-foreground">Доставка по Україні</h3>
              <p className="mt-2 text-base text-muted-foreground">
                Безкоштовна доставка від {formatPrice(FREE_SHIPPING_THRESHOLD)}
              </p>
            </div>
            <div className="rounded-xl bg-card p-6 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand/10">
                <Image src="/Consultations.svg" alt="Консультації" width={36} height={34} className="h-8 w-auto" />
              </div>
              <h3 className="text-xl font-semibold text-foreground">Допоможемо та проконсультуємо</h3>
              <p className="mt-2 text-base text-muted-foreground">Відповімо на всі питання та допоможемо з вибором</p>
            </div>
            <div className="rounded-xl bg-card p-6 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand/10">
                <Image src="/Satisfied Pets.svg" alt="Задоволені улюбленці" width={44} height={22} className="h-8 w-auto" />
              </div>
              <h3 className="text-xl font-semibold text-foreground">Задоволені пухнастики</h3>
              <p className="mt-2 text-base text-muted-foreground">Якісні та свіжі товари</p>
            </div>
          </div>
        </div>
      </section>

      {saleProducts.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-12">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-bold text-foreground md:text-3xl">Акції</h2>
            <Link href="/promotions" className="shrink-0 whitespace-nowrap text-base font-medium text-amber-800 hover:underline transition-colors">
              Всі акції →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {saleProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
          <div className="mt-8 text-center">
            <Link
              href="/promotions"
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-6 py-2.5 text-base font-semibold text-text-on-brand hover:bg-brand-dark transition-colors"
            >
              Більше акцій
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
            </Link>
          </div>
        </section>
      )}

      {featuredBrands.length > 0 && (
        <section id="brands" className="scroll-mt-4 bg-muted/40 py-12">
          <div className="mx-auto max-w-7xl px-4">
            <div className="mb-8 flex items-center justify-between">
              <h2 className="text-2xl font-bold text-foreground md:text-3xl">Популярні бренди</h2>
              <Link href="/search" className="shrink-0 whitespace-nowrap text-base font-medium text-amber-800 hover:underline transition-colors">
                Усі товари →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {featuredBrands.map((brand) => (
                <Link
                  key={brand.slug}
                  href={`/search?brand=${encodeURIComponent(brand.slug)}`}
                  className="flex items-center justify-center rounded-xl border border-border bg-card px-6 py-8 text-center transition-shadow hover:shadow-md hover:border-brand/30"
                >
                  <span className="text-xl font-semibold text-foreground/80">{brand.name}</span>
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
