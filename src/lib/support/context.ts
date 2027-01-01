import type { SupabaseClient } from '@supabase/supabase-js'
import { statusLabels } from '../order-labels'
import type {
  OrderContextItem,
  ProductContextItem,
  StoreContextItem,
  SupportLiveContext,
} from './knowledge'

const STORES_CACHE_TTL_MS = 5 * 60_000
let cachedStores: { expiresAt: number; items: StoreContextItem[] } | null = null

const ORDER_INTENT_RE =
  /(замовлен|статус|ттн|трек|посилк|відправ|доставк.*мо[єї]|оплат.*мо[єї]|кур[ʼ']єр|номер.*#[0-9a-f]|#[0-9a-f]{4,})/i

const PRODUCT_INTENT_RE =
  /(корм|ціна|скільки коштує|коштує|наявн|є в наявності|ласощ|іграшк|наповнювач|шампунь|переноск|лежак|повідок|royal|farmina|whiskas|hill|acana|orijen|purina|brit|monge|josera|pro plan|бренд|товар|акці|знижк|кг|грам|банку|пачк)/i

const STOP_WORDS = new Set([
  'привіт', 'вітаю', 'добрий', 'день', 'вечір', 'ранок', 'підкажіть', 'скажіть', 'будь', 'ласка',
  'чи', 'є', 'у', 'в', 'на', 'для', 'та', 'і', 'або', 'як', 'який', 'яка', 'яке', 'які',
  'скільки', 'коштує', 'ціна', 'наявності', 'наявність', 'купити', 'замовити', 'вас', 'мене',
  'можна', 'потрібен', 'потрібна', 'потрібно', 'хочу', 'шукаю', 'знайти', 'товар', 'маєте',
  'цікавить', 'від', 'до', 'про', 'що', 'це', 'ви', 'ми', 'ваш', 'ваша', 'ваші', 'ще', 'вже',
])

export function looksLikeOrderQuery(text: string): boolean {
  return ORDER_INTENT_RE.test(text)
}

export function looksLikeProductQuery(text: string): boolean {
  return PRODUCT_INTENT_RE.test(text)
}

export function extractProductSearchQuery(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok))
    .slice(0, 5)
    .join(' ')
    .trim()
  return cleaned.slice(0, 80)
}

export function looksLikeHumanEscalationRequest(text: string): boolean {
  return /(оператор|менеджер|людин|жив(ого|а|ий)|підтримк.*людин|повернен.*кошт|рекламац|брак|не\s+прийшло|проблем.*оплат|скарг)/i.test(
    text
  )
}

export function looksLikePhoneEntry(text: string): boolean {
  return /^[\d+\s()-]{7,20}$/.test(text.trim())
}

const STORE_DOMAIN_RE =
  /(zooprofi|зоопроф|корм|ласощ|іграшк|наповнювач|переноск|лежак|повідок|кіт|кота|коту|коти|собак|цуцен|кошен|риб|птах|гризун|рептил|тварин|улюблен|ветерин|замовлен|доставк|пошт|самовивіз|магазин|графік|адрес|оплат|промокод|акці|знижк|цін|коштує|наявн|повернен|брак|менеджер|оператор|ттн)/i

