// Excel/OneDrive Sync Service Interface
// Actual implementation requires:
//   1. Azure AD app registration with Files.ReadWrite.All
//   2. M365 Business subscription (not personal OneDrive)
//   3. Graph API webhook subscription

export interface SyncRow {
  sku: string
  name: string
  description?: string
  category?: string
  brand?: string
  price: number
  compare_at_price?: number
  stock_qty: number
  weight_g?: number
  is_active?: boolean
  image_urls?: string
  attributes?: string
}

export interface SyncResult {
  success: boolean
  imported: number
  updated: number
  errors: string[]
  syncedAt: string
}

function getEdgeFunctionHeaders(): HeadersInit {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured')
  }
  return {
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  }
}

// Inbound: Read Excel sheet and upsert into products table
export async function syncExcelToDatabase(): Promise<SyncResult> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/sync-excel-inbound`,
    {
      method: 'POST',
      headers: getEdgeFunctionHeaders(),
    }
  )
  if (!response.ok) {
    throw new Error(`Inbound sync failed with HTTP ${response.status}`)
  }
  return response.json()
}

// Outbound: Write a single stock change back to Excel
export async function syncStockToExcel(sku: string, stockQty: number): Promise<void> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/sync-excel-outbound`,
    {
      method: 'POST',
      headers: getEdgeFunctionHeaders(),
      body: JSON.stringify({ sku, stock_qty: stockQty }),
    }
  )
  if (!response.ok) {
    throw new Error(`Outbound sync failed with HTTP ${response.status}`)
  }
}

// Graph API webhook handler config
export const WEBHOOK_CONFIG = {
  resource: process.env.ONEDRIVE_FILE_ID ?? '',
  notificationUrl: `${process.env.NEXT_PUBLIC_SITE_URL}/api/sync/webhook`,
  expirationDays: 3,
}
