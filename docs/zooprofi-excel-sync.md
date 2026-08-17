# Zooprofi — Excel / OneDrive ↔ Supabase Sync Architecture

## 1. Decision Tree

```
Is the spreadsheet in OneDrive for Business / SharePoint?
├── YES → Full Graph workbook API (webhooks, row-level reads/writes)
│         Architecture: event-driven, real-time
│         Cost: ~$6/user/month (M365 Business Basic)
│
└── NO (personal OneDrive) → File-download + parse + re-upload
          Architecture: poll-based, whole-file swap
          Risk: conflicts if file open in Excel Desktop
          Workaround: schedule sync outside business hours
```

**Recommendation**: Budget for M365 Business Basic (~$6/user/month). The event-driven path is significantly more reliable and avoids conflict hell.

---

## 2. Architecture Overview (Business OneDrive Path)

```
┌──────────────────────┐
│  Excel Workbook       │
│  (OneDrive Business)  │
│  Table: "Products"    │
└────────┬─────────────┘
         │
         │ Graph webhook (file changed)
         ▼
┌──────────────────────┐     upsert      ┌──────────────────────┐
│  Sync Service         │ ──────────────► │  Supabase            │
│  (Edge Function /     │                 │  ┌─ products         │
│   Node cron)          │ ◄────────────── │  │─ sync_log         │
│                       │   PATCH row     │  │─ admin_audit_log  │
│  - Parse workbook     │   (triggered    │  └────────────────────┘
│  - Diff by SKU        │    by Postgres) │
│  - Upsert products    │                 │
│  - Write sync_log     │                 │
└──────────────────────┘                 └──────────────────────┘
         │                                       │
         │ Graph: read table rows                │ Postgres trigger
         │        PATCH stock cell               │ (stock_qty change)
         ▼                                       ▼
┌──────────────────────┐                 ┌──────────────────────┐
│  Microsoft Graph API  │                 │  Next.js App         │
│  (Azure AD app)       │                 │  (storefront +       │
└──────────────────────┘                 │   admin panel)       │
                                         └──────────────────────┘
```

---

## 3. Azure AD App Registration

### 3.1 Create App Registration

1. Go to [Entra Portal → App registrations](https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps)
2. **New Registration**
   - Name: `Zooprofi Sync`
   - Supported account types: "Accounts in this organizational directory only" (single-tenant)
   - Redirect URI: (leave blank for now — we use client credentials flow)
3. Note: **Application (client) ID** + **Directory (tenant) ID**

### 3.2 Generate Client Secret

1. Certificates & Secrets → New client secret
2. Expiry: 12 or 24 months — set a calendar reminder to rotate before expiry
3. Store the secret in Supabase Vault (`supabase secrets set` or env vars)

### 3.3 API Permissions

1. API Permissions → Add a permission → Microsoft Graph → Application permissions
2. Add:
   - `Files.ReadWrite.All` (read and write files in all site libraries)
3. Click **Grant admin consent** (requires Global Admin in the tenant)

> If the OneDrive is part of an org, admin consent may need an IT administrator's approval — factor in lead time.

---

## 4. Excel Spreadsheet Structure

### 4.1 Required Format

- File: `Zooprofi Products.xlsx` (stored in OneDrive)
- One worksheet with one **Excel Table** named `Products`
- Columns (must match `products` table schema, but only these are synced):

| Column | Type | Required | Notes |
|---|---|---|---|
| `sku` | Text | Yes | Primary key for matching — must be unique |
| `name` | Text | Yes | |
| `description` | Text | No | Rich text, will be converted to plain/markdown |
| `category` | Text | Yes | Must match a `categories.slug` or `categories.name` |
| `brand` | Text | Yes | Must match a `brands.slug` or `brands.name` |
| `price` | Number | Yes | In UAH (or whichever currency you set) |
| `compare_at_price` | Number | No | "Was" price for discount display |
| `stock_qty` | Integer | Yes | |
| `weight_g` | Integer | No | |
| `is_active` | Boolean | No | Default `TRUE` |
| `image_urls` | Text | No | Comma-separated URLs, or a single URL |
| `attributes` | Text | No | JSON string: `{"flavor": "chicken", "size": "2kg"}` |
| `updated_at` | DateTime | Auto | Updated by sync service; staff should not edit |

### 4.2 Excel Table Setup

- Select data range → `Insert > Table` (or `Ctrl + T`)
- Name the table: `Products` (Table Design → Table Name)
- First row = headers matching column names above
- Enable **AutoFilter** on headers (already on for tables)

---

## 5. Sync Service Implementation

### 5.1 Technology Choices

| Option | Pros | Cons |
|---|---|---|
| **Supabase Edge Function** | No extra infra, same DB connection, triggers work natively | 10s timeout per invocation; complex sync may need chunking |
| **Node.js cron (e.g., GitHub Actions / Railway / Render)** | No timeout, easier debugging, persistent runtime | Extra infra to maintain |
| **Supabase pg_cron + Edge Function** | Schedule directly in Postgres | Still subject to Edge Function timeouts |

