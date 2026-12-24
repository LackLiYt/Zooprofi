import { getMyReviews } from '@/lib/queries/reviews'
import { getCurrentProfile } from '@/lib/queries/profile'
import { createClient } from '@/lib/supabase/server'
import { ReviewCard } from '@/components/review-card'
import { NotificationPreferences } from '@/components/notification-preferences'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const eventLabels: Record<string, string> = {
  order_created: 'Нове замовлення',
  order_status_changed: 'Зміна статусу замовлення',
  admin_new_order: 'Нове замовлення (адмін)',
  admin_order_cancelled: 'Скасування замовлення (адмін)',
  admin_order_updated: 'Зміна деталей замовлення (адмін)',
  admin_low_stock: 'Низький залишок товару',
  promo_broadcast: 'Акційна пропозиція',
}

const deliveryStatusLabels: Record<string, string> = {
  pending: 'В черзі',
  sending: 'Надсилається',
  sent: 'Надіслано',
  failed: 'Помилка',
  skipped: 'Пропущено',
}

export default async function AccountCommunicationsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [profile, reviews, notificationsRes] = await Promise.all([
    getCurrentProfile(),
    getMyReviews(),
    user
      ? supabase
          .from('notification_log')
          .select('id, channel, event_type, status, order_id, created_at, sent_at')
          .eq('recipient_user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [] }),
  ])

  const notifications = notificationsRes.data ?? []

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Історія комунікацій</h1>

      {profile && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Сповіщення у Telegram</CardTitle>
          </CardHeader>
          <CardContent>
            <NotificationPreferences
              userId={profile.id}
              hasTelegram={Boolean(profile.telegram_user_id)}
              telegramUsername={profile.telegram_username ?? null}
              isStaff={['admin', 'manager'].includes(profile.role)}
              initialOrderAlerts={Boolean(profile.telegram_notifications_enabled ?? true)}
              initialPromoOptIn={Boolean(profile.telegram_promo_opt_in ?? false)}
              initialStaffAlerts={Boolean(profile.telegram_staff_alerts ?? false)}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Останні сповіщення</CardTitle>
        </CardHeader>
        <CardContent>
          {notifications.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Поки немає надісланих сповіщень
            </p>
          ) : (
            <div className="divide-y">
              {notifications.map((n) => (
                <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <p className="font-medium">
                      {eventLabels[n.event_type] ?? n.event_type}
                      {n.order_id ? ` #${n.order_id.slice(0, 8)}` : ''}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(n.sent_at ?? n.created_at).toLocaleString('uk-UA')} · {n.channel.toUpperCase()}
                    </p>
                  </div>
                  <Badge variant={n.status === 'sent' ? 'default' : n.status === 'failed' ? 'destructive' : 'secondary'}>
                    {deliveryStatusLabels[n.status] ?? n.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Мої відгуки</CardTitle>
        </CardHeader>
        <CardContent>
          {reviews.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              Ви ще не залишали відгуків
            </p>
          ) : (
            <div className="space-y-3">
              {reviews.map((review) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  reviewUserId={user?.id ?? ''}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}