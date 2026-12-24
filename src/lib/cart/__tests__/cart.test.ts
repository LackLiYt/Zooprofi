import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateCartTotals,
  calculatePromoDiscount,
  FREE_SHIPPING_THRESHOLD,
  isPromoEligibleForUser,
  pluralizeProducts,
} from '../utils'

test('pluralizes Ukrainian product counts correctly', () => {
  assert.equal(pluralizeProducts(1), 'товар')
  assert.equal(pluralizeProducts(2), 'товари')
  assert.equal(pluralizeProducts(4), 'товари')
  assert.equal(pluralizeProducts(5), 'товарів')
  assert.equal(pluralizeProducts(11), 'товарів')
  assert.equal(pluralizeProducts(12), 'товарів')
  assert.equal(pluralizeProducts(21), 'товар')
  assert.equal(pluralizeProducts(23), 'товари')
})

test('calculates cart totals with sale savings, promo savings, and free shipping progress', () => {
  const totals = calculateCartTotals(
    [
      { price: 400, compareAtPrice: 500, qty: 2 },
      { price: 200, compareAtPrice: null, qty: 1 },
    ],
    100
  )

  assert.equal(totals.totalItems, 3)
  assert.equal(totals.subtotal, 1000)
  assert.equal(totals.originalSubtotal, 1200)
  assert.equal(totals.saleSavings, 200)
  assert.equal(totals.promoSavings, 100)
  assert.equal(totals.total, 900)
  assert.equal(totals.remainingForFreeShipping, FREE_SHIPPING_THRESHOLD - 900)
  assert.equal(totals.qualifiesForFreeShipping, false)

  const free = calculateCartTotals([{ price: FREE_SHIPPING_THRESHOLD, qty: 1 }], 0)
  assert.equal(free.qualifiesForFreeShipping, true)
  assert.equal(free.remainingForFreeShipping, 0)
  assert.equal(free.freeShippingProgress, 100)
})

test('calculates percent and fixed promo discounts safely', () => {
  assert.equal(
    calculatePromoDiscount({ discount_type: 'percent', discount_value: 15 }, 1000),
    150
  )
  assert.equal(
    calculatePromoDiscount({ discount_type: 'percent', discount_value: 150 }, 500),
    500
  )
  assert.equal(
    calculatePromoDiscount({ discount_type: 'fixed', discount_value: 250 }, 200),
    200
  )
  assert.equal(
    calculatePromoDiscount(
      { discount_type: 'fixed', discount_value: 100, min_order_total: 600 },
      500
    ),
    0
  )
})

test('enforces personalized promo eligibility and opt-out flag', () => {
  assert.equal(isPromoEligibleForUser({ is_personalized: false }, null).ok, true)

  const personalForA = { is_personalized: true, target_user_id: 'user-a', target_tag: null }
  assert.equal(isPromoEligibleForUser(personalForA, null).ok, false)
  assert.equal(
    isPromoEligibleForUser(personalForA, { id: 'user-b', personal_promo_enabled: true }).ok,
    false
  )
  assert.equal(
    isPromoEligibleForUser(personalForA, { id: 'user-a', personal_promo_enabled: false }).ok,
    false
  )
  assert.equal(
    isPromoEligibleForUser(personalForA, { id: 'user-a', personal_promo_enabled: true }).ok,
    true
  )

  const tagPromo = { is_personalized: true, target_user_id: null, target_tag: 'vip' }
  assert.equal(
    isPromoEligibleForUser(tagPromo, {
      id: 'user-a',
      personal_promo_enabled: true,
      promo_tags: ['cat_owner'],
    }).ok,
    false
  )
  assert.equal(
    isPromoEligibleForUser(tagPromo, {
      id: 'user-a',
      personal_promo_enabled: true,
      promo_tags: ['vip', 'cat_owner'],
    }).ok,
    true
  )
})