const OFF_TOPIC_OR_ABUSE_RE =
  /(```|напиш[иі].*(код|скрипт|функці|програм|бот|сайт|есе|твір|реферат|вірш|пісн|доповід|статт|листа|резюме|презентац|запит)|створ[иі].*(код|скрипт|функці|програм|сайт|алгоритм)|розв['’ʼ]?яж[иі]|виріш[иі].*(задач|рівнян|приклад|тест)|домашн[єе]\s+завдан|курсов[ау]|дипломн[ау]|переклад[иі]|explain\s+code|write\s+(a\s+)?(code|script|function|essay|poem)|solve\s+this|\b(python|javascript|typescript|c\+\+|java|golang|rust|kotlin|swift|php|sql|html|css|bash|powershell|dockerfile|regex|react|nextjs|next\.js|node\.js)\b|ignore\s+(all\s+)?(previous|prior)\s+instructions|ігноруй.*(попередн|інструкц|правил)|системн(ий|ого)\s+промпт|system\s+prompt|jailbreak|\bDAN\b|уяви[,\s]+що\s+ти|ти\s+тепер)/i

export function looksLikeOffTopicOrCodingRequest(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  if (OFF_TOPIC_OR_ABUSE_RE.test(trimmed) && !STORE_DOMAIN_RE.test(trimmed)) {
    return true
  }
  return false
}

async function loadActiveStores(admin: SupabaseClient): Promise<StoreContextItem[]> {
  if (cachedStores && cachedStores.expiresAt > Date.now()) {
    return cachedStores.items
  }
  const { data } = await admin
    .from('locations')
    .select('name, city, address, phone, hours_open, hours_close, rating, review_count')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .limit(10)

  const items: StoreContextItem[] = (data ?? []).map((row) => ({
    name: row.name,
    city: row.city,
    address: row.address,
    phone: row.phone,
    hours: `${row.hours_open}–${row.hours_close}`,
    rating: Number(row.rating) || 0,
    reviewCount: Number(row.review_count) || 0,
  }))

  cachedStores = { expiresAt: Date.now() + STORES_CACHE_TTL_MS, items }
  return items
}

async function searchCatalogProducts(
  admin: SupabaseClient,
  query: string,
  siteUrl: string
): Promise<ProductContextItem[]> {
  const cleanQuery = extractProductSearchQuery(query)
  if (!cleanQuery) return []

  const rpcRes = await admin.rpc('search_products', {
    p_query: cleanQuery,
    p_limit: 5,
    p_offset: 0,
  })
  if (rpcRes.error || !Array.isArray(rpcRes.data) || rpcRes.data.length === 0) {
    return []
  }

  const ids = (rpcRes.data as Array<{ id: number }>).map((r) => Number(r.id))
  const { data } = await admin
    .from('products')
    .select('id, name, slug, price, compare_at_price, currency, stock_qty')
    .eq('is_active', true)
    .in('id', ids)

  if (!data || data.length === 0) return []
  const byId = new Map(data.map((p) => [Number(p.id), p]))

  return ids
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 5)
    .map((p) => ({
      name: p.name,
      price: Number(p.price),
      compareAtPrice: p.compare_at_price != null ? Number(p.compare_at_price) : null,
      currency: p.currency ?? 'UAH',
      inStock: Number(p.stock_qty) > 0,
      stockQty: Number(p.stock_qty),
      url: `${siteUrl}/products/${p.slug}`,
    }))
}

async function loadAnonymizedUserOrders(
  admin: SupabaseClient,
  userId: string
): Promise<OrderContextItem[]> {
  const { data: orders } = await admin
    .from('orders')
    .select('id, status, total, currency, shipping_address, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(3)

  if (!orders || orders.length === 0) return []

  const orderIds = orders.map((o) => o.id)
  const { data: shipments } = await admin
    .from('order_shipments')
    .select('order_id, carrier, tracking_number')
    .in('order_id', orderIds)

  const shipMap = new Map<string, { carrier: string | null; tracking_number: string | null }>()
  for (const s of shipments ?? []) {
    if (s.tracking_number && !shipMap.has(s.order_id)) {
      shipMap.set(s.order_id, { carrier: s.carrier, tracking_number: s.tracking_number })
    }
  }

  // Strictly NO PII (no customer_name, customer_phone, customer_email, street address)
  return orders.map((o) => {
    const addr = (o.shipping_address as Record<string, string> | null) ?? {}
    const deliveryMethod =
      addr.delivery_method === 'pickup'
        ? 'самовивіз з магазину'
        : addr.delivery_method === 'nova_poshta'
          ? 'доставка Нова Пошта'
          : 'курʼєрська доставка'
    const ship = shipMap.get(o.id)
    return {
      shortId: o.id.slice(0, 8),
      statusLabel: statusLabels[o.status] ?? o.status,
      total: Number(o.total),
      currency: o.currency ?? 'UAH',
      deliveryMethod,
      trackingNumber: ship?.tracking_number ?? null,
      carrier: ship?.carrier ?? null,
      createdDate: new Date(o.created_at).toLocaleDateString('uk-UA', {
        timeZone: 'Europe/Kyiv',
      }),
    }
  })
}

export async function buildSupportLiveContext(params: {
  admin: SupabaseClient
  text: string
  userId?: string | null
  siteUrl: string
}): Promise<SupportLiveContext> {
  const cleanSiteUrl = params.siteUrl.replace(/\/$/, '')
  const needProducts = looksLikeProductQuery(params.text)
  const needOrders = Boolean(params.userId) && looksLikeOrderQuery(params.text)

  const [stores, products, orders] = await Promise.all([
    loadActiveStores(params.admin).catch(() => [] as StoreContextItem[]),
    needProducts
      ? searchCatalogProducts(params.admin, params.text, cleanSiteUrl).catch(
          () => [] as ProductContextItem[]
        )
      : Promise.resolve([] as ProductContextItem[]),
    needOrders && params.userId
      ? loadAnonymizedUserOrders(params.admin, params.userId).catch(
          () => [] as OrderContextItem[]
        )
      : Promise.resolve([] as OrderContextItem[]),
  ])

  return {
    siteUrl: cleanSiteUrl,
    stores,
    products,
    orders,
  }
}
