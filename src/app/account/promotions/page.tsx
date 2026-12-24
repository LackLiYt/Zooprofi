import Link from 'next/link'
import { Tag, Wallet } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getCurrentProfile, getUserPersonalizedPromoCodes } from '@/lib/queries/profile'
import { getCurrentPets } from '@/lib/queries/pets'
import { getActiveProducts } from '@/lib/queries/products'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ProductCard } from '@/components/product-card'
import { PersonalPromoToggle } from '@/components/personal-promo-toggle'
import { ApplyPromoButton } from '@/components/apply-promo-button'

export default async function AccountPromotionsPage() {
  const supabase = await createClient()
  const [{ data: { user } }, profile, pets] = await Promise.all([
    supabase.auth.getUser(),
    getCurrentProfile(),
    getCurrentPets(),
  ])

  if (!user || !profile) return null

  const enabled = Boolean(profile.personal_promo_enabled ?? true)
  const tags = (profile.promo_tags as string[] | null) ?? []

  const [promoCodes, bonusRes] = await Promise.all([
    getUserPersonalizedPromoCodes(user.id, enabled, tags),
    supabase.rpc('get_user_bonus_balance', { p_user_id: user.id }),
  ])
  const bonusBalance = Number(bonusRes.data ?? 0)

  // Match discounted products to the user's pet species when personalized promos are enabled
  let petDeals: Awaited<ReturnType<typeof getActiveProducts>>['products'] = []
  if (enabled) {
    const speciesList = Array.from(
      new Set(
        (pets ?? [])
          .map((p: { species: string }) => p.species)
          .filter((s) => s === 'cat' || s === 'dog')
      )
    )

    if (speciesList.length > 0) {
      const results = await Promise.all(
        speciesList.map((petType) => getActiveProducts({ onSale: true, petType, limit: 4 }))
      )
      const seen = new Set<number>()
      for (const r of results) {
        for (const p of r.products) {
          if (!seen.has(p.id)) {
            seen.add(p.id)
            petDeals.push(p)
          }
        }
      }
      petDeals = petDeals.slice(0, 8)
    }

    if (petDeals.length === 0) {
      const { products } = await getActiveProducts({ onSale: true, limit: 4 })
      petDeals = products
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Персональні акції
        </h1>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <Badge
                key={tag}
                variant="outline"
                className="border-brand/50 bg-brand-light/30 text-foreground"
              >
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/40 bg-brand-light/20 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Wallet size={18} className="text-brand-dark" />
          <span className="text-sm font-medium text-foreground">Бонусний баланс</span>
        </div>
        <span className="text-lg font-bold tabular-nums text-foreground">
          {formatPrice(bonusBalance)}
        </span>
      </div>

      <PersonalPromoToggle userId={profile.id} initialEnabled={enabled} />

      {!enabled ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Персоналізовані акції зараз вимкнені. Увімкніть перемикач вище, щоб отримувати особисті
            промокоди та підбірки знижок для ваших улюбленців.
          </p>
        </div>
      ) : (
        <>
          <section aria-labelledby="personal-codes-heading">
            <h2
              id="personal-codes-heading"
              className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground"
            >
              <Tag size={16} className="text-brand-dark" />
              Ваші промокоди
            </h2>

            {promoCodes.length === 0 ? (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                Активних персональних промокодів поки немає — перевіряйте цю сторінку або
                підпишіться на сповіщення у Telegram.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {promoCodes.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-brand/40 bg-brand-light/20 p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-bold text-foreground">
                          {p.code}
                        </span>
                        <Badge className="bg-brand text-text-on-brand hover:bg-brand">
                          {p.discount_type === 'percent'
                            ? `−${p.discount_value}%`
                            : `−${formatPrice(p.discount_value)}`}
                        </Badge>
                      </div>
                      {p.description && (
                        <p className="text-sm text-foreground/80">{p.description}</p>
                      )}
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                        {p.min_order_total != null && (
                          <span>Від {formatPrice(p.min_order_total)}</span>
                        )}
                        {p.expires_at && (
                          <span>
                            До {new Date(p.expires_at).toLocaleDateString('uk-UA')}
                          </span>
                        )}
                      </div>
                    </div>
                    <ApplyPromoButton
                      code={p.code}
                      discountType={p.discount_type}
                      discountValue={p.discount_value}
                      description={p.description}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="pet-deals-heading" className="border-t pt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 id="pet-deals-heading" className="text-base font-semibold text-foreground">
                Підібрані акційні товари
              </h2>
              <Button
                variant="link"
                size="sm"
                className="px-0 text-brand-dark"
                nativeButton={false}
                render={<Link href="/promotions" />}
              >
                Усі акції
              </Button>
            </div>
            {petDeals.length === 0 ? (
              <p className="text-sm text-muted-foreground">Зараз акційних товарів немає.</p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {petDeals.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
