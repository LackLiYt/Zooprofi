import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight, Percent, Search } from 'lucide-react'
import { PET_CATEGORIES } from '@/lib/pet-categories'
import { PetIcon } from '@/components/pet-icon'

export const metadata: Metadata = {
  title: 'Каталог',
  description: 'Товари для собак, котів, риб, птахів, гризунів та рептилій. Акції та вигідні пропозиції.',
}

const PRIMARY_PET_TYPES = new Set(['dog', 'cat'])

export default function CatalogPage() {
  const primaryCategories = PET_CATEGORIES.filter((c) => PRIMARY_PET_TYPES.has(c.petType))
  const secondaryCategories = PET_CATEGORIES.filter((c) => !PRIMARY_PET_TYPES.has(c.petType))

  return (
    <div className="bg-brand-light/20">
      <div className="mx-auto max-w-3xl px-4 py-6 md:py-10">
        <nav
          aria-label="Навігація"
          className="mb-3 hidden items-center gap-1.5 text-sm text-muted-foreground md:flex"
        >
          <Link href="/" className="hover:text-foreground hover:underline">
            Головна
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-foreground">Каталог</span>
        </nav>

        <h1 className="text-2xl font-bold tracking-tight text-text-on-brand md:text-3xl">
          Каталог
        </h1>

        <form action="/search" method="get" role="search" className="mt-4 md:hidden">
          <div className="relative">
            <input
              type="search"
              name="q"
              aria-label="Пошук товару"
              placeholder="Пошук корму, бренду або артикулу..."
              className="h-11 w-full rounded-xl border border-border/80 bg-white px-4 pr-12 text-sm text-foreground shadow-[0_2px_6px_rgba(47,54,64,0.06)] outline-none placeholder:text-muted-foreground transition-[border-color,box-shadow] focus:border-brand focus:ring-2 focus:ring-brand/25"
            />
            <button
              type="submit"
              aria-label="Шукати"
              className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-text-on-brand/70 transition-colors hover:bg-brand-light/40 hover:text-text-on-brand"
            >
              <Search size={18} aria-hidden="true" />
            </button>
          </div>
        </form>

        <nav aria-label="Товари за типом тварини" className="mt-5">
          <div className="grid grid-cols-2 gap-3">
            {primaryCategories.map((category) => (
              <Link
                key={category.slug}
                href={`/categories/${category.slug}`}
                className="group flex min-h-[124px] flex-col justify-between rounded-2xl border border-brand/35 bg-[linear-gradient(160deg,#ffffff_0%,#fff8e8_100%)] p-4 shadow-[0_4px_14px_rgba(47,54,64,0.06)] transition-[transform,border-color,box-shadow] duration-150 hover:border-brand/70 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-dark focus-visible:ring-offset-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand/20 text-text-on-brand transition-colors group-hover:bg-brand/30">
                    <PetIcon type={category.petType} className="size-7" />
                  </span>
                  <ChevronRight
                    className="mt-1 size-4 shrink-0 text-text-on-brand/45 transition-transform group-hover:translate-x-0.5 group-hover:text-text-on-brand"
                    aria-hidden="true"
                  />
                </div>
                <span className="mt-3 text-base font-bold tracking-tight text-text-on-brand">
                  {category.label}
                </span>
              </Link>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3">
            {secondaryCategories.map((category) => (
              <Link
                key={category.slug}
                href={`/categories/${category.slug}`}
                className="group flex min-h-[104px] flex-col justify-between rounded-2xl border border-border/80 bg-card p-3.5 shadow-[0_2px_8px_rgba(47,54,64,0.05)] transition-[transform,border-color,box-shadow] duration-150 hover:border-brand/55 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-dark focus-visible:ring-offset-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-light/45 text-text-on-brand transition-colors group-hover:bg-brand/25">
                    <PetIcon type={category.petType} className="size-6" />
                  </span>
                  <ChevronRight
                    className="mt-1 size-4 shrink-0 text-text-on-brand/35 transition-transform group-hover:translate-x-0.5 group-hover:text-text-on-brand"
                    aria-hidden="true"
                  />
                </div>
                <span className="mt-2.5 text-[15px] font-semibold tracking-tight text-foreground">
                  {category.label}
                </span>
              </Link>
            ))}
          </div>

          <Link
            href="/promotions"
            className="group mt-4 flex min-h-[72px] items-center gap-3.5 rounded-2xl border border-brand/45 bg-[radial-gradient(ellipse_at_88%_50%,#ffffff_0%,#fff8e6_56%,#fce7b2_100%)] p-3.5 shadow-[0_4px_16px_rgba(196,125,10,0.12)] transition-[transform,border-color,box-shadow] duration-150 hover:border-brand active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-dark focus-visible:ring-offset-2"
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-discount-bg text-white shadow-xs">
              <Percent className="size-5" strokeWidth={2.4} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold leading-tight text-text-on-brand">
                Акції
              </span>
              <span className="mt-0.5 block text-xs font-medium text-text-on-brand/75">
                Знижки та вигідні пропозиції
              </span>
            </span>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-text-on-brand/10 text-text-on-brand transition-transform group-hover:translate-x-0.5">
              <ChevronRight className="size-4" aria-hidden="true" />
            </span>
          </Link>
        </nav>
      </div>
    </div>
  )
}
