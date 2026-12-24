import { getActiveProducts, getBrands } from '@/lib/queries/products'
import { getLocations } from '@/lib/queries/locations'
import { ProductCard } from '@/components/product-card'
import { MapSection } from '@/components/map-section'
import { IconStar, IconStarOutline } from '@/components/icons'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

export const revalidate = 300

const reviews = [
  {
    name: 'Гарасимчук Андріана',
    time: '18 год тому',
    text: 'Дякую за якість корму, гарне обслуговування і швидку доставку. Дуже подобається. Удачі Вам, успіхів, натхнення і процвітання.',
    rating: 5,
  },
  {
    name: 'Оксана Мельник',
    time: 'День тому',
    text: 'Хочу висловити щиру подяку зоомагазину ЗооПрофі за професіоналізм і турботу! Персонал тут неймовірно ввічливий, уважний і дійсно любить тварин.',
    rating: 5,
  },
  {
    name: 'Ігор Ковальчук',
    time: 'Місяць тому',
    text: 'Дуже подобається магазин!!! Великій вибір !!! Колектив дуже хороший! Продавці профі в своїй справі як продавці, так і у ветпитаннях!!!',
    rating: 5,
  },
]

const heroTilts = ['-rotate-6', 'mt-8 rotate-3', 'rotate-0']

type HeroProduct = {
  id: number
  slug: string
  name: string
  images: string[]
}

function HeroCollage({ products }: { products: HeroProduct[] }) {
  const shots = products.filter((p) => p.images[0]).slice(0, 3)
  if (shots.length === 0) return null

  return (
    <div className="grid grid-cols-3 gap-3 sm:gap-4">
      {shots.map((product, i) => (
        <Link
          key={product.id}
          href={`/products/${product.slug}`}
          className={`block rounded-2xl bg-card p-2.5 shadow-lg transition-transform hover:scale-[1.03] sm:p-4 ${heroTilts[i]}`}
        >
          <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-muted">
            <Image
              src={product.images[0]}
              alt={product.name}
              fill
              sizes="(min-width: 768px) 220px, 30vw"
              className="object-cover"
            />
          </div>
        </Link>
      ))}
    </div>
  )
}

export default async function HomePage() {
  const [{ products }, { products: saleProducts }, locations, brands] = await Promise.all([
    getActiveProducts({ limit: 4 }),
    getActiveProducts({ onSale: true, limit: 4 }),
    getLocations(),
    getBrands(),
  ])

  return (
    <div>
      {/* Баннер із фіксованим фоном — текст теж фіксований, не перемикається з темою */}
      <section className="bg-[#99f0ff]">
        <div className="mx-auto max-w-7xl px-4 py-10 md:py-16">
          <div className="grid items-center gap-8 md:grid-cols-2">
            <div>
              <span className="inline-block rounded-lg bg-discount-bg px-4 py-1 text-5xl font-extrabold text-white">
                -15%
              </span>
              <h1 className="mt-4 text-4xl font-bold leading-tight text-gray-900 md:text-5xl">
                Ласощі — маленька радість для великого друга!
              </h1>
              <p className="mt-4 text-lg text-gray-700">
                Смаколики для вашого улюбленця зі знижкою до 15%
              </p>
              <Link
                href="/promotions"
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-brand px-6 py-3 text-base font-semibold text-text-on-brand hover:bg-brand-dark transition-colors"
              >
                Переглянути акції
                <ArrowRight size={16} />
              </Link>
            </div>
            <div className="flex justify-center">
              <HeroCollage products={products} />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-3xl font-bold text-foreground">Хіти продажів</h2>
          <Link
            href="/search"
            className="inline-flex items-center gap-1.5 text-base font-medium text-brand hover:text-brand-dark transition-colors"
          >
            Усі товари
            <ArrowRight size={16} />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      <section className="bg-brand-light/40 py-12 dark:bg-brand/10">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="rounded-xl bg-card p-6 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand/10">
                <Image src="/Delivery.svg" alt="Доставка" width={36} height={28} className="h-8 w-auto" />
              </div>
              <h3 className="text-xl font-semibold text-foreground">Доставка по Україні</h3>
              <p className="mt-2 text-base text-muted-foreground">Безкоштовна доставка від 1000 грн</p>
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
            <h2 className="text-3xl font-bold text-foreground">Акції</h2>
            <Link
              href="/promotions"
              className="inline-flex items-center gap-1.5 text-base font-medium text-brand hover:text-brand-dark transition-colors"
            >
              Всі акції
              <ArrowRight size={16} />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {saleProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      <section className="bg-muted/40 py-12">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="mb-8 text-3xl font-bold text-foreground">Популярні бренди</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {brands.slice(0, 8).map((brand) => (
              <Link
                key={brand.slug}
                href={`/search?brand=${brand.slug}`}
                className="flex items-center justify-center rounded-xl border border-border bg-card px-6 py-8 text-center transition-shadow hover:shadow-md hover:border-brand/30"
              >
                <span className="text-xl font-semibold text-foreground/80">{brand.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        <h2 className="mb-8 text-3xl font-bold text-foreground">Відгуки</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {reviews.map((review, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-6">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand font-semibold">
                  {review.name.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-semibold text-foreground truncate">{review.name}</p>
                    <span className="shrink-0 text-sm text-muted-foreground">{review.time}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, j) =>
                      j < review.rating ? (
                        <IconStar key={j} size={14} className="text-star" />
                      ) : (
                        <IconStarOutline key={j} size={14} className="text-muted-foreground/40" />
                      )
                    )}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                {review.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      <MapSection locations={locations} />
    </div>
  )
}
