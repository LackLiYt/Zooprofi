import { createClient } from '@/lib/supabase/server'

export default async function AdminSyncPage() {
  const supabase = await createClient()

  const { data: syncLogs } = await supabase
    .from('sync_log')
    .select('*')
    .order('synced_at', { ascending: false })
    .limit(50)

  const { data: webhooks } = await supabase
    .from('webhook_subscriptions')
    .select('*')
    .order('created_at', { ascending: false })

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Синхронізація Excel</h1>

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
            {webhooks.map((wh: any) => (
              <div key={wh.id} className="flex items-center justify-between border-b px-4 py-3 text-sm last:border-b-0">
                <div>
                  <p className="font-mono text-xs">{wh.subscription_id}</p>
                  <p className="text-xs text-muted-foreground">
                    Створено: {new Date(wh.created_at).toLocaleString('uk-UA')}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p>Закінчується: {new Date(wh.expires_at).toLocaleString('uk-UA')}</p>
                  {wh.is_active ? (
                    <span className="text-green-600">Активна</span>
                  ) : (
                    <span className="text-red-600">Неактивна</span>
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
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted">
                <tr>
                  <th className="px-4 py-3 text-left">Час</th>
                  <th className="px-4 py-3 text-left">SKU</th>
                  <th className="px-4 py-3 text-left">Напрямок</th>
                  <th className="px-4 py-3 text-left">Поля</th>
                  <th className="px-4 py-3 text-center">Конфлікт</th>
                  <th className="px-4 py-3 text-left">Деталі</th>
                </tr>
              </thead>
              <tbody>
                {syncLogs.map((log: any) => (
                  <tr key={log.id} className="border-t">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      {new Date(log.synced_at).toLocaleString('uk-UA')}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{log.product_sku}</td>
                    <td className="px-4 py-3 text-xs">
                      {log.direction === 'excel_to_db' ? (
                        <span className="rounded bg-green-100 px-2 py-0.5 text-green-700">Excel → DB</span>
                      ) : (
                        <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-700">DB → Excel</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {log.changed_fields?.join(', ') ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {log.conflict ? '⚠️' : '✅'}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-muted-foreground">
                      {log.metadata ? JSON.stringify(log.metadata) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
