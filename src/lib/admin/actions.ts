import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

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

export async function updateProduct(id: number, data: Record<string, unknown>) {
  const supabase = await createClient()
  const { error } = await supabase.from('products').update(data).eq('id', id)
  if (error) throw new Error(error.message)

  await auditLog('update', 'products', String(id), data)
  revalidatePath('/admin/products')
  revalidatePath(`/admin/products/${id}`)
  revalidatePath('/products/[slug]')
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
  return product.id
}

export async function updateOrderStatus(orderId: string, status: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('orders').update({ status }).eq('id', orderId)
  if (error) throw new Error(error.message)

  await auditLog('update_status', 'orders', orderId, { status })
  revalidatePath('/admin/orders')
  revalidatePath(`/admin/orders/${orderId}`)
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
      id, sku, name, slug, price, stock_qty, is_active, source, updated_at,
      category:categories(name),
      brand:brands(name)
    `)
    .order('updated_at', { ascending: false })

  return data ?? []
}

export async function getAdminOrders() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('orders')
    .select(`
      id, user_id, status, total, currency, payment_status, payment_provider, created_at
    `)
    .order('created_at', { ascending: false })

  if (!data) return []

  const userIds = data.map((o) => o.user_id).filter(Boolean)
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, full_name, email')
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
    .select('id, full_name, phone, role, created_at')
    .order('created_at', { ascending: false })

  return data ?? []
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
