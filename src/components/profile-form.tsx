'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type ProfileFormProps = {
  profile: {
    id: string
    full_name: string | null
    phone: string | null
  } | null
}

export function ProfileForm({ profile }: ProfileFormProps) {
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setSuccess('')

    const { error } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim(), phone: phone.trim() })
      .eq('id', profile?.id)

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    await supabase.auth.updateUser({ data: { full_name: fullName.trim() } })

    setSuccess('Дані збережено!')
    setLoading(false)
    router.refresh()
  }

  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>Профіль</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="full-name">Ім&apos;я та прізвище</Label>
            <Input
              id="full-name"
              type="text"
              placeholder="Іван Петренко"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Телефон</Label>
            <Input
              id="phone"
              type="tel"
              placeholder="+380501234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          {error && (
            <p className="text-sm text-red-500">{error}</p>
          )}

          {success && (
            <p className="text-sm text-green-600">{success}</p>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Збереження...' : 'Зберегти'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}