**Recommended**: Edge Function for the webhook handler (short-lived, on-demand) + a small Node.js service (deployed on Railway or Fly.io free tier) for the polling fallback and heavy sync operations.

### 5.2 Inbound Sync: Excel → Supabase

```ts
// Sync flow (pseudocode)
async function syncExcelToSupabase() {
  // 1. Acquire distributed lock (prevent concurrent syncs)
  //    Use Supabase `pg_advisory_xact_lock` or a `sync_status` row

  // 2. Download Excel data
  const workbook = await graphApi.getTableRows(
    'sites/{site-id}/drives/{drive-id}/items/{item-id}',
    'Products'
  )

  // 3. Normalize rows
  const rows = workbook.map(normalizeRow)

  // 4. Fetch existing products from DB (only sku + updated_at + source)
  const existing = await db.query(
    'SELECT sku, updated_at, source FROM products WHERE source = $1',
    ['excel_sync']
  )
  const existingBySku = keyBy(existing, 'sku')

  // 5. Diff and upsert
  const syncLogEntries = []
  for (const row of rows) {
    const existingRow = existingBySku[row.sku]
    const hasChanged = !existingRow || existingRow.updated_at < row.updated_at

    if (hasChanged) {
      await db.query(
        `INSERT INTO products (sku, name, description, category_id, brand_id, price, ...)
         VALUES (...) ON CONFLICT (sku) DO UPDATE SET ...`,
        [row]
      )
      syncLogEntries.push({
        product_id: row.sku,
        direction: 'excel_to_db',
        changed_fields: getChangedFields(existingRow, row),
        conflict: false,
      })
    }
  }

  // 6. Log sync results
  await db.insert('sync_log', syncLogEntries)

  // 7. Release lock
}
```

### 5.3 Outbound Sync: Supabase → Excel

Triggered when `stock_qty` changes (Postgres trigger or Database Webhook):

```sql
-- Supabase Database Webhook target: Edge Function
CREATE OR REPLACE FUNCTION notify_stock_change()
RETURNS trigger AS $$
BEGIN
  IF OLD.stock_qty IS DISTINCT FROM NEW.stock_qty THEN
    -- Call Edge Function with product sku + new stock
    PERFORM
      net.http_post(
        url := current_setting('supabase.edge_function_url') || '/sync-outbound',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || current_setting('supabase.anon_key')
        ),
        body := jsonb_build_object(
          'sku', NEW.sku,
          'stock_qty', NEW.stock_qty,
          'changed_by', NEW.source
        )
      );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_stock_change
  AFTER UPDATE OF stock_qty ON products
  FOR EACH ROW EXECUTE FUNCTION notify_stock_change();
```

Edge Function handler:

```ts
// Edge Function: sync-outbound
async function handleOutboundSync(req: Request) {
  const { sku, stock_qty, changed_by } = await req.json()

  try {
    // PATCH the Excel table row
    await graphApi.updateTableCell(
      'sites/{site-id}/drives/{drive-id}/items/{item-id}',
      'Products',
      sku,     // lookup column
      { stock_qty }
    )

    await db.insert('sync_log', {
      product_id: sku,
      direction: 'db_to_excel',
      changed_fields: ['stock_qty'],
      conflict: false,
    })
  } catch (err) {
    await db.insert('sync_log', {
      product_id: sku,
      direction: 'db_to_excel',
      changed_fields: ['stock_qty'],
      conflict: true,
      metadata: { error: err.message },
    })
    // Re-queue for retry (see 5.4)
  }
}
```

### 5.4 Graph API Endpoints Reference

| Purpose | Endpoint |
|---|---|
| Get file metadata | `GET /sites/{site-id}/drive/items/{item-id}` |
| Get Excel table rows | `GET /sites/{site-id}/drive/items/{item-id}/workbook/tables/Products/rows` |
| Update a cell | `PATCH /sites/{site-id}/drive/items/{item-id}/workbook/tables/Products/rows/{row-index}` |
| Get raw file content | `GET /sites/{site-id}/drive/items/{item-id}/content` |
| Create webhook | `POST /subscriptions` |
| Renew webhook | `PATCH /subscriptions/{sub-id}` |

**Authentication**: OAuth 2.0 client credentials flow (grant type `client_credentials`). Token endpoint: `https://login.microsoftonline.com/{tenant-id}/oauth2/v2.0/token`.

### 5.5 Webhook Setup (Business OneDrive Only)

