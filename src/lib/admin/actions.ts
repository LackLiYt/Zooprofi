'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireStaff } from '@/lib/auth/require-staff'
import { isValidCoords } from '@/lib/maps'
import { createTelegramApiClient } from '@/lib/telegram/api'
import { escapeHtml } from '@/lib/notifications/templates'
import { refresh, revalidatePath, revalidateTag } from 'next/cache'

const ALLOWED_PRODUCT_FIELDS = [
  'sku',
  'name',
  'slug',
  'description',
  'category_id',
  'brand_id',
  'price',
  'compare_at_price',
  'base_price',
  'active_promotion_id',
  'stock_qty',
  'is_active',
  'source',
  'attributes',
  'images',
] as const

const ALLOWED_LOCATION_FIELDS = [
  'name',
  'city',
  'address',
  'address_short',
  'phone',
  'lat',
  'lng',
  'hours_open',
  'hours_close',
  'features',
  'rating',
  'review_count',
  'google_place_id',
  'sort_order',
  'is_active',
] as const

const ASSIGNABLE_ROLES = new Set(['customer', 'pet_owner', 'manager'])

function sanitizeImages(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((url): url is string => typeof url === 'string' && /^https?:\/\//i.test(url.trim()))
    .map((url) => url.trim())
    .slice(0, 10)
}

function pickAllowed<T extends readonly string[]>(
  input: Record<string, unknown>,
  allowed: T
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(input, key)) {
      out[key] = input[key]
    }
  }
  return out
}

async function auditLog(
  actorId: string,
  action: string,
  targetTable: string,
  targetId?: string,
  details?: Record<string, unknown>
) {
  const supabase = await createClient()
  await supabase.from('admin_audit_log').insert({
    actor_id: actorId,
    action,
    target_table: targetTable,
    target_id: targetId,
    details,
  })
}

function revalidateCatalog() {
  revalidatePath('/')
  revalidatePath('/promotions')
  revalidatePath('/products/[slug]', 'page')
  revalidatePath('/categories/[slug]', 'page')
  revalidatePath('/search')
}

export async function updateProduct(id: number, data: Record<string, unknown>) {
  const { supabase, user } = await requireStaff()
  if (!Number.isInteger(id) || id <= 0) throw new Error('Некоректний ID товару')

  const safeData = pickAllowed(data, ALLOWED_PRODUCT_FIELDS)
  if (typeof safeData.price === 'number') {
    if (!Number.isFinite(safeData.price) || safeData.price <= 0) {
      throw new Error('Ціна має бути більшою за 0')
    }
    const compareAt =
      typeof safeData.compare_at_price === 'number' &&
      Number.isFinite(safeData.compare_at_price) &&
      safeData.compare_at_price > safeData.price
        ? safeData.compare_at_price
        : null
    safeData.compare_at_price = compareAt
    // Keep base_price aligned with manual edits so promotions engine doesn't revert prices
    safeData.base_price = compareAt ?? safeData.price
    safeData.active_promotion_id = null
  }
  if (typeof safeData.stock_qty === 'number') {
    if (!Number.isInteger(safeData.stock_qty) || safeData.stock_qty < 0) {
      throw new Error('Залишок має бути цілим невід’ємним числом')
    }
  }

  if ('images' in safeData) {
    safeData.images = sanitizeImages(safeData.images)
  }

  const { error } = await supabase.from('products').update(safeData).eq('id', id)
  if (error) {
    if (error.code === '23505') throw new Error('Товар із таким SKU або slug вже існує')
    throw new Error(error.message)
  }

  await auditLog(user.id, 'update', 'products', String(id), safeData)
  revalidatePath('/admin/products')
  revalidatePath(`/admin/products/${id}`)
  revalidateCatalog()
}

export async function createProduct(data: Record<string, unknown>) {
  const { supabase, user } = await requireStaff()
  const safeData = pickAllowed(data, ALLOWED_PRODUCT_FIELDS)

  if (typeof safeData.price !== 'number' || !Number.isFinite(safeData.price) || safeData.price <= 0) {
    throw new Error('Ціна має бути більшою за 0')
  }
  if (typeof safeData.stock_qty !== 'number' || !Number.isInteger(safeData.stock_qty) || safeData.stock_qty < 0) {
    throw new Error('Залишок має бути цілим невід’ємним числом')
  }

  const compareAt =
    typeof safeData.compare_at_price === 'number' &&
    Number.isFinite(safeData.compare_at_price) &&
    safeData.compare_at_price > safeData.price
      ? safeData.compare_at_price
      : null
  safeData.compare_at_price = compareAt
  safeData.base_price = compareAt ?? safeData.price
  if ('images' in safeData) {
    safeData.images = sanitizeImages(safeData.images)
  }

  const { data: product, error } = await supabase
    .from('products')
    .insert(safeData)
    .select('id')
    .single()

  if (error || !product) {
    if (error?.code === '23505') throw new Error('Товар із таким SKU або slug вже існує')
    throw new Error(error?.message ?? 'Не вдалося створити товар')
  }

  await auditLog(user.id, 'create', 'products', String(product.id), safeData)
  revalidatePath('/admin/products')
  revalidateCatalog()
  return product.id
}

