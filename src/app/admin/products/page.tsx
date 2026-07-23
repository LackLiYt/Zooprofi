import Link from 'next/link'
import { getAdminProducts } from '@/lib/admin/actions'
import { formatPrice } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export default async function AdminProductsPage() {
  const products = await getAdminProducts()

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Товари</h1>
        <Link href="/admin/products/new">
          <Button size="sm">Додати товар</Button>
        </Link>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>SKU</TableHead>
            <TableHead>Назва</TableHead>
            <TableHead>Категорія</TableHead>
            <TableHead>Бренд</TableHead>
            <TableHead className="text-right">Ціна</TableHead>
            <TableHead className="text-right">Залишок</TableHead>
            <TableHead className="text-center">Активний</TableHead>
            <TableHead>Джерело</TableHead>
            <TableHead>Дії</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((p: any) => (
            <TableRow key={p.id}>
              <TableCell className="font-mono text-xs">{p.sku}</TableCell>
              <TableCell>{p.name}</TableCell>
              <TableCell>{p.category?.name}</TableCell>
              <TableCell>{p.brand?.name}</TableCell>
              <TableCell className="text-right">{formatPrice(p.price)}</TableCell>
              <TableCell className="text-right">{p.stock_qty}</TableCell>
              <TableCell className="text-center">{p.is_active ? '✅' : '❌'}</TableCell>
              <TableCell>
                {p.source === 'excel_sync' ? (
                  <Badge variant="secondary">Excel Sync</Badge>
                ) : (
                  <Badge variant="outline">Manual</Badge>
                )}
              </TableCell>
              <TableCell>
                <Link href={`/admin/products/${p.id}`} className="text-sm font-medium text-primary hover:underline">
                  Редагувати
                </Link>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
