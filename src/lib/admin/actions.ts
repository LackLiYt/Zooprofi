'use server'

import { createClient } from '@/lib/supabase/server'
import { refresh, revalidatePath } from 'next/cache'

async function auditLog(action: string, targetTable: string, targetId?: string, details?: Record<string, unknown>) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  await supabase.from('admin_audit_log').insert({
    actor_id: user.id,
    action,
    target_table: targetTable,
    target_id: targetId,
    details,
  })
}

function revalidateCatalog() {
  revalidatePath('/')
  revalidatePath('/products/[slug]', 'page')
  revalidatePath('/categories/[slug]', 'page')
  revalidatePath('/search')
}

export async function updateProduct(id: number, data: Record<string, unknown>) {
  const supabase = await createClient()
  const { error } = await supabase.from('products').update(data).eq('id', id)
  if (error) throw new Error(error.message)

  await auditLog('update', 'products', String(id), data)
  revalidatePath('/admin/products')
  revalidatePath(`/admin/products/${id}`)
  revalidateCatalog()
}

export async function createProduct(data: Record<string, unknown>) {
  const supabase = await createClient()
  const { data: product, error } = await supabase
    .from('products')
    .insert(data)
    .select('id')
    .single()

  if (error) throw new Error(error.message)

  await auditLog('create', 'products', String(product.id), data)
  revalidatePath('/admin/products')
  revalidateCatalog()
  return product.id
}

async function requireStaff() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (!['admin', 'manager'].includes(profile?.role ?? '')) {
    throw new Error('Forbidden')
  }
  return supabase
}

export async function adjustStock(id: number, delta: number) {
  const supabase = await requireStaff()

  const { data: product } = await supabase
    .from('products')
    .select('stock_qty')
    .eq('id', id)
    .single()

  const newQty = Math.max(0, (product?.stock_qty ?? 0) + delta)

  const { error } = await supabase
    .from('products')
    .update({ stock_qty: newQty })
    .eq('id', id)
  if (error) throw new Error(error.message)

  await auditLog('adjust_stock', 'products', String(id), { delta, stock_qty: newQty })
  revalidatePath('/admin/products')
  revalidatePath(`/admin/products/${id}`)
  revalidateCatalog()
}

export async function toggleProductActive(id: number, isActive: boolean) {
  const supabase = await requireStaff()

  const { error } = await supabase
    .from('products')
    .update({ is_active: isActive })
    .eq('id', id)
  if (error) throw new Error(error.message)

  await auditLog('toggle_active', 'products', String(id), { is_active: isActive })
  revalidatePath('/admin/products')
  revalidatePath(`/admin/products/${id}`)
  revalidateCatalog()
}

export async function deleteProduct(id: number) {
  const supabase = await requireStaff()

  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', id)
  if (error) throw new Error(error.message)

  await auditLog('delete', 'products', String(id))
  revalidatePath('/admin/products')
  revalidateCatalog()
}

export async function getAdminDashboard() {
  const supabase = await createClient()

  const [
    { count: productsCount },
    { count: activeCount },
    { count: ordersCount },
    { count: usersCount },
  ] = await Promise.all([
    supabase.from('products').select('id', { count: 'exact', head: true }),
    supabase.from('products').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('orders').select('id', { count: 'exact', head: true }),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'customer'),
  ])

  const { data: revenueRows } = await supabase
    .from('orders')
    .select('total, currency')
    .eq('payment_status', 'paid')

  const revenue = revenueRows?.reduce((sum, o) => sum + (o.total ?? 0), 0) ?? 0

  const { data: lowStock } = await supabase
    .from('products')
    .select('id, sku, name, stock_qty')
    .lte('stock_qty', 5)
    .order('stock_qty', { ascending: true })
    .limit(10)

  const { data: onSale } = await supabase
    .from('products')
    .select('id, price, compare_at_price')
    .eq('is_active', true)

  const onSaleCount =
    onSale?.filter((p) => p.compare_at_price && p.compare_at_price > p.price).length ?? 0

  const recentOrders = await getAdminOrders()

  const ordersByStatus = await supabase
    .from('orders')
    .select('status, total')
    .limit(1000)

  const statusCounts: Record<string, number> = {}
  for (const o of ordersByStatus.data ?? []) {
    statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1
  }

  return {
    productsCount: productsCount ?? 0,
    activeCount: activeCount ?? 0,
    ordersCount: ordersCount ?? 0,
    usersCount: usersCount ?? 0,
    revenue,
    lowStock: lowStock ?? [],
    onSaleCount,
    recentOrders: recentOrders.slice(0, 5),
    statusCounts,
  }
}

