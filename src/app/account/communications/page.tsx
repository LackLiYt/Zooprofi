import Link from 'next/link'
import { getMyReviews } from '@/lib/queries/reviews'
import { getCurrentProfile } from '@/lib/queries/profile'
import { createClient } from '@/lib/supabase/server'
import { ReviewCard } from '@/components/review-card'
import { NotificationPreferences } from '@/components/notification-preferences'
import { MarkNotificationsRead } from '@/components/mark-notifications-read'
import { Badge } from '@/components/ui/badge'
import { notificationEventLabels, notificationStatusLabels } from '@/lib/order-labels'
import { formatKyivDateTime } from '@/lib/format'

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
  const readAtMs = profile?.notifications_read_at
    ? new Date(profile.notifications_read_at).getTime()
    : 0
  const hasUnread =
    Boolean(user && profile) &&
    notifications.some(
      (n) => n.status !== 'skipped' && new Date(n.created_at).getTime() > readAtMs
    )

  return (
    <div className="space-y-8">
      {hasUnread && <MarkNotificationsRead />}
      <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        Історія комунікацій
      </h1>

      {profile && (
        <section aria-labelledby="tg-prefs-heading">
          <h2 id="tg-prefs-heading" className="mb-3 text-base font-semibold text-foreground">
            Сповіщення у Telegram
          </h2>
          <NotificationPreferences
            userId={profile.id}
            hasTelegram={Boolean(profile.telegram_user_id)}
            telegramUsername={profile.telegram_username ?? null}
            isStaff={['admin', 'manager'].includes(profile.role)}
            initialOrderAlerts={Boolean(profile.telegram_notifications_enabled ?? true)}
            initialPromoOptIn={Boolean(profile.telegram_promo_opt_in ?? true)}
            initialStaffAlerts={Boolean(profile.telegram_staff_alerts ?? false)}
            initialPersonalPromo={Boolean(profile.personal_promo_enabled ?? true)}
          />
        </section>
      )}

      <section aria-labelledby="recent-notif-heading" className="border-t pt-6">
        <h2 id="recent-notif-heading" className="mb-3 text-base font-semibold text-foreground">
          Останні сповіщення
        </h2>
        {notifications.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">Поки немає надісланих сповіщень</p>
        ) : (
          <div className="divide-y">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div>
                  <p className="font-medium">
                    {notificationEventLabels[n.event_type] ?? n.event_type}
                    {n.order_id ? (
                      <>
                        {' '}
                        <Link
                          href={`/orders/${n.order_id}`}
                          className="text-brand-dark hover:underline"
                        >
                          #{n.order_id.slice(0, 8)}
                        </Link>
                      </>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatKyivDateTime(n.sent_at ?? n.created_at)} ·{' '}
                    {n.channel.toUpperCase()}
                  </p>
                </div>
                <Badge
                  variant={
                    n.status === 'sent'
                      ? 'default'
                      : n.status === 'failed'
                        ? 'destructive'
                        : 'secondary'
                  }
                >
                  {notificationStatusLabels[n.status] ?? n.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="my-reviews-heading" className="border-t pt-6">
        <h2 id="my-reviews-heading" className="mb-3 text-base font-semibold text-foreground">
          Мої відгуки
        </h2>
        {reviews.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">Ви ще не залишали відгуків</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((review) => (
              <ReviewCard key={review.id} review={review} isMine />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
