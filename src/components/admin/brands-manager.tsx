'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Power, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  addBrandAlias,
  createBrand,
  deleteBrand,
  deleteBrandAlias,
  toggleBrandActive,
  type AdminBrandRow,
} from '@/lib/admin/brand-actions'

export function BrandsManager({ brands }: { brands: AdminBrandRow[] }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [aliasesInput, setAliasesInput] = useState('')
  const [aliasDrafts, setAliasDrafts] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy('create')
    setError(null)
    setMessage(null)
    try {
      const aliases = aliasesInput
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      const created = await createBrand({
        name: name.trim(),
        slug: slug.trim() || undefined,
        aliases,
      })
      setName('')
      setSlug('')
      setAliasesInput('')
      setMessage(`Бренд «${created.name}» збережено.`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка створення бренду')
    } finally {
      setBusy(null)
    }
  }

  async function handleAddAlias(brandId: number) {
    const raw = (aliasDrafts[brandId] ?? '').trim()
    if (!raw) return
    setBusy(`alias-${brandId}`)
    setError(null)
    try {
      await addBrandAlias(brandId, raw)
      setAliasDrafts((prev) => ({ ...prev, [brandId]: '' }))
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка додавання аліаса')
    } finally {
      setBusy(null)
    }
  }

  async function handleRemoveAlias(aliasId: number) {
    setBusy(`del-alias-${aliasId}`)
    setError(null)
    try {
      await deleteBrandAlias(aliasId)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка видалення аліаса')
    } finally {
      setBusy(null)
    }
  }

  async function handleToggle(id: number, current: boolean) {
    setBusy(`toggle-${id}`)
    setError(null)
    try {
      await toggleBrandActive(id, !current)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка оновлення')
    } finally {
      setBusy(null)
    }
  }

  async function handleDelete(id: number, brandName: string) {
    if (!window.confirm(`Видалити бренд «${brandName}»?`)) return
    setBusy(`del-${id}`)
    setError(null)
    try {
      await deleteBrand(id)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка видалення')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Бренди ({brands.length})</h1>
        <p className="text-sm text-muted-foreground">
          Додавайте бренди та їхні синоніми (напр., «ФАРМІНА, фармина»), щоб прайс-листи та файли акцій розпізнавалися автоматично.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Додати новий бренд</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Назва *</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Напр., Brit"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Slug (необов&apos;язково)</label>
              <Input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="Автоматично з назви"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Аліаси (через кому)</label>
              <Input
                value={aliasesInput}
                onChange={(e) => setAliasesInput(e.target.value)}
                placeholder="бріт, брит"
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={busy === 'create'} className="w-full gap-1.5">
                <Plus size={14} />
                {busy === 'create' ? 'Додавання…' : 'Додати бренд'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Назва</TableHead>
            <TableHead>Slug</TableHead>
            <TableHead className="text-center">Товарів</TableHead>
            <TableHead>Аліаси для імпорту</TableHead>
            <TableHead>Статус</TableHead>
            <TableHead className="text-right">Дії</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {brands.map((b) => (
            <TableRow key={b.id} className={!b.is_active ? 'opacity-65' : undefined}>
              <TableCell className="font-medium">{b.name}</TableCell>
              <TableCell className="font-mono text-xs text-muted-foreground">{b.slug}</TableCell>
              <TableCell className="text-center tabular-nums">{b.products_count}</TableCell>
              <TableCell className="min-w-64">
                <div className="flex flex-wrap items-center gap-1.5">
                  {b.aliases.map((a) => (
                    <Badge key={a.id} variant="secondary" className="gap-1 pr-1 text-[11px]">
                      {a.raw_text}
                      <button
                        type="button"
                        disabled={busy === `del-alias-${a.id}`}
                        onClick={() => handleRemoveAlias(a.id)}
                        className="rounded-full p-0.5 hover:bg-foreground/10"
                        title="Видалити аліас"
                      >
                        <X size={10} />
                      </button>
                    </Badge>
                  ))}
                  <div className="flex items-center gap-1">
                    <Input
                      value={aliasDrafts[b.id] ?? ''}
                      onChange={(e) =>
                        setAliasDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddAlias(b.id)
                        }
                      }}
                      placeholder="+ аліас"
                      className="h-6 w-24 px-1.5 text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={busy === `alias-${b.id}` || !(aliasDrafts[b.id] ?? '').trim()}
                      onClick={() => handleAddAlias(b.id)}
                      title="Додати аліас"
                    >
                      <Plus size={12} />
                    </Button>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={busy === `toggle-${b.id}`}
                  onClick={() => handleToggle(b.id, b.is_active)}
                  className="gap-1"
                >
                  <Power size={12} />
                  {b.is_active ? 'Активний' : 'Вимкнено'}
                </Button>
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  disabled={busy === `del-${b.id}` || b.products_count > 0}
                  onClick={() => handleDelete(b.id, b.name)}
                  title={
                    b.products_count > 0
                      ? 'Не можна видалити — є привʼязані товари'
                      : 'Видалити бренд'
                  }
                >
                  <Trash2 size={14} className={b.products_count > 0 ? 'opacity-30' : 'text-destructive'} />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
