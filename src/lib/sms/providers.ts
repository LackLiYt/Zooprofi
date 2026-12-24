export type SmsProviderName = 'mock' | 'turbosms' | 'smsclub' | 'twilio'

export interface SmsProvider {
  name: SmsProviderName
  sendSms(params: { to: string; text: string }): Promise<{ messageId?: string }>
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: string | Record<string, unknown>,
  timeoutMs = 10_000
): Promise<{ ok: boolean; status: number; text: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal: controller.signal,
    })
    return { ok: res.ok, status: res.status, text: await res.text() }
  } finally {
    clearTimeout(timer)
  }
}

function createMockProvider(): SmsProvider {
  return {
    name: 'mock',
    async sendSms({ to, text }) {
      console.info(`[SMS MOCK] to=${to} text="${text}"`)
      return { messageId: `mock-${Date.now()}` }
    },
  }
}

function createTurboSmsProvider(): SmsProvider {
  const token = process.env.TURBOSMS_TOKEN
  const sender = process.env.SMS_SENDER_NAME ?? 'Zooprofi'
  if (!token) throw new Error('Missing TURBOSMS_TOKEN')

  return {
    name: 'turbosms',
    async sendSms({ to, text }) {
      const res = await postJson(
        'https://api.turbosms.ua/message/send.json',
        {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        {
          recipients: [to.replace(/^\+/, '')],
          sms: { sender, text },
        }
      )
      if (!res.ok) {
        throw new Error(`TurboSMS HTTP ${res.status}: ${res.text.slice(0, 200)}`)
      }
      const parsed = JSON.parse(res.text) as {
        response_code?: number
        response_status?: string
        response_result?: Array<{ message_id?: string; response_code?: number; response_status?: string }>
      }
      const code = parsed.response_code ?? 0
      if (code !== 0 && code !== 800 && code !== 801) {
        throw new Error(`TurboSMS error ${code}: ${parsed.response_status ?? 'failed'}`)
      }
      return { messageId: parsed.response_result?.[0]?.message_id }
    },
  }
}

export function parseSmsClubResponse(rawText: string): { messageId?: string } {
  const parsed = JSON.parse(rawText) as {
    success_request?: { info?: Record<string, string>; add_info?: Record<string, string> }
    error?: string
    name?: string
    message?: string
  }

  const info = parsed.success_request?.info
  if (!info || Object.keys(info).length === 0) {
    const detail =
      parsed.error ??
      parsed.message ??
      (parsed.success_request?.add_info
        ? JSON.stringify(parsed.success_request.add_info)
        : parsed.name ?? 'empty info')
    throw new Error(`SMSClub API error: ${detail}`)
  }

  return { messageId: Object.keys(info)[0] }
}

function createSmsClubProvider(): SmsProvider {
  const token = process.env.SMSCLUB_TOKEN
  const sender = process.env.SMS_SENDER_NAME ?? 'Zooprofi'
  if (!token) throw new Error('Missing SMSCLUB_TOKEN')

  return {
    name: 'smsclub',
    async sendSms({ to, text }) {
      const res = await postJson(
        'https://im.smsclub.mobi/sms/send',
        {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        {
          phone: [to.replace(/^\+/, '')],
          message: text,
          src_addr: sender,
        }
      )
      if (!res.ok) {
        throw new Error(`SMSClub HTTP ${res.status}: ${res.text.slice(0, 200)}`)
      }
      return parseSmsClubResponse(res.text)
    },
  }
}

function createTwilioProvider(): SmsProvider {
  const sid = process.env.TWILIO_ACCOUNT_SID
  const authToken = process.env.TWILIO_AUTH_TOKEN
  const from = process.env.TWILIO_FROM_NUMBER
  if (!sid || !authToken || !from) {
    throw new Error('Missing TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, or TWILIO_FROM_NUMBER')
  }

  return {
    name: 'twilio',
    async sendSms({ to, text }) {
      const auth = Buffer.from(`${sid}:${authToken}`).toString('base64')
      const body = new URLSearchParams({ To: to, From: from, Body: text }).toString()
      const res = await postJson(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body
      )
      if (!res.ok) {
        throw new Error(`Twilio HTTP ${res.status}: ${res.text.slice(0, 200)}`)
      }
      const parsed = JSON.parse(res.text) as { sid?: string }
      return { messageId: parsed.sid }
    },
  }
}

export function resolveSmsProviderName(
  raw = process.env.SMS_PROVIDER,
  nodeEnv = process.env.NODE_ENV
): SmsProviderName {
  const normalized = (raw ?? '').trim().toLowerCase()
  if (!normalized) {
    if (nodeEnv === 'production') {
      throw new Error('SMS_PROVIDER must be explicitly configured in production')
    }
    return 'mock'
  }
  if (
    normalized === 'mock' ||
    normalized === 'turbosms' ||
    normalized === 'smsclub' ||
    normalized === 'twilio'
  ) {
    return normalized
  }
  throw new Error(`Unsupported SMS_PROVIDER: ${normalized}`)
}

export function getSmsProvider(): SmsProvider {
  const name = resolveSmsProviderName()
  switch (name) {
    case 'mock':
      return createMockProvider()
    case 'turbosms':
      return createTurboSmsProvider()
    case 'smsclub':
      return createSmsClubProvider()
    case 'twilio':
      return createTwilioProvider()
  }
}