```ts
// Subscribe to file change notifications
async function subscribeToFileChanges(fileId: string, notificationUrl: string) {
  const subscription = await graphApi.post('/subscriptions', {
    changeType: 'updated',
    notificationUrl,          // Your Edge Function URL
    resource: `/sites/{site-id}/drive/items/${fileId}`,
    expirationDateTime: addDays(new Date(), 3).toISOString(),
    clientState: process.env.WEBHOOK_SECRET, // Validate incoming
  })

  // Store subscription ID + expiration in DB for renewal
  await db.insert('webhook_subscriptions', {
    subscription_id: subscription.id,
    resource: fileId,
    expires_at: subscription.expirationDateTime,
  })
}
```

**Webhook renewal**: Run a cron job (Edge Function on a timer) that queries `webhook_subscriptions` for subscriptions expiring in < 24 hours and renews them via `PATCH /subscriptions/{id}`.

**Validation**: When Graph sends a notification, validate the `clientState` matches your secret to ensure it's not a spoofed request.

### 5.6 Fallback Poll

Even with webhooks, always have a fallback:

```ts
// Cron expression: 0 * * * * (every hour)
async function pollSync() {
  const lastSync = await db.query(
    'SELECT MAX(synced_at) FROM sync_log WHERE direction = $1',
    ['excel_to_db']
  )

  await syncExcelToSupabase() // Full re-read, diff, upsert
}
```

---

## 6. Conflict Resolution

### 6.1 Strategy: Last-Write-Wins + Audit Trail

| Scenario | Winner | Logged |
|---|---|---|
| Excel edited → sync runs | Excel timestamp | `sync_log.conflict = false` |
| Admin edits in panel → Excel written back | Admin action (trigger) | `sync_log.direction = 'db_to_excel'` |
| Excel edited + admin edits simultaneously | Last timestamp wins | `sync_log.conflict = true` on the loser |
| File locked/open in Excel Desktop | Skip + retry (with backoff) | `sync_log.conflict = true`, metadata: `{ error: 'file_locked' }` |

### 6.2 Conflict View (Admin Panel)

Table in `/admin/sync-logs`:

| Time | Product | Direction | Fields | Conflict | Resolution |
|---|---|---|---|---|---|
| 12:34 | ACANA-2KG | excel → db | price, stock | ⚠️ | [Accept DB] [Accept Excel] |
| 12:30 | ACANA-2KG | db → excel | stock | ✅ | — |

Resolution buttons call an Edge Function that forcibly sets the winning value and clears the conflict flag.

### 6.3 `sync_log` Table Schema

```sql
CREATE TABLE sync_log (
  id          BIGINT GENERATED ALWAYS AS IDENTITY,
  product_id  TEXT NOT NULL,  -- SKU
  direction   TEXT NOT NULL CHECK (direction IN ('excel_to_db', 'db_to_excel')),
  changed_fields TEXT[],         -- Array of column names
  conflict    BOOLEAN NOT NULL DEFAULT FALSE,
  metadata    JSONB,             -- Error details, resolver notes
  synced_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 7. Error Handling & Resilience

| Failure Mode | Mitigation |
|---|---|
| Graph API rate limit | Exponential backoff + retry (up to 3 attempts) |
| File locked by user | Skip sync, log `file_locked`, retry on next poll |
| Webhook missed | Fallback poll catches it within 1 hour |
| Token expiry | Auto-refresh OAuth token; alert if refresh fails |
| Azure AD secret expires | Calendar reminder 30 days before expiry + alert |
| Network failure | Retry with backoff; persistent failures → alert admin |
| Concurrent syncs | Distributed lock (`pg_advisory_lock`) prevents double-sync |

---

## 8. Sync Status Dashboard (Admin Panel)

The `/admin/sync` page should show:

- **Last sync**: timestamp + duration
- **Next scheduled poll**: countdown
- **Webhook status**: active / expired / renewing
- **Recent conflicts**: last 10 entries, with resolution buttons
- **Force re-sync**: button to trigger full sync immediately
- **Manual per-product sync**: button on each product detail page

---

## 9. Testing the Integration

1. **Test file**: create a small test workbook with 3–5 products
2. **Inbound test**: edit a price in Excel → verify it updates in Supabase within 1 minute
3. **Outbound test**: change stock via API/admin panel → verify Excel cell updates
4. **Conflict test**: simultaneously edit same cell in Excel and admin panel → verify conflict is logged
5. **Lock test**: open the file in Excel Desktop → verify sync skips gracefully
6. **Recovery test**: delete the webhook subscription → verify fallback poll re-creates it

---

## 10. Production Checklist

- [ ] M365 Business subscription active (not personal OneDrive)
- [ ] Azure AD app registered with `Files.ReadWrite.All`
- [ ] Admin consent granted
- [ ] Client secret stored in Supabase Vault (not in code)
- [ ] Webhook subscription created and verified
- [ ] Fallback poll cron set up (every hour)
- [ ] `sync_log` table created + RLS (admin/manager only)
- [ ] Conflict resolver UI built in admin panel
- [ ] Retry logic + alerting configured
- [ ] Tested with real spreadsheet (not just test file)
- [ ] Calendar reminder for Azure secret rotation (12 months)