export async function adjustStock(id: number, delta: number) {
  const { supabase, user } = await requireStaff()
  if (!Number.isInteger(id) || id <= 0) throw new Error('Некоректний ID товару')
  if (!Number.isInteger(delta) || delta === 0) throw new Error('Некоректна зміна залишку')

  const { data: newQty, error } = await supabase.rpc('adjust_product_stock_atomic', {
    p_product_id: id,
    p_delta: delta,
  })
  if (error) throw new Error(error.message)

  await auditLog(user.id, 'adjust_stock', 'products', String(id), {
    delta,
    stock_qty: newQty,
  })
  revalidatePath('/admin/products')
  revalidatePath(`/admin/products/${id}`)
  revalidateCatalog()
}

export async function toggleProductActive(id: number, isActive: boolean) {
  const { supabase, user } = await requireStaff()

  const { error } = await supabase
    .from('products')
    .update({ is_active: Boolean(isActive) })
    .eq('id', id)
  if (error) throw new Error(error.message)

  await auditLog(user.id, 'toggle_active', 'products', String(id), { is_active: Boolean(isActive) })
  revalidatePath('/admin/products')
  revalidatePath(`/admin/products/${id}`)
  revalidateCatalog()
}

export async function deleteProduct(id: number) {
  const { supabase, user } = await requireStaff()

  const { error } = await supabase.from('products').delete().eq('id', id)
  if (error) {
    if (error.code === '23503') {
      throw new Error(
        'Неможливо видалити товар, оскільки він є в існуючих замовленнях. Деактивуйте його замість видалення.'
      )
    }
    throw new Error(error.message)
  }

  await auditLog(user.id, 'delete', 'products', String(id))
  revalidatePath('/admin/products')
  revalidateCatalog()
}

export async function getAdminDashboard() {
  const { supabase } = await requireStaff()

  const [
    { count: productsCount },
    { count: activeCount },
    { count: onSaleCount },
    { count: ordersCount },
    { count: usersCount },
  ] = await Promise.all([
    supabase.from('products').select('id', { count: 'exact', head: true }),
    supabase.from('products').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .eq('is_on_sale', true),
    supabase.from('orders').select('id', { count: 'exact', head: true }),
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .in('role', ['customer', 'pet_owner']),
  ])

  const { data: revenueRows } = await supabase
    .from('orders')
    .select('total, currency')
    .eq('payment_status', 'paid')
    .limit(5000)

  const revenue = revenueRows?.reduce((sum, o) => sum + Number(o.total ?? 0), 0) ?? 0

  const { data: lowStock } = await supabase
    .from('products')
    .select('id, sku, name, stock_qty')
    .lte('stock_qty', 5)
    .order('stock_qty', { ascending: true })
    .limit(10)

  const recentOrders = await getAdminOrders(5)

  const { data: ordersByStatus } = await supabase
    .from('orders')
    .select('status')
    .limit(5000)

  const statusCounts: Record<string, number> = {}
  for (const o of ordersByStatus ?? []) {
    statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1
  }

  return {
    productsCount: productsCount ?? 0,
    activeCount: activeCount ?? 0,
    ordersCount: ordersCount ?? 0,
    usersCount: usersCount ?? 0,
    revenue,
    lowStock: lowStock ?? [],
    onSaleCount: onSaleCount ?? 0,
    recentOrders,
    statusCounts,
  }
}

