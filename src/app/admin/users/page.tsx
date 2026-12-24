import { getAdminUsers, updateUserRole } from '@/lib/admin/actions'
import { getCurrentProfile } from '@/lib/queries/profile'
import { formatKyivDate } from '@/lib/format'
import { UserPromoControls } from '@/components/admin/user-promo-controls'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Search } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

const roleLabels: Record<string, string> = {
  customer: 'Клієнт',
  pet_owner: 'Власник улюбленця',
  manager: 'Менеджер',
  admin: 'Адмін',
}

const roleVariants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  admin: 'destructive',
  manager: 'default',
  pet_owner: 'secondary',
  customer: 'secondary',
}

interface Props {
  searchParams: Promise<{ q?: string }>
}

interface AdminUserRow {
  id: string
  full_name?: string | null
  first_name?: string | null
  last_name?: string | null
  phone?: string | null
  role?: string | null
  personal_promo_enabled?: boolean | null
  promo_tags?: string[] | null
  created_at: string
}

export default async function AdminUsersPage({ searchParams }: Props) {
  const [{ q }, usersRaw, currentProfile] = await Promise.all([
    searchParams,
    getAdminUsers(),
    getCurrentProfile(),
  ])
  const users = usersRaw as AdminUserRow[]
  const canManageRoles = currentProfile?.role === 'admin'

  const query = (q ?? '').trim().toLowerCase()
  const filtered = query
    ? users.filter((u) =>
        [u.full_name, u.first_name, u.last_name, u.phone, u.role, u.id].some((v) =>
          (v ?? '').toLowerCase().includes(query)
        )
      )
    : users

  async function handleRoleUpdate(formData: FormData) {
    'use server'
    const userId = formData.get('userId') as string
    const role = formData.get('role') as string
    await updateUserRole(userId, role)
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Користувачі</h1>

      <form method="get" className="mb-4 max-w-md">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={q ?? ''}
            placeholder="Пошук за ім'ям, телефоном, роллю..."
            className="pl-9"
          />
        </div>
      </form>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Ім&apos;я</TableHead>
            <TableHead>Телефон</TableHead>
            <TableHead>Роль</TableHead>
            <TableHead>Персональні акції</TableHead>
            <TableHead>Дата реєстрації</TableHead>
            {canManageRoles && <TableHead>Дії</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.length === 0 && (
            <TableRow>
              <TableCell colSpan={canManageRoles ? 6 : 5} className="text-center text-muted-foreground">
                Нічого не знайдено
              </TableCell>
            </TableRow>
          )}
          {filtered.map((u) => (
            <TableRow key={u.id}>
              <TableCell>{u.full_name ?? '—'}</TableCell>
              <TableCell className="text-muted-foreground">{u.phone ?? '—'}</TableCell>
              <TableCell>
                <Badge variant={roleVariants[u.role ?? ''] ?? 'outline'}>
                  {roleLabels[u.role ?? ''] ?? u.role}
                </Badge>
              </TableCell>
              <TableCell>
                <UserPromoControls
                  userId={u.id}
                  userName={u.full_name ?? u.first_name ?? 'Клієнт'}
                  personalPromoEnabled={u.personal_promo_enabled !== false}
                  initialTags={u.promo_tags ?? []}
                />
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {formatKyivDate(u.created_at)}
              </TableCell>
              {canManageRoles && (
                <TableCell>
                  {u.role !== 'admin' && u.id !== currentProfile?.id && (
                    <form action={handleRoleUpdate} className="flex gap-2">
                      <input type="hidden" name="userId" value={u.id} />
                      <select
                        name="role"
                        aria-label={`Роль для ${u.full_name ?? u.id}`}
                        defaultValue={u.role ?? 'customer'}
                        className="h-7 rounded-lg border border-input bg-transparent px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <option value="customer">Клієнт</option>
                        <option value="pet_owner">Власник улюбленця</option>
                        <option value="manager">Менеджер</option>
                      </select>
                      <Button type="submit" size="xs">Змінити</Button>
                    </form>
                  )}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
