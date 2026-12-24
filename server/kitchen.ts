import { del, get, put } from '@vercel/blob'

export interface KitchenTicket {
  email?: string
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

// Only this non-contact subset is returned to receipt holders.
export interface Receipt {
  items: KitchenTicket['items']
  paidAt: number
  pickupAt: number
  tax: number
  total: number
  estimated: boolean
  sandbox: boolean
}

function message(
  ticket: KitchenTicket,
  receipt: Receipt,
  ref: string,
  origin: string,
  kitchen: boolean,
) {
  const number = '#' + ref.slice(0, 8).toUpperCase()
  const status = receipt.sandbox
    ? 'TEST / PRUEBA — Do not prepare / No preparar'
    : 'Paid / Pagado'
  const title = kitchen
    ? 'New paid order / Nuevo pedido pagado'
    : 'Order confirmed / Pedido confirmado'
  const subject =
    (receipt.sandbox ? '[TEST / PRUEBA] ' : '') +
    (kitchen
      ? '1 new order / 1 pedido nuevo '
      : 'Order confirmed / Pedido confirmado ') +
    number +
    ' · Red Zone Burger'
  const url = origin + '/#receipt=' + ref
  const pickup = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(receipt.pickupAt)
  const lines = receipt.items.map(({ name, spanish, unitQty, price }) => ({
    dish: spanish === name ? name : spanish + ' / ' + name,
    unitQty,
    amount: money(unitQty * price),
  }))
  const subtotal = receipt.items.reduce(
    (sum, i) => sum + i.price * i.unitQty,
    0,
  )
  const totals = [
    ['Subtotal', money(subtotal)],
    [
      receipt.estimated
        ? 'Estimated tax / Impuesto estimado'
        : 'Tax / Impuesto',
      money(receipt.tax),
    ],
    [
      receipt.estimated
        ? 'Estimated total / Total estimado'
        : 'Total paid / Total pagado',
      money(receipt.total),
    ],
  ]
  const footnote = receipt.estimated
    ? 'Check Clover for the exact charge. / Consulta Clover para ver el cobro exacto.'
    : ''
  const instructions = kitchen
    ? 'Pickup / Retiro — ' + ticket.pickup
    : 'Show this receipt at the truck. / Muestra este recibo en el camión.'
  const eta = 'Estimated pickup in 20 minutes / Retiro estimado en 20 minutos'
  const notes = kitchen ? ticket.notes : ''
  const text = [
    subject,
    status,
    eta,
    pickup,
    instructions,
    '',
    ...lines.map(
      (line) => line.unitQty + ' × ' + line.dish + ' — ' + line.amount,
    ),
    '',
    ...totals.map(([label, value]) => label + ' — ' + value),
    footnote,
    ...(notes ? ['Order notes / Notas del pedido', notes] : []),
    'View receipt / Ver recibo (7 days / 7 días)',
    url,
    'Red Zone Burger · (945) 340-5040',
  ].join('\n')
  const html = `<div style="max-width:560px;margin:auto;font:16px/1.45 Arial,sans-serif;color:#251510">
    <div style="background:#201413;color:white;padding:20px;border-top:6px solid #d72017">
      <b style="color:#ffcb44">RED ZONE BURGER · ${status}</b>
      <div style="margin-top:12px;font-size:20px">${title}</div>
      <strong style="font-size:32px">${number}</strong>
    </div>
    <div style="padding:20px;background:#fff8ed">
      <div style="font-size:14px">${eta}</div>
      <b style="font-size:24px">${pickup}</b>
      <p style="overflow-wrap:anywhere">${escapeHtml(instructions)}</p>
      <table cellpadding="0" cellspacing="0" style="width:100%;margin:16px 0;border-collapse:collapse">
        ${lines
          .map(
            (line) => `<tr style="border-bottom:1px solid #dfc9b3">
          <td style="padding:10px 8px 10px 0"><b style="color:#ae1b10">${line.unitQty} ×</b> ${escapeHtml(line.dish)}</td>
          <td align="right">${line.amount}</td></tr>`,
          )
          .join('')}
        ${totals.map(([label, value]) => `<tr><td style="padding-top:10px">${label}</td><td align="right" style="padding-top:10px"><b>${value}</b></td></tr>`).join('')}
      </table>
      ${footnote ? `<p style="font-size:14px">${footnote}</p>` : ''}
      ${notes ? `<div style="background:#ffe3ad;padding:14px;overflow-wrap:anywhere"><b>Order notes / Notas del pedido</b><br>${escapeHtml(notes).replaceAll('\n', '<br>')}</div>` : ''}
      <p><a href="${escapeHtml(url)}" style="display:inline-block;background:#b51c11;color:#fff;padding:13px 20px;border-radius:24px;font-weight:bold;text-decoration:none">View receipt / Ver recibo</a></p>
      <small>Link valid for 7 days / Enlace válido por 7 días<br>Red Zone Burger · (945) 340-5040</small>
    </div>
  </div>`
  return { subject, html, text }
}

async function deliver(key: string, id: string, body: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        'Idempotency-Key': id,
      },
      body,
    }).catch(() => null)
    if (response?.ok && (await response.json()).id) return
    if (response && response.status < 500 && response.status !== 429) break
    if (!attempt) await new Promise((resolve) => setTimeout(resolve, 600))
  }
  throw new Error('Order email failed')
}

export async function sendReceipts(
  ref: string,
  receipt: Receipt,
  ticket: KitchenTicket,
  origin: string,
  store: typeof tickets,
) {
  const settings = mailSettings()
  if (!settings) throw new Error('Missing email configuration')
  // Send separately. A customer delivery failure must not stop kitchen delivery.
  // No customer mail for sandbox sessions or tickets created before this change.
  const send = (to: string, kitchen: boolean) =>
    deliver(
      settings.key,
      (kitchen ? 'kitchen/' : 'customer/') + ref,
      JSON.stringify({
        from: 'Red Zone Burger <' + settings.from + '>',
        to: [to],
        ...message(ticket, receipt, ref, origin, kitchen),
      }),
    )
  const deliveries = [send(settings.to, true)]
  if (!receipt.sandbox && ticket.email)
    deliveries.push(send(ticket.email, false))
  const results = await Promise.allSettled(deliveries)
  if (results.some((result) => result.status === 'rejected')) {
    throw new Error('Order email failed')
  }
  await store.removeTicket(ref)
}
