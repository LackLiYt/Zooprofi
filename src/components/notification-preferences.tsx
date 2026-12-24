'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, Gift, ShieldAlert, Sparkles } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { TelegramAuthButton } from '@/components/telegram-auth-button'

interface NotificationPreferencesProps {
  userId: string
  hasTelegram: boolean
  telegramUsername: string | null
  isStaff: boolean
  initialOrderAlerts: boolean
  initialPromoOptIn: boolean
  initialStaffAlerts: boolean
  initialPersonalPromo?: boolean
}

export function NotificationPreferences({
  userId,
  hasTelegram,
  telegramUsername,
  isStaff,
  initialOrderAlerts,
  initialPromoOptIn,
  initialStaffAlerts,
  initialPersonalPromo = true,
}: NotificationPreferencesProps) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [linked, setLinked] = useState(hasTelegram)
  const [tgUser, setTgUser] = useState(telegramUsername)
  const [orderAlerts, setOrderAlerts] = useState(initialOrderAlerts)
  const [promoOptIn, setPromoOptIn] = useState(initialPromoOptIn)
  const [staffAlerts, setStaffAlerts] = useState(initialStaffAlerts)
  const [personalPromo, setPersonalPromo] = useState(initialPersonalPromo)
  const [savingField, setSavingField] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function togglePref(
    field:
      | 'telegram_notifications_enabled'
      | 'telegram_promo_opt_in'
      | 'telegram_staff_alerts'
      | 'personal_promo_enabled',
    nextValue: boolean
  ) {
    setSavingField(field)
    setError('')

    const { error: updErr } = await supabase
      .from('profiles')
      .update({ [field]: nextValue })
      .eq('id', userId)

    setSavingField(null)

    if (updErr) {
      setError(updErr.message)
      return
    }

    if (field === 'telegram_notifications_enabled') setOrderAlerts(nextValue)
    if (field === 'telegram_promo_opt_in') setPromoOptIn(nextValue)
    if (field === 'telegram_staff_alerts') setStaffAlerts(nextValue)
    if (field === 'personal_promo_enabled') setPersonalPromo(nextValue)
    router.refresh()
  }

  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-3">
        <div className="flex items-start gap-2.5">
          <Sparkles size={16} className="mt-0.5 text-brand-dark" />
          <div>
            <p className="text-sm font-medium">Персоналізовані акції та знижки</p>
            <p className="text-xs text-muted-foreground">
              Особисті промокоди та підібрані знижки у кабінеті й кошику.
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          className="h-4 w-4 accent-[#F7A823]"
          checked={personalPromo}
          disabled={savingField === 'personal_promo_enabled'}
          onChange={(e) => togglePref('personal_promo_enabled', e.target.checked)}
        />
      </label>

      {!linked ? (
        <div className="space-y-3 rounded-lg border p-3">
          <p className="text-sm text-muted-foreground">
            Прив&apos;яжіть Telegram, щоб миттєво отримувати статуси замовлень та керувати сповіщеннями прямо в боті.
          </p>
          <TelegramAuthButton
            purpose="verify_phone"
            redirectTo="/account/communications"
            variant="outline"
            size="sm"
            className="w-fit"
            onCompleted={(payload) => {
              setLinked(true)
              if (payload.telegramUsername !== undefined) setTgUser(payload.telegramUsername)
              router.refresh()
            }}
          />
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Підключено Telegram{tgUser ? ` (@${tgUser})` : ''}. Зміни застосовуються одразу.
          </p>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-3">
            <div className="flex items-start gap-2.5">
              <Bell size={16} className="mt-0.5 text-brand" />
              <div>
                <p className="text-sm font-medium">Статуси моїх замовлень</p>
                <p className="text-xs text-muted-foreground">
                  Повідомлення про створення, підтвердження, відправлення та скасування.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#F7A823]"
              checked={orderAlerts}
              disabled={savingField === 'telegram_notifications_enabled'}
              onChange={(e) => togglePref('telegram_notifications_enabled', e.target.checked)}
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-3">
            <div className="flex items-start gap-2.5">
              <Gift size={16} className="mt-0.5 text-brand" />
              <div>
                <p className="text-sm font-medium">Акції та спецпропозиції у Telegram</p>
                <p className="text-xs text-muted-foreground">
                  Добірки знижок і персональні пропозиції Zooprofi.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#F7A823]"
              checked={promoOptIn}
              disabled={savingField === 'telegram_promo_opt_in'}
              onChange={(e) => togglePref('telegram_promo_opt_in', e.target.checked)}
            />
          </label>

          {isStaff && (
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-amber-200 bg-amber-50/40 p-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert size={16} className="mt-0.5 text-amber-600" />
                <div>
                  <p className="text-sm font-medium">Сповіщення персоналу</p>
                  <p className="text-xs text-muted-foreground">
                    Нові замовлення, скасування клієнтами та критично низькі залишки (≤ 5 шт.).
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                className="h-4 w-4 accent-amber-600"
                checked={staffAlerts}
                disabled={savingField === 'telegram_staff_alerts'}
                onChange={(e) => togglePref('telegram_staff_alerts', e.target.checked)}
              />
            </label>
          )}
        </>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
