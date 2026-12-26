'use server'

import { requireStaff } from '@/lib/auth/require-staff'
import { updateProduct } from './actions'
import { findAndUploadProductImage } from './product-images'

/**
 * Finds a manufacturer product photo by name, stores it in Supabase Storage
 * and sets it as the product's main image. Returns the public image URL.
 */
export async function attachProductImage(id: number): Promise<string | null> {
  const { supabase } = await requireStaff()
  if (!Number.isInteger(id) || id <= 0) throw new Error('Некоректний ID товару')

  const { data: product } = await supabase
    .from('products')
    .select('name, brand:brands(name)')
    .eq('id', id)
    .single()
  if (!product) throw new Error('Товар не знайдено')

  const brand = (product.brand as { name?: string | null } | null)?.name ?? null
  const url = await findAndUploadProductImage(id, String(product.name ?? ''), brand)
  if (!url) return null

  await updateProduct(id, { images: [url] })
  return url
}
