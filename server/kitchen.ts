import { del, get, put } from '@vercel/blob'

export interface KitchenTicket {
  pickup: string
  notes: string
  items: { name: string; spanish: string; unitQty: number; price: number }[]
}

export function mailSettings() {
  const key = process.env.RESEND_API_KEY?.trim()
  const from = process.env.RESEND_FROM_EMAIL?.trim()
  const to = process.env.ORDER_NOTIFICATION_EMAIL?.trim()
  const address = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/
  if (key && from && to && address.test(from) && address.test(to))
    return { key, from, to }
}

// Clover sends a session ID in its webhook, without the cart contents.
// Save only the details needed to prepare the order, under the same opaque ref.
const path = (ref: string) => 'clover/kitchen/' + ref + '.json'
export const tickets = {
  async saveTicket(ref: string, ticket: KitchenTicket) {
    await put(path(ref), JSON.stringify(ticket), {
      access: 'private',
      ttlDays: 1,
      addRandomSuffix: false,
      contentType: 'application/json',
    })
  },
  async readTicket(ref: string): Promise<KitchenTicket | null> {
    const result = await get(path(ref), { access: 'private', useCache: false })
    if (!result) return null
    if (result.statusCode !== 200) throw new Error('Cannot read kitchen order')
    return new Response(result.stream).json()
  },
  async removeTicket(ref: string) {
    await del(path(ref))
  },
}

const escapeHtml = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const money = (cents: number) => '$' + (cents / 100).toFixed(2)

function message(ticket: KitchenTicket, ref: string, sandbox: boolean) {
  const number = '#' + ref.slice(0, 8).toUpperCase()
  const status = sandbox
    ? 'TEST / PRUEBA — Do not prepare / No preparar'
    : 'Paid / Pagado'
  const subject =
    (sandbox ? '[TEST / PRUEBA] ' : '') +
    'Red Zone Burger · Pickup / Retiro ' +
    number
  const lines = ticket.items.map(({ name, spanish, unitQty, price }) => ({
    dish: spanish === name ? name : spanish + ' / ' + name,
    unitQty,
    amount: money(unitQty * price),
  }))
  const subtotal = money(
    ticket.items.reduce((sum, item) => sum + item.unitQty * item.price, 0),
  )
  const totalLabel = 'Subtotal before tax / Subtotal antes de impuestos'
  const text = [
    subject,
    status,
    '',
    'Pickup / Retiro — ' + ticket.pickup,
    '',
    ...lines.map(
      (line) => line.unitQty + ' × ' + line.dish + ' — ' + line.amount,
    ),
    '',
    totalLabel + ' — ' + subtotal,
    ...(ticket.notes
      ? ['', 'Order notes / Notas del pedido', ticket.notes]
      : []),
  ].join('\n')
  const html = `<div style="max-width:560px;margin:auto;font:16px/1.5 Arial,sans-serif;color:#241713">
    <div style="background:#201413;color:#fff;padding:20px;border-top:6px solid #d72017">
      <strong style="color:#ffcb44">RED ZONE BURGER · ${number}</strong>
      <div style="font-size:22px;font-weight:bold">${status}</div>
    </div>
    <div style="padding:20px;background:#fff8ed">
      Pickup / Retiro<br><strong style="font-size:24px">${escapeHtml(ticket.pickup)}</strong>
      <table cellpadding="0" cellspacing="0" style="width:100%;margin:16px 0;border-collapse:collapse">
        ${lines
          .map(
            (line) => `<tr style="border-bottom:1px solid #dfc9b3">
          <td style="padding:12px 10px 12px 0;font-size:22px;color:#ae1b10;white-space:nowrap"><b>${line.unitQty} ×</b></td>
          <td>${escapeHtml(line.dish)}</td>
          <td align="right" style="padding-left:10px">${line.amount}</td>
        </tr>`,
          )
          .join('')}
        <tr><td colspan="2" style="padding-top:12px;font-size:14px">${totalLabel}</td>
          <td align="right" style="padding-top:12px"><b>${subtotal}</b></td></tr>
      </table>
      ${ticket.notes ? `<div style="background:#ffe3ad;padding:14px;overflow-wrap:anywhere"><b>Order notes / Notas del pedido</b><br>${escapeHtml(ticket.notes).replaceAll('\n', '<br>')}</div>` : ''}
    </div>
  </div>`
  return { subject, html, text }
}

export async function notifyKitchen(
  ref: string,
  sandbox: boolean,
  store: typeof tickets,
) {
  const ticket = await store.readTicket(ref)
  // Missing for unrelated sessions, or already removed following acceptance.
  if (!ticket) return
  const settings = mailSettings()
  if (!settings) throw new Error('Missing email configuration')
  const body = JSON.stringify({
    from: 'Red Zone Burger <' + settings.from + '>',
    to: [settings.to],
    ...message(ticket, ref, sandbox),
  })
  // Use the same provider key even when the first request timed out or
  // simultaneous approved webhooks both retrieved the ticket.
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
      headers: {
        Authorization: 'Bearer ' + settings.key,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'kitchen/' + ref,
      },
      body,
    }).catch(() => null)
    if (response?.ok && (await response.json()).id) {
      await store.removeTicket(ref)
      return
    }
    if (response && response.status < 500 && response.status !== 429) break
    if (!attempt) await new Promise((resolve) => setTimeout(resolve, 600))
  }
  throw new Error('Kitchen notification failed')
}
