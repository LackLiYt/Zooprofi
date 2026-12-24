import Link from 'next/link'
import { getAdminProducts } from '@/lib/admin/actions'
import { formatPrice } from '@/lib/format'
import { getPetByType } from '@/lib/pet-categories'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ProductActions, ProductToggle } from '@/components/admin/product-actions'
import { AdminTableRow } from '@/components/admin/admin-table-row'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

function discountPercent(price: number, compareAt: number | null) {
  if (!compareAt || compareAt <= price) return null
  return Math.round(((compareAt - price) / compareAt) * 100)
}

interface AdminProduct {
  id: number
  sku: string
  name: string
  slug: string
  price: number
  compare_at_price: number | null
  stock_qty: number
  is_active: boolean
  source: string
  category: { name: string; pet_type: string | null } | null
}

export default async function AdminProductsPage() {
  const products = await getAdminProducts()

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Товари</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/admin/brands" />}
          >
            Бренди
          </Button>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/admin/promotions/import?mode=price_list&from=/admin/products" />}
          >
            Імпорт прайсу (.xlsx)
          </Button>
          <Link href="/admin/products/new">
            <Button size="sm">Додати товар</Button>
          </Link>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>SKU</TableHead>
            <TableHead>Назва</TableHead>
            <TableHead>Категорія</TableHead>
            <TableHead className="text-right">Ціна</TableHead>
            <TableHead className="text-center">Залишок</TableHead>
            <TableHead>Активність</TableHead>
            <TableHead>Джерело</TableHead>
            <TableHead>Дії</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((p: AdminProduct) => {
            const sale = discountPercent(p.price, p.compare_at_price)
            return (
              <AdminTableRow
                key={p.id}
                href={`/admin/products/${p.id}`}
                className={!p.is_active ? 'opacity-70' : undefined}
              >
                <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                <TableCell>
                  <span className={p.is_active ? undefined : 'line-through text-muted-foreground'}>
                    {p.name}
                  </span>
                </TableCell>
                <TableCell><span className="block text-xs text-muted-foreground">{getPetByType(p.category?.pet_type)?.label ?? 'Не визначено'}</span>{p.category?.name ?? '—'}</TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  <div className="flex items-center justify-end gap-2">
                    {sale && (
                      <Badge variant="destructive" className="text-xs">
                        -{sale}%
                      </Badge>
                    )}
                    <span>{formatPrice(p.price)}</span>
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <ProductActions id={p.id} stockQty={p.stock_qty} />
                </TableCell>
                <TableCell>
                  <ProductToggle id={p.id} isActive={p.is_active} />
                </TableCell>
                <TableCell>
                  {p.source === 'excel_sync' ? (
                    <Badge variant="secondary">Excel Sync</Badge>
                  ) : (
                    <Badge variant="outline">Manual</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <Button
                    variant="outline"
                    size="sm"
                    nativeButton={false}
                    render={<Link href={`/admin/products/${p.id}`} />}
                  >
                    Редагувати
                  </Button>
                </TableCell>
              </AdminTableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}