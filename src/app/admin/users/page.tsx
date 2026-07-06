import { getAdminUsers, updateUserRole } from '@/lib/admin/actions'

export default async function AdminUsersPage() {
  const users = await getAdminUsers()

  const roleLabels: Record<string, string> = {
    customer: 'Клієнт',
    manager: 'Менеджер',
    admin: 'Адмін',
  }

  async function handleRoleUpdate(formData: FormData) {
    'use server'
    const userId = formData.get('userId') as string
    const role = formData.get('role') as string
    await updateUserRole(userId, role)
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Користувачі</h1>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-left">Ім'я</th>
              <th className="px-4 py-3 text-left">Телефон</th>
              <th className="px-4 py-3 text-left">Роль</th>
              <th className="px-4 py-3 text-left">Дата реєстрації</th>
              <th className="px-4 py-3 text-left">Дії</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u: any) => (
              <tr key={u.id} className="border-t">
                <td className="px-4 py-3">{u.full_name ?? '—'}</td>
                <td className="px-4 py-3 text-muted-foreground">{u.phone ?? '—'}</td>
                <td className="px-4 py-3">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${
                    u.role === 'admin' ? 'bg-red-100 text-red-700' :
                    u.role === 'manager' ? 'bg-blue-100 text-blue-700' :
                    'bg-gray-100 text-gray-700'
                  }`}>
                    {roleLabels[u.role] ?? u.role}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {new Date(u.created_at).toLocaleDateString('uk-UA')}
                </td>
                <td className="px-4 py-3">
                  {u.role !== 'admin' && (
                    <form action={handleRoleUpdate} className="flex gap-2">
                      <input type="hidden" name="userId" value={u.id} />
                      <select name="role" defaultValue={u.role} className="rounded-md border px-2 py-1 text-xs">
                        <option value="customer">Клієнт</option>
                        <option value="manager">Менеджер</option>
                      </select>
                      <button
                        type="submit"
                        className="rounded bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                      >
                        Змінити
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
