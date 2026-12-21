import { getStore } from '@netlify/blobs'
import { checkout, webhook, settings } from '../../server/clover.ts'
import { mailSettings } from '../../server/kitchen.ts'

export const config = { path: ['/api/clover', '/api/clover-webhook'] }

const day = 86_400_000

// Netlify provides a private site store across deploys. A strong read lets
// the customer see the approval immediately after the webhook writes it.
function receipts() {
  const store = getStore({ name: 'clover-orders', consistency: 'strong' })
  async function read(key) {
    const record = await store.get(key, { type: 'json' })
    return record && record.expires > Date.now() ? record.value : null
  }
  async function write(key, value, lifetime) {
    const expires = Date.now() + lifetime
    await store.setJSON(key, { expires, value }, { metadata: { expires } })
  }
  return {
    saveTicket: (ref, ticket) => write('ticket/' + ref, ticket, day),
    readTicket: (ref) => read('ticket/' + ref),
    removeTicket: (ref) => store.delete('ticket/' + ref),
    markPaid: (ref) => write('paid/' + ref, true, 7 * day),
    approved: async (ref) => (await read('paid/' + ref)) === true,
  }
}

export default async function ordering(request) {
  const url = new URL(request.url)
  const clover = settings(false)
  const mail = mailSettings()
  const available = !!clover && url.origin === clover.origin &&
    (clover.receiptOnly || (!!mail &&
      (clover.mode === 'sandbox' || !mail.from.toLowerCase().endsWith('@resend.dev'))))
  const kitchenEmail = available && !clover.receiptOnly && !!mail
  const headers = { 'Cache-Control': 'no-store' }
  if (url.pathname === '/api/clover' && request.method === 'GET') {
    return Response.json({
      available,
      sandbox: process.env.CLOVER_ENVIRONMENT !== 'production',
      kitchenEmail,
      receiptOnly: available && clover.receiptOnly,
    }, { headers })
  }
  if (url.pathname === '/api/clover-webhook') {
    // Only the signed callback can mark a session paid.
    return webhook(request, receipts())
  }
  if (url.pathname !== '/api/clover') return new Response(null, { status: 404 })
  if (!available) return Response.json({ error: 'unavailable' }, { status: 503, headers })
  return checkout(request, receipts())
}