export async function updateOrderStatus(orderId: string, status: string) {
  const supabase = await requireStaff()
  const { error } = await supabase.rpc('set_order_status_with_audit', {
    p_order_id: orderId,
    p_new_status: status,
    p_source: 'admin',
  })
  if (error) throw new Error(error.message)

  // Best-effort instant delivery to linked customer Telegram
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin')
    const { dispatchPendingNotifications } = await import('@/lib/notifications/dispatcher')
    const admin = createAdminClient()
    await dispatchPendingNotifications(admin, { orderId })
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
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') throw new Error('Only admins can change roles')

  const { error } = await supabase
    .from('profiles')
    .update({ role })
    .eq('id', userId)

  if (error) throw new Error(error.message)

  await auditLog('update_role', 'profiles', userId, { new_role: role })
  revalidatePath('/admin/users')
}

export async function getAdminProducts() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('products')
    .select(`
      id, sku, name, slug, price, compare_at_price, stock_qty, is_active, source, updated_at,
      category:categories(name, pet_type),
      brand:brands(name)
    `)
    .order('updated_at', { ascending: false })

  return (data ?? []) as unknown as AdminProductRow[]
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

export async function getAdminOrders() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('orders')
    .select(`
      id, user_id, status, total, currency, payment_status, payment_provider, created_at,
      customer_name, customer_email, customer_phone
    `)
    .order('created_at', { ascending: false })

  if (!data) return []

  const userIds = data.map((o) => o.user_id).filter(Boolean)
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, full_name, phone')
    .in('id', userIds)

  const profileMap = new Map(profiles?.map((p) => [p.id, p]) ?? [])

  return data.map((order) => ({
    ...order,
    profiles: profileMap.get(order.user_id) ?? null,
  }))
}

export async function getAdminUsers() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('profiles')
    .select(
      'id, full_name, phone, first_name, last_name, role, personal_promo_enabled, promo_tags, created_at'
    )
    .order('created_at', { ascending: false })

  return data ?? []
}

export async function updateUserPromoTags(userId: string, tags: string[]) {
  const supabase = await requireStaff()
  const cleanTags = Array.from(
    new Set(
      tags
        .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9_-]/g, ''))
        .filter(Boolean)
    )
  ).slice(0, 12)

  const { data: before } = await supabase
    .from('profiles')
    .select('promo_tags')
    .eq('id', userId)
    .maybeSingle()

  const prevSet = new Set(((before?.promo_tags as string[] | null) ?? []))
  const addedTags = cleanTags.filter((t) => !prevSet.has(t))

  const { error } = await supabase
    .from('profiles')
    .update({ promo_tags: cleanTags })
    .eq('id', userId)

  if (error) throw new Error(error.message)

  await auditLog('update_promo_tags', 'profiles', userId, { promo_tags: cleanTags })

  // Best-effort Telegram notifications for any newly unlocked tag-based promo codes
  if (addedTags.length > 0) {
    try {
      const { createAdminClient } = await import('@/lib/supabase/admin')
      const {
        dispatchPendingNotifications,
        enqueuePersonalPromoNotification,
      } = await import('@/lib/notifications/dispatcher')
      const admin = createAdminClient()

      const [{ data: tagPromos }, { data: usages }] = await Promise.all([
        admin
          .from('promo_codes')
          .select(
            'id, code, discount_type, discount_value, min_order_total, expires_at, description, max_uses, used_count'
          )
          .eq('is_active', true)
          .eq('is_personalized', true)
          .in('target_tag', addedTags),
        admin
          .from('promo_code_usages')
          .select('promo_code_id')
          .eq('user_id', userId),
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
  const supabase = await requireStaff()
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

  await auditLog('issue_personal_promo', 'promo_codes', String(data.id), {
    target_user_id: input.userId,
    code: data.code,
    discount_type: input.discountType,
    discount_value: input.discountValue,
  })

  // Best-effort instant Telegram notification to the customer
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin')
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
  hours_open: string
  hours_close: string
  features: string[]
  is_active: boolean
  sort_order: number
  created_at: string
}

export async function getAdminLocations(): Promise<AdminLocationRow[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('locations')
    .select(
      'id, name, city, address, address_short, phone, lat, lng, rating, review_count, hours_open, hours_close, features, is_active, sort_order, created_at'
    )
    .order('sort_order', { ascending: true })
    .returns<AdminLocationRow[]>()

  return data ?? []
}

export async function createLocation(input: Record<string, unknown>) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('locations')
    .insert(input)
    .select('id')
    .single()

  if (error) throw new Error(error.message)

  await auditLog('create', 'locations', String(data.id), input)
  revalidatePath('/')
  revalidatePath('/admin/locations')
  return data.id
}

export async function deleteLocation(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('locations').delete().eq('id', id)
  if (error) throw new Error(error.message)

  await auditLog('delete', 'locations', id)
  revalidatePath('/')
  revalidatePath('/admin/locations')
}
