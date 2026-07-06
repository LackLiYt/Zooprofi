import Link from 'next/link'
import { getAdminProducts } from '@/lib/admin/actions'
import { formatPrice } from '@/lib/format'

export default async function AdminProductsPage() {
  const products = await getAdminProducts()

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Товари</h1>
        <Link
          href="/admin/products/new"
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Додати товар
        </Link>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-left">SKU</th>
              <th className="px-4 py-3 text-left">Назва</th>
              <th className="px-4 py-3 text-left">Категорія</th>
              <th className="px-4 py-3 text-left">Бренд</th>
              <th className="px-4 py-3 text-right">Ціна</th>
              <th className="px-4 py-3 text-right">Залишок</th>
              <th className="px-4 py-3 text-center">Активний</th>
              <th className="px-4 py-3 text-left">Джерело</th>
              <th className="px-4 py-3 text-left">Дії</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p: any) => (
              <tr key={p.id} className="border-t">
                <td className="px-4 py-3 font-mono text-xs">{p.sku}</td>
                <td className="px-4 py-3">{p.name}</td>
                <td className="px-4 py-3">{p.category?.name}</td>
                <td className="px-4 py-3">{p.brand?.name}</td>
                <td className="px-4 py-3 text-right">{formatPrice(p.price)}</td>
                <td className="px-4 py-3 text-right">{p.stock_qty}</td>
                <td className="px-4 py-3 text-center">
                  {p.is_active ? '✅' : '❌'}
                </td>
                <td className="px-4 py-3 text-xs">
                  {p.source === 'excel_sync' ? (
                    <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-700">
                      Excel Sync
                    </span>
                  ) : (
                    <span className="rounded bg-gray-100 px-2 py-0.5 text-gray-700">
                      Manual
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/products/${p.id}`}
                    className="text-primary hover:underline"
                  >
                    Редагувати
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
