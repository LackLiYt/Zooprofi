import { getSupportMessages, getSupportTickets } from '@/lib/admin/actions'
import { isSupportAiEnabled } from '@/lib/support/openrouter'
import { SupportInbox } from '@/components/admin/support-inbox'

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ ticket?: string }>
}) {
  const { ticket } = await searchParams
  const tickets = await getSupportTickets()
  const initialTicketId =
    (ticket && tickets.some((t) => t.id === ticket) ? ticket : null) ??
    tickets[0]?.id ??
    null
  const initialMessages = initialTicketId ? await getSupportMessages(initialTicketId) : []

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Техпідтримка (Telegram)</h1>
      <SupportInbox
        tickets={tickets}
        initialTicketId={initialTicketId}
        initialMessages={initialMessages}
        aiEnabled={isSupportAiEnabled()}
      />
    </div>
  )
}
