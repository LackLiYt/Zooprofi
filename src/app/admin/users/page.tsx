import { getAdminUsers, updateUserRole } from '@/lib/admin/actions'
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

const roleLabels: Record<string, string> = {
  customer: 'Клієнт',
  manager: 'Менеджер',
  admin: 'Адмін',
}

const roleVariants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  admin: 'destructive',
  manager: 'default',
  customer: 'secondary',
}

export default async function AdminUsersPage() {
  const users = await getAdminUsers()

  async function handleRoleUpdate(formData: FormData) {
    'use server'
    const userId = formData.get('userId') as string
    const role = formData.get('role') as string
    await updateUserRole(userId, role)
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Користувачі</h1>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Ім'я</TableHead>
            <TableHead>Телефон</TableHead>
            <TableHead>Роль</TableHead>
            <TableHead>Дата реєстрації</TableHead>
            <TableHead>Дії</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((u: any) => (
            <TableRow key={u.id}>
              <TableCell>{u.full_name ?? '—'}</TableCell>
              <TableCell className="text-muted-foreground">{u.phone ?? '—'}</TableCell>
              <TableCell>
                <Badge variant={roleVariants[u.role] ?? 'outline'}>
                  {roleLabels[u.role] ?? u.role}
                </Badge>
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {new Date(u.created_at).toLocaleDateString('uk-UA')}
              </TableCell>
              <TableCell>
                {u.role !== 'admin' && (
                  <form action={handleRoleUpdate} className="flex gap-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <select
                      name="role"
                      defaultValue={u.role}
                      className="h-7 rounded-lg border border-input bg-transparent px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <option value="customer">Клієнт</option>
                      <option value="manager">Менеджер</option>
                    </select>
                    <Button type="submit" size="xs">Змінити</Button>
                  </form>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