export async function updateOrderStatus(orderId: string, status: string) {
  const { supabase, user } = await requireStaff()
  const { error } = await supabase.rpc('set_order_status_with_audit', {
    p_order_id: orderId,
    p_new_status: status,
    p_source: 'admin',
    p_actor_id: user.id,
  })
  if (error) {
    if (error.message.includes('invalid_status_transition')) {
      throw new Error('Неможливо змінити статус скасованого або поверненого замовлення')
    }
    throw new Error(error.message)
  }

  // Best-effort instant delivery to linked customer Telegram and sync of all admin cards
  try {
    const { dispatchPendingNotifications, syncAdminOrderCards } = await import(
      '@/lib/notifications/dispatcher'
    )
    const admin = createAdminClient()
    await dispatchPendingNotifications(admin, { orderId })
    await syncAdminOrderCards(admin, { orderId, actorLabel: 'Адмінка' })
  } catch (err) {
    console.error('updateOrderStatus notification error:', err)
  }

  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${orderId}`)
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/account/orders')
  refresh()
}

export async function updateUserRole(userId: string, role: string) {
  const { supabase, user, role: callerRole } = await requireStaff()

  if (callerRole !== 'admin') {
    throw new Error('Лише адміністратор може змінювати ролі')
  }
  if (userId === user.id) {
    throw new Error('Не можна змінювати власну роль')
  }
  if (!ASSIGNABLE_ROLES.has(role)) {
    throw new Error('Недопустима роль користувача')
  }

  const { data: target } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle()

  if (!target) throw new Error('Користувача не знайдено')
  if (target.role === 'admin') {
    throw new Error('Не можна змінювати роль іншого адміністратора')
  }

  const { error } = await supabase
    .from('profiles')
    .update({ role })
    .eq('id', userId)

  if (error) throw new Error(error.message)

  await auditLog(user.id, 'update_role', 'profiles', userId, { new_role: role })
  revalidatePath('/admin/users')
}

export async function getAdminProducts() {
  const { supabase } = await requireStaff()
  const rows: AdminProductRow[] = []
  let from = 0
  const pageSize = 1000

  while (true) {
    const { data } = await supabase
      .from('products')
      .select(`
        id, sku, name, slug, price, compare_at_price, stock_qty, is_active, source, updated_at,
        category:categories(name, pet_type),
        brand:brands(name)
      `)
      .order('updated_at', { ascending: false })
      .range(from, from + pageSize - 1)

    if (!data || data.length === 0) break
    rows.push(...(data as unknown as AdminProductRow[]))
    if (data.length < pageSize) break
    from += pageSize
  }

  return rows
}

interface AdminProductRow {
  id: number
  sku: string
  name: string
  slug: string
  price: number
  compare_at_price: number | null
  stock_qty: number
  is_active: boolean
  source: string
  updated_at: string
  category: { name: string; pet_type: string | null } | null
  brand: { name: string } | null
}

export async function getAdminOrders(limit = 500) {
  const { supabase } = await requireStaff()
  const { data } = await supabase
    .from('orders')
    .select(`
      id, user_id, status, total, currency, payment_status, payment_provider, created_at,
      customer_name, customer_email, customer_phone
    `)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (!data) return []

  const userIds = Array.from(new Set(data.map((o) => o.user_id).filter(Boolean) as string[]))
  const { data: profiles } =
    userIds.length > 0
      ? await supabase.from('profiles').select('id, full_name, phone').in('id', userIds)
      : { data: [] }

  const profileMap = new Map(profiles?.map((p) => [p.id, p]) ?? [])

  return data.map((order) => ({
    ...order,
    profiles: order.user_id ? (profileMap.get(order.user_id) ?? null) : null,
  }))
}

export async function getAdminUsers() {
  const { supabase } = await requireStaff()
  const { data } = await supabase
    .from('profiles')
    .select(
      'id, full_name, phone, first_name, last_name, role, personal_promo_enabled, promo_tags, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(1000)

  return data ?? []
}

export async function updateUserPromoTags(userId: string, tags: string[]) {
  const { user } = await requireStaff()
  const admin = createAdminClient()

  const cleanTags = Array.from(
    new Set(
      tags
        .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9_-]/g, ''))
        .filter(Boolean)
    )
  ).slice(0, 12)

  const { data: before } = await admin
    .from('profiles')
    .select('id, promo_tags')
    .eq('id', userId)
    .maybeSingle()

  if (!before) throw new Error('Користувача не знайдено')

  const prevSet = new Set((before.promo_tags as string[] | null) ?? [])
  const addedTags = cleanTags.filter((t) => !prevSet.has(t))

  // Use service_role after requireStaff() so both admin AND manager can update promo_tags reliably
  const { data: updatedRow, error } = await admin
    .from('profiles')
    .update({ promo_tags: cleanTags })
    .eq('id', userId)
    .select('id')
    .maybeSingle()

  if (error || !updatedRow) {
    throw new Error(error?.message ?? 'Не вдалося оновити теги користувача')
  }

  await auditLog(user.id, 'update_promo_tags', 'profiles', userId, { promo_tags: cleanTags })

  // Best-effort Telegram notifications for any newly unlocked tag-based promo codes
  if (addedTags.length > 0) {
    try {
      const {
        dispatchPendingNotifications,
        enqueuePersonalPromoNotification,
      } = await import('@/lib/notifications/dispatcher')

      const [{ data: tagPromos }, { data: usages }] = await Promise.all([
        admin
          .from('promo_codes')
          .select(
            'id, code, discount_type, discount_value, min_order_total, expires_at, description, max_uses, used_count'
          )
          .eq('is_active', true)
          .eq('is_personalized', true)
          .in('target_tag', addedTags),
        admin.from('promo_code_usages').select('promo_code_id').eq('user_id', userId),
      ])

      const usedIds = new Set((usages ?? []).map((u) => u.promo_code_id))
      const now = Date.now()
      let queued = 0

      for (const p of tagPromos ?? []) {
        if (usedIds.has(p.id)) continue
        if (p.max_uses != null && p.used_count >= p.max_uses) continue
        if (p.expires_at && new Date(p.expires_at).getTime() <= now) continue

        const ok = await enqueuePersonalPromoNotification(admin, {
          userId,
          promoId: p.id,
          code: p.code,
          discountType: p.discount_type,
          discountValue: Number(p.discount_value),
          minOrderTotal: p.min_order_total != null ? Number(p.min_order_total) : null,
          expiresAt: p.expires_at,
          description: p.description,
        })
        if (ok) queued += 1
      }

      if (queued > 0) {
        await dispatchPendingNotifications(admin, { recipientUserId: userId })
      }
    } catch (err) {
      console.error('updateUserPromoTags notification error:', err)
    }
  }

  revalidatePath('/admin/users')
  revalidatePath('/account/promotions')
}

export async function issuePersonalPromoCode(input: {
  userId: string
  code: string
  discountType: 'percent' | 'fixed'
  discountValue: number
  minOrderTotal?: number | null
  expiresAt?: string | null
  description?: string | null
}) {
  const { supabase, user } = await requireStaff()
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
  if (code.length < 3 || code.length > 32) {
    throw new Error('Код має містити від 3 до 32 латинських символів/цифр')
  }
  if (!Number.isFinite(input.discountValue) || input.discountValue <= 0) {
    throw new Error('Знижка має бути більшою за 0')
  }
  if (input.discountType === 'percent' && input.discountValue > 90) {
    throw new Error('Відсоткова знижка не може перевищувати 90%')
  }

  const { data, error } = await supabase
    .from('promo_codes')
    .insert({
      code,
      discount_type: input.discountType,
      discount_value: input.discountValue,
      min_order_total: input.minOrderTotal ?? null,
      max_uses: 1,
      used_count: 0,
      expires_at: input.expiresAt || null,
      is_active: true,
      is_personalized: true,
      target_user_id: input.userId,
      description: input.description?.trim() || null,
    })
    .select('id, code')
    .single()

  if (error) {
    if (error.code === '23505') throw new Error(`Промокод ${code} уже існує`)
    throw new Error(error.message)
  }

  await auditLog(user.id, 'issue_personal_promo', 'promo_codes', String(data.id), {
    target_user_id: input.userId,
    code: data.code,
    discount_type: input.discountType,
    discount_value: input.discountValue,
  })

  // Best-effort instant Telegram notification to the customer
  try {
    const {
      dispatchPendingNotifications,
      enqueuePersonalPromoNotification,
    } = await import('@/lib/notifications/dispatcher')
    const admin = createAdminClient()

    const queued = await enqueuePersonalPromoNotification(admin, {
      userId: input.userId,
      promoId: data.id,
      code: data.code,
      discountType: input.discountType,
      discountValue: input.discountValue,
      minOrderTotal: input.minOrderTotal ?? null,
      expiresAt: input.expiresAt || null,
      description: input.description?.trim() || null,
    })
    if (queued) {
      await dispatchPendingNotifications(admin, { recipientUserId: input.userId })
    }
  } catch (err) {
    console.error('issuePersonalPromoCode notification error:', err)
  }

  revalidatePath('/admin/users')
  revalidatePath('/account/promotions')
  return data
}

export interface AdminLocationRow {
  id: string
  name: string
  city: string
  address: string
  address_short: string
  phone: string
  lat: number
  lng: number
  rating: number
  review_count: number
  google_place_id: string | null
  hours_open: string
  hours_close: string
  features: string[]
  is_active: boolean
  sort_order: number
  created_at: string
}

export async function getAdminLocations(): Promise<AdminLocationRow[]> {
  const { supabase } = await requireStaff()
  const { data } = await supabase
    .from('locations')
    .select(
      'id, name, city, address, address_short, phone, lat, lng, rating, review_count, google_place_id, hours_open, hours_close, features, is_active, sort_order, created_at'
    )
    .order('sort_order', { ascending: true })
    .returns<AdminLocationRow[]>()

  return data ?? []
}

export async function createLocation(input: Record<string, unknown>) {
  const { supabase, user } = await requireStaff()
  const safeData = pickAllowed(input, ALLOWED_LOCATION_FIELDS)

  const name = typeof safeData.name === 'string' ? safeData.name.trim() : ''
  const city = typeof safeData.city === 'string' ? safeData.city.trim() : ''
  const address = typeof safeData.address === 'string' ? safeData.address.trim() : ''
  const addressShort =
    typeof safeData.address_short === 'string' ? safeData.address_short.trim() : ''
  const lat = Number(safeData.lat)
  const lng = Number(safeData.lng)

  if (!name || !city || !address || !addressShort) {
    throw new Error('Заповніть назву, місто та адресу магазину')
  }
  if (!isValidCoords(lat, lng)) {
    throw new Error('Невірні координати магазину')
  }

  const payload = {
    ...safeData,
    name,
    city,
    address,
    address_short: addressShort,
    lat,
    lng,
  }

  const { data, error } = await supabase
    .from('locations')
    .insert(payload)
    .select('id')
    .single()

  if (error || !data) throw new Error(error?.message ?? 'Не вдалося додати магазин')

  await auditLog(user.id, 'create', 'locations', String(data.id), payload)
  revalidateTag('locations', { expire: 0 })
  revalidatePath('/')
  revalidatePath('/checkout')
  revalidatePath('/admin/locations')
  return data.id
}

export async function updateLocation(id: string, input: Record<string, unknown>) {
  const { supabase, user } = await requireStaff()
  const cleanId = id.trim()
  if (!cleanId) throw new Error('Некоректний ID магазину')

  const safeData = pickAllowed(input, ALLOWED_LOCATION_FIELDS)
  const name = typeof safeData.name === 'string' ? safeData.name.trim() : ''
  const city = typeof safeData.city === 'string' ? safeData.city.trim() : ''
  const address = typeof safeData.address === 'string' ? safeData.address.trim() : ''
  const addressShort =
    typeof safeData.address_short === 'string' ? safeData.address_short.trim() : ''
  const lat = Number(safeData.lat)
  const lng = Number(safeData.lng)

  if (!name || !city || !address || !addressShort) {
    throw new Error('Заповніть назву, місто та адресу магазину')
  }
  if (!isValidCoords(lat, lng)) {
    throw new Error('Невірні координати: широта −90…90, довгота −180…180, не 0,0')
  }

  const features = Array.isArray(safeData.features)
    ? safeData.features.map((f) => String(f).trim()).filter(Boolean)
    : []
  const ratingRaw = Number(safeData.rating)
  const rating = Number.isFinite(ratingRaw) ? Math.min(5, Math.max(0, Math.round(ratingRaw * 10) / 10)) : 0
  const reviewCountRaw = Number(safeData.review_count)
  const reviewCount = Number.isFinite(reviewCountRaw) ? Math.max(0, Math.trunc(reviewCountRaw)) : 0
  const googlePlaceId =
    typeof safeData.google_place_id === 'string' && safeData.google_place_id.trim()
      ? safeData.google_place_id.trim()
      : null
  const sortOrderRaw = Number(safeData.sort_order)
  const sortOrder = Number.isFinite(sortOrderRaw) ? Math.trunc(sortOrderRaw) : 0

  const payload = {
    name,
    city,
    address,
    address_short: addressShort,
    phone: typeof safeData.phone === 'string' ? safeData.phone.trim() : '',
    lat,
    lng,
    hours_open: typeof safeData.hours_open === 'string' && safeData.hours_open.trim() ? safeData.hours_open.trim() : '09:00',
    hours_close: typeof safeData.hours_close === 'string' && safeData.hours_close.trim() ? safeData.hours_close.trim() : '18:00',
    features,
    rating,
    review_count: reviewCount,
    google_place_id: googlePlaceId,
    sort_order: sortOrder,
    is_active: Boolean(safeData.is_active),
  }

  const { data, error } = await supabase
    .from('locations')
    .update(payload)
    .eq('id', cleanId)
    .select('id')
    .single()

  if (error || !data) throw new Error(error?.message ?? 'Не вдалося оновити магазин')

  await auditLog(user.id, 'update', 'locations', cleanId, payload)
  revalidateTag('locations', { expire: 0 })
  revalidatePath('/')
  revalidatePath('/checkout')
  revalidatePath('/admin/locations')
}

export interface PriceHistoryRow {
  id: number
  old_price: number | null
  new_price: number
  old_base_price: number | null
  new_base_price: number | null
  old_compare_at_price: number | null
  new_compare_at_price: number | null
  reason: string
  created_at: string
}

export async function getProductPriceHistory(
  productId: number,
  limit = 20
): Promise<PriceHistoryRow[]> {
  const { supabase } = await requireStaff()
  if (!Number.isInteger(productId) || productId <= 0) return []
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)))
  const { data } = await supabase
    .from('price_history')
    .select(
      'id, old_price, new_price, old_base_price, new_base_price, old_compare_at_price, new_compare_at_price, reason, created_at'
    )
    .eq('product_id', productId)
    .order('created_at', { ascending: false })
    .limit(safeLimit)
    .returns<PriceHistoryRow[]>()

  return data ?? []
}

export interface OrderShipmentRow {
  id: number
  order_id: string
  carrier: 'nova_poshta' | 'pickup' | 'courier' | 'ukrposhta'
  tracking_number: string | null
  delivery_fee: number
  status: 'preparing' | 'ready_for_pickup' | 'in_transit' | 'delivered' | 'returned' | 'cancelled'
  shipped_at: string | null
  delivered_at: string | null
  notes: string | null
  updated_at: string
}

const ALLOWED_CARRIERS = new Set(['nova_poshta', 'pickup', 'courier', 'ukrposhta'])
const ALLOWED_SHIPMENT_STATUSES = new Set([
  'preparing',
  'ready_for_pickup',
  'in_transit',
  'delivered',
  'returned',
  'cancelled',
])

export async function upsertOrderShipment(
  orderId: string,
  input: {
    carrier: string
    status: string
    trackingNumber?: string | null
    deliveryFee?: number
    notes?: string | null
  }
) {
  const { supabase, user } = await requireStaff()
  const carrier = input.carrier.trim()
  const status = input.status.trim()
  if (!ALLOWED_CARRIERS.has(carrier)) {
    throw new Error('Некоректний перевізник')
  }
  if (!ALLOWED_SHIPMENT_STATUSES.has(status)) {
    throw new Error('Некоректний статус відправлення')
  }

  const trackingNumber = input.trackingNumber?.trim() || null
  if (trackingNumber && trackingNumber.length > 64) {
    throw new Error('Номер ТТН занадто довгий')
  }

  const deliveryFee =
    input.deliveryFee != null && Number.isFinite(Number(input.deliveryFee))
      ? Math.max(0, Number(input.deliveryFee))
      : 0
  const notes = input.notes?.trim().slice(0, 500) || null

  const { data: existing } = await supabase
    .from('order_shipments')
    .select('id, shipped_at, delivered_at')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const nowIso = new Date().toISOString()
  const shippedAt =
    existing?.shipped_at ?? (status === 'in_transit' || status === 'delivered' ? nowIso : null)
  const deliveredAt = existing?.delivered_at ?? (status === 'delivered' ? nowIso : null)

  if (existing) {
    const { error } = await supabase
      .from('order_shipments')
      .update({
        carrier,
        status,
        tracking_number: trackingNumber,
        delivery_fee: deliveryFee,
        notes,
        shipped_at: shippedAt,
        delivered_at: deliveredAt,
      })
      .eq('id', existing.id)
    if (error) throw new Error(error.message)
  } else {
    const { error } = await supabase.from('order_shipments').insert({
      order_id: orderId,
      carrier,
      status,
      tracking_number: trackingNumber,
      delivery_fee: deliveryFee,
      notes,
      shipped_at: shippedAt,
      delivered_at: deliveredAt,
    })
    if (error) throw new Error(error.message)
  }

  // Keep summary fields on orders synchronized for fast list & customer views
  await supabase
    .from('orders')
    .update({
      tracking_number: trackingNumber,
      delivery_fee: deliveryFee,
    })
    .eq('id', orderId)

  await auditLog(user.id, 'upsert_shipment', 'order_shipments', orderId, {
    carrier,
    status,
    tracking_number: trackingNumber,
    delivery_fee: deliveryFee,
  })

  revalidatePath(`/admin/orders/${orderId}`)
  revalidatePath(`/orders/${orderId}`)
}

export async function adjustUserBonus(
  userId: string,
  amount: number,
  description: string,
  orderId?: string | null
) {
  const { supabase, user } = await requireStaff()
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100000) {
    throw new Error('Некоректна сума бонусів')
  }
  const cleanDesc = description.trim().slice(0, 300)
  if (!cleanDesc) {
    throw new Error('Вкажіть причину нарахування або списання')
  }

  const txType = amount > 0 ? 'earn' : 'spend'
  const { error } = await supabase.from('bonus_transactions').insert({
    user_id: userId,
    order_id: orderId ?? null,
    tx_type: txType,
    amount: Math.round(amount * 100) / 100,
    description: cleanDesc,
    created_by: user.id,
  })
  if (error) throw new Error(error.message)

  await auditLog(user.id, 'adjust_bonus', 'bonus_transactions', userId, {
    amount,
    tx_type: txType,
    description: cleanDesc,
    order_id: orderId ?? null,
  })
  revalidatePath('/account/promotions')
  revalidatePath('/admin/users')
}

export interface AdminReviewRow {
  id: number
  product_id: number
  rating: number
  comment: string | null
  pros: string | null
  cons: string | null
  author_name: string | null
  is_approved: boolean
  is_verified_purchase: boolean
  is_edited: boolean
  admin_reply: string | null
  admin_reply_at: string | null
  created_at: string
  product: { name: string; slug: string } | null
}

export async function getAdminReviews(): Promise<AdminReviewRow[]> {
  const { supabase } = await requireStaff()
  const { data } = await supabase
    .from('reviews')
    .select(
      'id, product_id, rating, comment, pros, cons, author_name, is_approved, is_verified_purchase, is_edited, admin_reply, admin_reply_at, created_at, product:products(name, slug)'
    )
    .order('created_at', { ascending: false })
    .limit(500)

  return (data ?? []).map((row) => ({
    ...row,
    product: Array.isArray(row.product)
      ? ((row.product[0] as { name: string; slug: string } | undefined) ?? null)
      : ((row.product as { name: string; slug: string } | null) ?? null),
  })) as AdminReviewRow[]
}

export async function moderateReview(reviewId: number, isApproved: boolean) {
  const { supabase, user } = await requireStaff()
  if (!Number.isInteger(reviewId) || reviewId <= 0) throw new Error('Некоректний ID відгуку')
  const { error } = await supabase
    .from('reviews')
    .update({ is_approved: Boolean(isApproved) })
    .eq('id', reviewId)
  if (error) throw new Error(error.message)

  await auditLog(user.id, isApproved ? 'approve_review' : 'hide_review', 'reviews', String(reviewId), {
    is_approved: Boolean(isApproved),
  })
  revalidatePath('/admin/reviews')
  revalidatePath('/products/[slug]', 'page')
}

export async function replyToReview(reviewId: number, reply: string) {
  const { supabase, user } = await requireStaff()
  if (!Number.isInteger(reviewId) || reviewId <= 0) throw new Error('Некоректний ID відгуку')
  const cleanReply = reply.trim().slice(0, 1500)
  const { error } = await supabase
    .from('reviews')
    .update({
      admin_reply: cleanReply || null,
      admin_reply_at: cleanReply ? new Date().toISOString() : null,
      admin_replied_by: cleanReply ? user.id : null,
    })
    .eq('id', reviewId)
  if (error) throw new Error(error.message)

  await auditLog(user.id, 'reply_review', 'reviews', String(reviewId), {
    has_reply: Boolean(cleanReply),
  })
  revalidatePath('/admin/reviews')
  revalidatePath('/products/[slug]', 'page')
}

export async function deleteReviewAdmin(reviewId: number) {
  const { supabase, user } = await requireStaff()
  if (!Number.isInteger(reviewId) || reviewId <= 0) throw new Error('Некоректний ID відгуку')
  const { error } = await supabase.from('reviews').delete().eq('id', reviewId)
  if (error) throw new Error(error.message)

  await auditLog(user.id, 'delete_review', 'reviews', String(reviewId))
  revalidatePath('/admin/reviews')
  revalidatePath('/products/[slug]', 'page')
}

export async function deleteLocation(id: string) {
  const { supabase, user } = await requireStaff()
  const { error } = await supabase.from('locations').delete().eq('id', id)
  if (error) throw new Error(error.message)

  await auditLog(user.id, 'delete', 'locations', id)
  revalidateTag('locations', { expire: 0 })
  revalidatePath('/')
  revalidatePath('/checkout')
  revalidatePath('/admin/locations')
}

export interface AdminSupportTicketRow {
  id: string
  telegram_chat_id: number
  telegram_user_id: number
  telegram_username: string | null
  user_id: string | null
  status: 'ai_active' | 'waiting_human' | 'human_active' | 'closed'
  assigned_to: string | null
  subject: string | null
  escalation_reason: string | null
  ai_turns: number
  last_message_at: string
  closed_at: string | null
  created_at: string
}

export interface AdminSupportMessageRow {
  id: number
  ticket_id: string
  sender_type: 'user' | 'ai' | 'agent' | 'system'
  sender_user_id: string | null
  body: string
  model: string | null
  tokens_in: number | null
  tokens_out: number | null
  created_at: string
}

const SUPPORT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function getSupportTickets(): Promise<AdminSupportTicketRow[]> {
  const { supabase } = await requireStaff()
  try {
    const { closeStaleSupportTickets } = await import('@/lib/support/service')
    await closeStaleSupportTickets(createAdminClient())
  } catch (err) {
    console.error('closeStaleSupportTickets error:', err)
  }
  const { data } = await supabase
    .from('support_tickets')
    .select(
      'id, telegram_chat_id, telegram_user_id, telegram_username, user_id, status, assigned_to, subject, escalation_reason, ai_turns, last_message_at, closed_at, created_at'
    )
    .order('last_message_at', { ascending: false })
    .limit(200)

  return (data ?? []) as AdminSupportTicketRow[]
}

export async function getSupportMessages(ticketId: string): Promise<AdminSupportMessageRow[]> {
  const { supabase } = await requireStaff()
  if (!SUPPORT_UUID_RE.test(ticketId)) return []
  const { data } = await supabase
    .from('support_messages')
    .select('id, ticket_id, sender_type, sender_user_id, body, model, tokens_in, tokens_out, created_at')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true })
    .limit(500)

  return (data ?? []) as AdminSupportMessageRow[]
}

export async function assignSupportTicket(ticketId: string) {
  const { user } = await requireStaff()
  if (!SUPPORT_UUID_RE.test(ticketId)) throw new Error('Некоректний ID звернення')
  const admin = createAdminClient()

  const { updateSupportTicketByStaff } = await import('@/lib/support/service')
  const res = await updateSupportTicketByStaff(admin, {
    ticketId,
    actorId: user.id,
    action: 'take',
  })
  if (!res.ok) throw new Error(res.error)

  try {
    const { syncAdminSupportCards } = await import('@/lib/notifications/dispatcher')
    await syncAdminSupportCards(admin, {
      ticketId,
      closed: false,
      assigned: true,
      stateLabel: 'Взято в роботу',
      actorLabel: 'Адмінка',
      subject: res.ticket.subject,
    })
  } catch (err) {
    console.error('assignSupportTicket sync cards error:', err)
  }

  await auditLog(user.id, 'assign_support_ticket', 'support_tickets', ticketId)
  revalidatePath('/admin/support')
}

export async function replySupportTicket(ticketId: string, replyText: string) {
  const { user } = await requireStaff()
  if (!SUPPORT_UUID_RE.test(ticketId)) throw new Error('Некоректний ID звернення')
  const cleanText = replyText.trim().slice(0, 3500)
  if (!cleanText) throw new Error('Текст відповіді не може бути порожнім')

  const admin = createAdminClient()
  const { data: ticket, error: ticketErr } = await admin
    .from('support_tickets')
    .select('id, telegram_chat_id, status, assigned_to, closed_at, last_customer_prompt_message_id')
    .eq('id', ticketId)
    .maybeSingle()

  if (ticketErr || !ticket) throw new Error('Звернення не знайдено')
  if (ticket.assigned_to && ticket.assigned_to !== user.id) {
    throw new Error('Це звернення вже веде інший менеджер.')
  }

  const nowIso = new Date().toISOString()
  let claimedHere = false
  if (!ticket.assigned_to) {
    // Claim before sending to Telegram so two managers cannot reply at the same time.
    const { data: claimed } = await admin
      .from('support_tickets')
      .update({
        status: 'human_active',
        assigned_to: user.id,
        last_message_at: nowIso,
        closed_at: null,
      })
      .eq('id', ticketId)
      .is('assigned_to', null)
      .select('id')
      .maybeSingle()
    if (!claimed) {
      throw new Error('Це звернення щойно взяв інший менеджер.')
    }
    claimedHere = true
  }

  const api = createTelegramApiClient()
  let sentRes: { message_id?: number } | void
  try {
    sentRes = await api.sendMessage(
      Number(ticket.telegram_chat_id),
      `<b>👨‍💼 Підтримка Zooprofi:</b>\n${escapeHtml(cleanText)}`,
      {
        parseMode: 'HTML',
        disableWebPagePreview: true,
        replyMarkup: {
          inline_keyboard: [[{ text: '✔️ Питання вирішено', callback_data: 'sup:close' }]],
        },
      }
    )
  } catch (err) {
    if (claimedHere) {
      await admin
        .from('support_tickets')
        .update({
          status: ticket.status,
          assigned_to: null,
          closed_at: ticket.closed_at,
        })
        .eq('id', ticketId)
        .eq('assigned_to', user.id)
    }
    throw new Error(
      `Не вдалося надіслати повідомлення в Telegram: ${err instanceof Error ? err.message : String(err)}`
    )
  }

  await admin.from('support_messages').insert({
    ticket_id: ticketId,
    sender_type: 'agent',
    sender_user_id: user.id,
    body: cleanText,
  })

  try {
    const { syncCustomerPromptMessage } = await import('@/lib/support/service')
    await syncCustomerPromptMessage(admin, api, {
      ticketId,
      chatId: Number(ticket.telegram_chat_id),
      previousMessageId:
        typeof ticket.last_customer_prompt_message_id === 'number'
          ? ticket.last_customer_prompt_message_id
          : null,
      nextMessageId: sentRes && typeof sentRes.message_id === 'number' ? sentRes.message_id : null,
    })
  } catch (err) {
    console.error('replySupportTicket clear prompt error:', err)
  }

  if (!claimedHere) {
    await admin
      .from('support_tickets')
      .update({
        status: 'human_active',
        last_message_at: nowIso,
        closed_at: null,
      })
      .eq('id', ticketId)
      .eq('assigned_to', user.id)
  } else {
    try {
      const { syncAdminSupportCards } = await import('@/lib/notifications/dispatcher')
      await syncAdminSupportCards(admin, {
        ticketId,
        closed: false,
        assigned: true,
        stateLabel: 'Взято в роботу',
        actorLabel: 'Адмінка',
      })
    } catch (err) {
      console.error('replySupportTicket sync cards error:', err)
    }
  }

  await auditLog(user.id, 'reply_support_ticket', 'support_tickets', ticketId)
  revalidatePath('/admin/support')
}

export async function closeSupportTicket(ticketId: string) {
  const { user } = await requireStaff()
  if (!SUPPORT_UUID_RE.test(ticketId)) throw new Error('Некоректний ID звернення')
  const admin = createAdminClient()

  const { data: ticket } = await admin
    .from('support_tickets')
    .select('id, telegram_chat_id, last_customer_prompt_message_id')
    .eq('id', ticketId)
    .maybeSingle()
  if (!ticket) throw new Error('Звернення не знайдено')

  const { error } = await admin
    .from('support_tickets')
    .update({
      status: 'closed',
      closed_at: new Date().toISOString(),
      last_message_at: new Date().toISOString(),
    })
    .eq('id', ticketId)
  if (error) throw new Error(error.message)

  await admin.from('support_messages').insert({
    ticket_id: ticketId,
    sender_type: 'system',
    sender_user_id: user.id,
    body: 'Звернення закрито менеджером.',
  })

  // Best-effort notify customer and clear previous Вирішено button
  try {
    const api = createTelegramApiClient()
    const { syncCustomerPromptMessage } = await import('@/lib/support/service')
    await syncCustomerPromptMessage(admin, api, {
      ticketId,
      chatId: Number(ticket.telegram_chat_id),
      previousMessageId:
        typeof ticket.last_customer_prompt_message_id === 'number'
          ? ticket.last_customer_prompt_message_id
          : null,
      nextMessageId: null,
    })
    await api.sendMessage(
      Number(ticket.telegram_chat_id),
      'Ваше звернення закрито менеджером Zooprofi ✅ Якщо залишаться питання — просто напишіть нам знову або натисніть /support.'
    )
  } catch {
    // Do not fail ticket closure if customer blocked bot
  }

  // Always clear stale buttons on admin Telegram cards even if customer blocked bot
  try {
    const { syncAdminSupportCards } = await import('@/lib/notifications/dispatcher')
    await syncAdminSupportCards(admin, {
      ticketId,
      closed: true,
      assigned: true,
      stateLabel: 'Закрито',
      actorLabel: 'Адмінка',
    })
  } catch (err) {
    console.error('closeSupportTicket sync cards error:', err)
  }

  await auditLog(user.id, 'close_support_ticket', 'support_tickets', ticketId)
  revalidatePath('/admin/support')
}
