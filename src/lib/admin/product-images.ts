import { createAdminClient } from '@/lib/supabase/admin'

export interface ImageSearchResult {
  title: string
  /** Page where the image was found. */
  url: string
  /** Direct image URL. */
  image: string
  width?: number
  height?: number
}

interface DownloadedImage {
  bytes: Uint8Array
  contentType: string
}

const BUCKET = 'product-images'
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  'Accept-Language': 'uk-UA,uk;q=0.9,en;q=0.8',
}

// Verified official sites. Brands without a mapping still work via general search.
const OFFICIAL_DOMAINS: Record<string, string> = {
  'royal canin': 'royalcanin.com',
  "hill's": 'hillspet.com',
  hills: 'hillspet.com',
  acana: 'acana.com',
  orijen: 'orijenpetfoods.com',
  'purina pro plan': 'purina.ua',
  whiskas: 'whiskas.com',
  farmina: 'farmina.com',
  simba: 'simba.ua',
  mavsy: 'mavsy.ua',
  pedigree: 'pedigree.com',
  kitekat: 'kitekat.com',
}

const CONTENT_TYPE_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}

let bucketReady = false

function normalizedBrand(brand: string | null | undefined): string {
  return (brand ?? '').trim().toLowerCase()
}

export function officialDomainFor(brand: string | null | undefined): string | null {
  return OFFICIAL_DOMAINS[normalizedBrand(brand)] ?? null
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function significantTokens(value: string): string[] {
  return normalizeText(value)
    .split(/\s+/)
    .filter((t) => t.length >= 2)
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function hostMatchesDomain(hostname: string, domain: string): boolean {
  const h = hostname.toLowerCase()
  const d = domain.toLowerCase()
  return h === d || h.endsWith(`.${d}`)
}

function isUsableCandidate(result: ImageSearchResult): boolean {
  if (!result.image || !/^https?:\/\//i.test(result.image)) return false
  if (!result.url || !/^https?:\/\//i.test(result.url)) return false
  const haystack = `${result.title} ${safeDecode(result.image)}`.toLowerCase()
  if (/\.svg(\?|$)/i.test(result.image)) return false
  if (/\b(logo|icon|sprite|favicon)\b/.test(haystack)) return false
  if (typeof result.width === 'number' && result.width < 200) return false
  if (typeof result.height === 'number' && result.height < 200) return false
  return true
}

export function buildImageQueries(name: string, brand: string | null | undefined): string[] {
  const cleanName = name.trim()
  const cleanBrand = (brand ?? '').trim()
  if (cleanName.length < 3) return []

  const nameHasBrand =
    cleanBrand.length > 0 &&
    normalizeText(cleanName).includes(normalizeText(cleanBrand))
  const combined = nameHasBrand || !cleanBrand ? cleanName : `${cleanName} ${cleanBrand}`
  const domain = officialDomainFor(cleanBrand)
  return domain ? [`${combined} site:${domain}`, combined] : [combined]
}

/**
 * Ranks search results by product-name token overlap, preferring the
 * manufacturer's own site and matching pack-size numbers when present.
 */
export function rankImageCandidates(
  results: ImageSearchResult[],
  name: string,
  brand: string | null | undefined,
  officialDomain?: string | null
): ImageSearchResult[] {
  const domain = officialDomain === undefined ? officialDomainFor(brand) : officialDomain
  const nameTokens = Array.from(new Set(significantTokens(name)))
  const weightTokens = nameTokens.filter((t) => /^\d+(?:[.,]\d+)?(?:kg|g|мл|l|л)$/i.test(t))

  const scored = results.filter(isUsableCandidate).map((result) => {
    let text = normalizeText(`${result.title} ${safeDecode(result.url)} ${safeDecode(result.image)}`)
    text = `${text} ${text.replace(/\s+/g, '')}`
    let score = 0
    for (const token of nameTokens) {
      if (text.includes(token) || text.replace(/\s+/g, '').includes(token)) {
        score += weightTokens.includes(token) && token.length >= 2 ? 3 : 1
      }
    }
    if (domain) {
      try {
        const host = new URL(result.url).hostname
        if (hostMatchesDomain(host, domain)) score += 2
      } catch {
        // ignore invalid URLs
      }
    }
    return { result, score }
  })

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.result)
}

export function pickBestImage(
  results: ImageSearchResult[],
  name: string,
  brand: string | null | undefined,
  officialDomain?: string | null
): ImageSearchResult | null {
  return rankImageCandidates(results, name, brand, officialDomain)[0] ?? null
}

export async function searchDuckDuckGoImages(query: string): Promise<ImageSearchResult[]> {
  const headers = { ...BROWSER_HEADERS, Referer: 'https://duckduckgo.com/' }
  try {
    const pageRes = await fetch(
      `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`,
      { headers, signal: AbortSignal.timeout(8000) }
    )
    if (!pageRes.ok) return []
    const html = await pageRes.text()
    const vqd =
      html.match(/vqd=["']?([\d-]+)["']?/)?.[1] ?? html.match(/vqd=([^&"']+)/)?.[1]
    if (!vqd) return []

    const res = await fetch(
      `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(query)}&vqd=${encodeURIComponent(vqd)}&f=,,,&p=1`,
      { headers, signal: AbortSignal.timeout(8000) }
    )
    if (!res.ok) return []
    const data = (await res.json()) as { results?: unknown }
    if (!Array.isArray(data.results)) return []
    return data.results
      .map((raw) => {
        const r = raw as Record<string, unknown>
        return {
          title: typeof r.title === 'string' ? r.title : '',
          url: typeof r.url === 'string' ? r.url : '',
          image: typeof r.image === 'string' ? r.image : '',
          width: typeof r.width === 'number' ? r.width : undefined,
          height: typeof r.height === 'number' ? r.height : undefined,
        }
      })
      .filter((r) => r.image && r.url)
  } catch (err) {
    console.error('DuckDuckGo image search failed:', err)
    return []
  }
}

interface BingImageResult {
  t?: string
  purl?: string
  murl?: string
}

export async function searchBingImages(query: string): Promise<ImageSearchResult[]> {
  try {
    const res = await fetch(
      `https://www.bing.com/images/async?q=${encodeURIComponent(query)}&first=0&count=35&mkt=en-US&qft=+filterui:imagesize-medium`,
      { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(8000) }
    )
    if (!res.ok) return []
    const html = await res.text()
    const results: ImageSearchResult[] = []
    for (const match of html.matchAll(/m="([^"]+)"/g)) {
      try {
        const raw = match[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&')
        const data = JSON.parse(raw) as BingImageResult
        if (data.murl && data.purl) {
          results.push({
            title: data.t ?? '',
            url: data.purl,
            image: data.murl,
          })
        }
      } catch {
        // skip non-JSON attributes
      }
    }
    return results
  } catch (err) {
    console.error('Bing image search failed:', err)
    return []
  }
}

async function searchProductImages(query: string): Promise<ImageSearchResult[]> {
  const ddg = await searchDuckDuckGoImages(query)
  if (ddg.length > 0) return ddg
  return searchBingImages(query)
}

async function downloadImage(url: string): Promise<DownloadedImage | null> {
  try {
    const res = await fetch(url, {
      headers: { ...BROWSER_HEADERS, Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8' },
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) return null
    const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (!CONTENT_TYPE_EXT[contentType]) return null
    const declaredLength = Number(res.headers.get('content-length') ?? 0)
    if (declaredLength > MAX_IMAGE_BYTES) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) return null
    return { bytes, contentType }
  } catch {
    return null
  }
}

async function uploadProductImage(
  productId: number,
  image: DownloadedImage
): Promise<string> {
  const db = createAdminClient()
  if (!bucketReady) {
    const { data: buckets, error } = await db.storage.listBuckets()
    if (error) throw new Error(`Storage buckets unavailable: ${error.message}`)
    if (!buckets?.some((b) => b.name === BUCKET)) {
      const created = await db.storage.createBucket(BUCKET, {
        public: true,
        fileSizeLimit: MAX_IMAGE_BYTES,
        allowedMimeTypes: Object.keys(CONTENT_TYPE_EXT),
      })
      if (created.error && !/already exists/i.test(created.error.message)) {
        throw new Error(`Cannot create ${BUCKET} bucket: ${created.error.message}`)
      }
    }
    bucketReady = true
  }

  const ext = CONTENT_TYPE_EXT[image.contentType]
  const storagePath = `p${productId}-${Date.now()}.${ext}`
  const { error } = await db.storage.from(BUCKET).upload(storagePath, image.bytes, {
    contentType: image.contentType,
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw new Error(`Image upload failed: ${error.message}`)
  return db.storage.from(BUCKET).getPublicUrl(storagePath).data.publicUrl
}

// shortcut: DuckDuckGo/Bing image scraping can rate-limit or change markup; if it gets flaky, swap in a paid image API or per-brand official-site adapters behind findAndUploadProductImage.
export async function findAndUploadProductImage(
  productId: number,
  name: string,
  brand: string | null | undefined
): Promise<string | null> {
  const deadline = Date.now() + 20000
  for (const query of buildImageQueries(name, brand)) {
    if (Date.now() > deadline) break
    const results = await searchProductImages(query)
    const candidates = rankImageCandidates(results, name, brand)
    for (const candidate of candidates.slice(0, 2)) {
      if (Date.now() > deadline) return null
      const image = await downloadImage(candidate.image)
      if (!image) continue
      try {
        return await uploadProductImage(productId, image)
      } catch (err) {
        console.error('Product image upload failed:', err)
        return null
      }
    }
  }
  return null
}
