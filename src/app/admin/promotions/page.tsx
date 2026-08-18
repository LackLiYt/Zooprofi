import Link from 'next/link'
import { getAdminProducts } from '@/lib/admin/actions'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
}

export default async function AdminPromotionsPage() {
  const products = (await getAdminProducts()) as AdminProduct[]

  const onSale = products.filter(
    (p) => p.compare_at_price != null && p.compare_at_price > p.price
  )

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Акції</h1>

      {onSale.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Товарів зі знижкою немає. Встановіть ціну та порівняльну ціну в товарі.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>SKU</TableHead>
              <TableHead>Назва</TableHead>
              <TableHead className="text-right">Ціна</TableHead>
              <TableHead className="text-right">Порівняльна</TableHead>
              <TableHead className="text-center">Знижка</TableHead>
              <TableHead className="text-center">Залишок</TableHead>
              <TableHead>Дії</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {onSale.map((p) => {
              const sale = discountPercent(p.price, p.compare_at_price)
              return (
                <AdminTableRow key={p.id} href={`/admin/products/${p.id}`}>
                  <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {p.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {formatPrice(p.price)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap text-muted-foreground line-through">
                    {formatPrice(p.compare_at_price ?? 0)}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant="destructive">-{sale}%</Badge>
                  </TableCell>
                  <TableCell className="text-center">{p.stock_qty}</TableCell>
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
      )}
    </div>
  )
}