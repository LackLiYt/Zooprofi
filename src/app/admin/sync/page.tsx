import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

interface SyncLogRow {
  id: number
  product_sku: string
  direction: 'excel_to_db' | 'db_to_excel' | string
  changed_fields: string[] | null
  conflict: boolean | null
  metadata: Record<string, unknown> | null
  synced_at: string
}

interface WebhookRow {
  id: number
  subscription_id: string
  resource: string | null
  expires_at: string
  is_active: boolean | null
  created_at: string
}

export default async function AdminSyncPage() {
  const supabase = await createClient()

  const { data: syncLogs } = await supabase
    .from('sync_log')
    .select('*')
    .order('synced_at', { ascending: false })
    .limit(50)
    .returns<SyncLogRow[]>()

  const { data: webhooks } = await supabase
    .from('webhook_subscriptions')
    .select('*')
    .order('created_at', { ascending: false })
    .returns<WebhookRow[]>()

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Синхронізація Excel</h1>
        <Button
          size="sm"
          nativeButton={false}
          render={<Link href="/admin/promotions/import?from=/admin/sync" />}
        >
          Імпорт прайс-листа / акцій (.xlsx)
        </Button>
      </div>

      <div className="mb-8 rounded-lg border p-4">
        <h2 className="mb-4 font-semibold">Інструкція</h2>
        <ol className="ml-4 list-decimal space-y-2 text-sm text-muted-foreground">
          <li>Налаштуйте Azure AD app registration (див. zooprofi-excel-sync.md)</li>
          <li>Встановіть змінні середовища: <code className="rounded bg-muted px-1">ONEDRIVE_FILE_ID</code>, <code className="rounded bg-muted px-1">AZURE_CLIENT_ID</code>, <code className="rounded bg-muted px-1">AZURE_CLIENT_SECRET</code>, <code className="rounded bg-muted px-1">AZURE_TENANT_ID</code></li>
          <li>Розгорніть Edge Functions <code className="rounded bg-muted px-1">sync-excel-inbound</code> та <code className="rounded bg-muted px-1">sync-excel-outbound</code></li>
          <li>Підпишіться на вебхуки Graph API для автоматичної синхронізації</li>
        </ol>
      </div>

      {webhooks && webhooks.length > 0 && (
        <div className="mb-8">
          <h2 className="mb-4 font-semibold">Підписки на вебхуки</h2>
          <div className="rounded-lg border">
            {webhooks.map((wh) => (
              <div key={wh.id} className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-sm last:border-b-0">
                <div>
                  <p className="font-mono text-xs">{wh.subscription_id}</p>
                  <p className="text-xs text-muted-foreground">
                    Створено: {new Date(wh.created_at).toLocaleString('uk-UA')}
                  </p>
                </div>
                <div className="text-xs sm:text-right">
                  <p>Закінчується: {new Date(wh.expires_at).toLocaleString('uk-UA')}</p>
                  {wh.is_active ? (
                    <Badge variant="default">Активна</Badge>
                  ) : (
                    <Badge variant="destructive">Неактивна</Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <h2 className="mb-4 font-semibold">Журнал синхронізації</h2>
        {!syncLogs || syncLogs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Журнал синхронізації порожній. Запустіть синхронізацію, щоб побачити записи.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Час</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Напрямок</TableHead>
                <TableHead>Поля</TableHead>
                <TableHead className="text-center">Конфлікт</TableHead>
                <TableHead>Деталі</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {syncLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {new Date(log.synced_at).toLocaleString('uk-UA')}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{log.product_sku}</TableCell>
                  <TableCell>
                    {log.direction === 'excel_to_db' ? (
                      <Badge variant="secondary">Excel → DB</Badge>
                    ) : (
                      <Badge variant="default">DB → Excel</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    {log.changed_fields?.join(', ') ?? '—'}
                  </TableCell>
                  <TableCell className="text-center">
                    {log.conflict ? '⚠️' : '✅'}
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                    {log.metadata ? JSON.stringify(log.metadata) : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  )
}
