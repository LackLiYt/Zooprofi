'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Star } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

interface ReviewFormProps {
  productId: number
}

export function ReviewForm({ productId }: ReviewFormProps) {
  const router = useRouter()
  const supabase = createClient()

  const [checked, setChecked] = useState(false)
  const [user, setUser] = useState<{
    id: string
    email?: string | null
    user_metadata?: Record<string, unknown>
  } | null>(null)
  const [existing, setExisting] = useState<{
    id: number
    rating: number
    comment: string | null
  } | null>(null)

  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const {
        data: { user: u },
      } = await supabase.auth.getUser()
      if (cancelled) return
      setUser(u)
      if (u) {
        const { data } = await supabase
          .from('reviews')
          .select('id, rating, comment')
          .eq('product_id', productId)
          .eq('user_id', u.id)
          .maybeSingle()
        if (cancelled) return
        setExisting(data)
      }
      setChecked(true)
    })()
    return () => {
      cancelled = true
    }
  }, [productId, supabase])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (rating < 1) {
      setError('Оберіть оцінку від 1 до 5 зірок')
      return
    }
    if (!user) return
    setSaving(true)
    setError('')

    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle()
    const authorName =
      (profile?.full_name as string | null) ??
      (user.user_metadata?.full_name as string | undefined) ??
      user.email ??
      null

    const { error: insertError } = await supabase.from('reviews').insert({
      product_id: productId,
      user_id: user.id,
      rating,
      comment: comment.trim() || null,
      is_approved: true,
      author_name: authorName,
    })

    if (insertError) {
      setError(insertError.message)
      setSaving(false)
      return
    }

    setSaving(false)
    router.refresh()
  }

  if (!checked) return null

  if (!user) {
    return (
      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">
          Щоб залишити відгук, увійдіть в акаунт
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link href="/login" />}
          >
            Увійти
          </Button>
          <Button
            size="sm"
            nativeButton={false}
            render={<Link href="/login?tab=signup" />}
          >
            Зареєструватись
          </Button>
        </div>
      </div>
    )
  }

  if (existing) {
    return (
      <p className="rounded-lg border p-4 text-sm text-muted-foreground">
        Ви вже залишили відгук — він у списку вище, там його можна редагувати або видалити
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border p-4">
      <div>
        <p className="mb-1 text-sm font-medium">Ваша оцінка</p>
        <div className="flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onMouseEnter={() => setHover(value)}
              onMouseLeave={() => setHover(0)}
              onClick={() => setRating(value)}
              aria-label={`${value} зірок`}
              className="p-0.5 transition-colors"
            >
              <Star
                size={22}
                className={cn(
                  'transition-colors',
                  (hover || rating) >= value
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-muted-foreground'
                )}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Поділіться враженням про товар..."
          rows={3}
        />
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      <Button type="submit" disabled={saving}>
        {saving ? 'Відправлення...' : 'Залишити відгук'}
      </Button>
    </form>
  )
}