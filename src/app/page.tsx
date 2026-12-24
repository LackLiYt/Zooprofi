import { getActiveProducts, getCategories, getBrands } from '@/lib/queries/products'
import { getLocations } from '@/lib/queries/locations'
import { ProductCard } from '@/components/product-card'
import { ProductCarousel } from '@/components/product-carousel'
import { MapSection } from '@/components/map-section'
import { Button } from '@/components/ui/button'
import Image from 'next/image'
import Link from 'next/link'

export const revalidate = 300

const categories = [
  { name: 'Собакам', slug: 'sobakam', icon: '🐶' },
  { name: 'Котам', slug: 'kotam', icon: '🐱' },
  { name: 'Рибам', slug: 'ribam', icon: '🐟' },
  { name: 'Птахам', slug: 'ptakham', icon: '🐦' },
  { name: 'Гризунам', slug: 'gryzunam', icon: '🐭' },
  { name: 'Рептиліям', slug: 'reptiliyam', icon: '🦎' },
]

const reviews = [
  {
    name: 'Гарасимчук Андріана',
    time: '18 год тому',
    text: 'Дякую за якість корму, гарне обслуговування і швидку доставку. Дуже подобається. Удачі Вам, успіхів, натхнення і процвітання.',
    rating: 5,
  },
  {
    name: 'Гарасимчук Андріана',
    time: 'День тому',
    text: 'Хочу висловити щиру подяку зоомагазину ЗооПрофі за професіоналізм і турботу! Персонал тут неймовірно ввічливий, уважний і дійсно любить тварин.',
    rating: 5,
  },
  {
    name: 'Гарасимчук Андріана',
    time: 'Місяць тому',
    text: 'Дуже подобається магазин!!! Великій вибір !!! Колектив дуже хороший! Продавці профі в своїй справі як продавці, так і у ветпитаннях!!!',
    rating: 5,
  },
]

const brands = [
  { name: 'Royal Canin', slug: 'royal-canin' },
  { name: 'Pedigree', slug: 'pedigree' },
  { name: 'Whiskas', slug: 'whiskas' },
  { name: 'Kitekat', slug: 'kitekat' },
  { name: 'Acana', slug: 'acana' },
  { name: 'Orijen', slug: 'orijen' },
  { name: "Hill's", slug: 'hills' },
  { name: 'Purina', slug: 'purina' },
]

export default async function HomePage() {
  const [{ products }, locations] = await Promise.all([
    getActiveProducts({ limit: 16 }),
    getLocations(),
  ])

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
                sizes="(max-width: 767px) 42vw, (max-width: 1280px) 50vw, 600px"
                className="h-auto w-full max-w-[600px] object-contain"
              />
            </div>
          </div>
        </div>
      </section>

      <ProductCarousel>
        {products.map(product => <ProductCard key={product.id} product={product} />)}
      </ProductCarousel>

      <section className="bg-brand-light/40 py-12">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="rounded-xl bg-white p-6 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand/10">
                <Image src="/Delivery.svg" alt="Доставка" width={36} height={28} className="h-8 w-auto" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900">Доставка по Україні</h3>
              <p className="mt-2 text-base text-gray-500">Безкоштовна доставка від 1000 грн</p>
            </div>
            <div className="rounded-xl bg-white p-6 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand/10">
                <Image src="/Consultations.svg" alt="Консультації" width={36} height={34} className="h-8 w-auto" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900">Допоможемо та проконсультуємо</h3>
              <p className="mt-2 text-base text-gray-500">Відповімо на всі питання та допоможемо з вибором</p>
            </div>
            <div className="rounded-xl bg-white p-6 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand/10">
                <Image src="/Satisfied Pets.svg" alt="Задоволені улюбленці" width={44} height={22} className="h-8 w-auto" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900">Задоволені пухнастики</h3>
              <p className="mt-2 text-base text-gray-500">Якісні та свіжі товари</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-3xl font-bold text-gray-900">Акції</h2>
          <Link href="/promotions" className="text-base font-medium text-brand hover:text-brand-dark transition-colors">
            Всі акції →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {products.slice(0, 4).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
        <div className="mt-8 text-center">
          <Link
            href="/search"
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-6 py-2.5 text-base font-semibold text-text-on-brand hover:bg-brand-dark transition-colors"
          >
            Більше
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </Link>
        </div>
      </section>

      <section className="bg-gray-50 py-12">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="mb-8 text-3xl font-bold text-gray-900">Популярні бренди</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {brands.map((brand) => (
              <Link
                key={brand.slug}
                href={`/search?brand=${brand.slug}`}
                className="flex items-center justify-center rounded-xl border border-gray-200 bg-white px-6 py-8 text-center transition-shadow hover:shadow-md hover:border-brand/30"
              >
                <span className="text-xl font-semibold text-gray-700">{brand.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-3xl font-bold text-gray-900">Відгуки</h2>
          <div className="flex gap-2">
            <Button variant="outline" size="icon">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
            </Button>
            <Button variant="outline" size="icon">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
            </Button>
          </div>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {reviews.map((review, i) => (
            <div key={i} className="rounded-xl border border-gray-200 bg-white p-6">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand font-semibold">
                  {review.name.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-semibold text-gray-900 truncate">{review.name}</p>
                    <span className="shrink-0 text-sm text-gray-400">{review.time}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, j) => (
                      <svg key={j} xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill={j < review.rating ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" className={j < review.rating ? 'text-star' : 'text-gray-300'}>
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                      </svg>
                    ))}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-base leading-relaxed text-gray-600">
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
