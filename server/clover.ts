import { createHmac, timingSafeEqual } from 'node:crypto'
import { get, put } from '@vercel/blob'
import { getDish, menu } from '../src/menu.js'
import {
  mailSettings,
  sendReceipts,
  type Receipt,
  tickets,
  type KitchenTicket,
} from './kitchen.js'

type MerchantTax = { id: string; name: string; rate: number }

export function settings(requireVercelBlob = true, matchedTax?: MerchantTax) {
  const {
    CLOVER_ENVIRONMENT: mode = 'sandbox',
    CLOVER_MERCHANT_ID: merchant,
    CLOVER_PRIVATE_KEY: key,
    CLOVER_WEBHOOK_SECRET: secret,
    SITE_ORIGIN: origin,
    CLOVER_TAX_ID: id = matchedTax?.id,
    CLOVER_TAX_NAME: name = matchedTax?.name,
    CLOVER_TAX_PERCENT: percent,
    BLOB_READ_WRITE_TOKEN: token,
  } = process.env
  // Explicit opt-in for pickup when the truck checks Clover in person.
  // Missing webhook credentials alone must never switch modes.
  const receiptOnly = process.env.CLOVER_RECEIPT_PICKUP === 'true'
  if (
    !merchant ||
    !key ||
    (!receiptOnly && (!secret || (requireVercelBlob && !token))) ||
    !origin ||
    !URL.canParse(origin) ||
    new URL(origin).origin !== origin ||
    !origin.startsWith('https://') ||
    !percent ||
    !/^\d{1,3}(\.\d{1,5})?$/.test(percent) ||
    (mode !== 'sandbox' && mode !== 'production')
  )
    return
  const rate = Math.round(Number(percent) * 100000)
  if (matchedTax && matchedTax.rate !== rate) return
  if (rate > 10000000 || (rate && (!id || !name))) return
  const api =
    mode === 'production'
      ? 'https://api.clover.com'
      : 'https://apisandbox.dev.clover.com'
  return {
    mode,
    receiptOnly,
    merchant,
    key,
    secret,
    origin,
    api,
    taxRates: rate ? [{ id, name, rate }] : undefined,
  }
}
type Config = NonNullable<ReturnType<typeof settings>>

const shortText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length <= max && !!v.trim() && !/[\r\n]/.test(v)

function checkoutBody(input: Record<string, unknown>, config: Config) {
  const { items, notes, firstName, lastName, email, accepted, subtotal } = input
  if (
    accepted !== true ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > menu.length ||
    typeof notes !== 'string' ||
    notes.length > 300 ||
    !shortText(firstName, 60) ||
    !shortText(lastName, 60) ||
    !shortText(email, 254) ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(
      email.trim(),
    )
  )
    return
  const lineItems = []
  const kitchenItems: KitchenTicket['items'] = []
  const seen = new Set()
  let cents = 0
  for (const pair of items) {
    if (!Array.isArray(pair) || pair.length !== 2) return
    const [id, unitQty] = pair
    const dish = getDish(id)
    if (
      !dish ||
      seen.has(id) ||
      !Number.isSafeInteger(unitQty) ||
      unitQty < 1 ||
      unitQty > 99
    )
      return
    seen.add(id)
    const price = Math.round(dish.price * 100)
    cents += price * unitQty
    kitchenItems.push({
      name: dish.name,
      spanish: dish.spanish,
      unitQty,
      price,
    })
    lineItems.push({
      name: input.language === 'es' ? dish.spanish : dish.name,
      unitQty,
      price,
      taxRates: config.taxRates,
      note:
        lineItems.length === 0 && notes.trim()
          ? 'Pickup / Retiro: ' + notes.trim()
          : undefined,
    })
  }
  // A tab left open during a price change must review the new price.
  if (subtotal !== cents) return
  const redirect = (state: string) => config.origin + '/?checkout=' + state
  const ticket: KitchenTicket = {
    ...(config.mode === 'production' ? { email: email.trim() } : {}),
    pickup: firstName.trim() + ' ' + lastName.trim(),
    notes: notes.trim(),
    items: kitchenItems,
  }
  const body = {
    customer: {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
    },
    shoppingCart: { lineItems },
    // Leave the customer on Clover's receipt page for in-person checks.
    redirectUrls: config.receiptOnly
      ? undefined
      : {
          success: redirect('return'),
          failure: redirect('failed'),
          cancel: redirect('cancelled'),
        },
  }
  return { body, ticket }
}

// Store a receipt without contact information per approved session. Browser redirects
// never mark an order paid, and later declines cannot overwrite an approval.
function reference(config: Config, session: string) {
  if (!config.secret) throw new Error('Missing webhook secret')
  return createHmac('sha256', config.secret)
    .update(JSON.stringify([config.mode, config.merchant, session]))
    .digest('hex')
}
const path = (ref: string) => 'clover/paid/' + ref + '.txt'
export const receipts = {
  ...tickets,
  async approved(ref: string): Promise<boolean | Receipt> {
    const result = await get(path(ref), { access: 'private', useCache: false })
    if (!result) return false
    const value = await new Response(result.stream).text()
    return value === 'approved' ? true : JSON.parse(value)
  },
  async markPaid(ref: string, receipt?: Receipt) {
    await put(path(ref), receipt ? JSON.stringify(receipt) : 'approved', {
      access: 'private',
      allowOverwrite: true,
      ttlDays: 7,
      addRandomSuffix: false,
    })
  },
}

const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'cache-control': 'no-store' },
  })
const invalid = () => reply({ error: 'invalid' }, 400)
const unavailable = () => reply({ error: 'unavailable' }, 503)

export async function checkout(
  request: Request,
  store = receipts,
  config = settings(store === receipts),
) {
  if (request.method === 'GET')
    return reply({
      available: !!config,
      sandbox: config?.mode === 'sandbox',
      kitchenEmail: !!config && !config.receiptOnly && !!mailSettings(),
      receiptOnly: config?.receiptOnly ?? false,
    })
  if (request.method !== 'POST') return reply({}, 405)
  if (!config) return unavailable()
  if (request.headers.get('origin') !== config.origin) return reply({}, 403)
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return invalid()
  const raw = await request.text()
  if (raw.length > 8192) return invalid()
  let input
  try {
    input = JSON.parse(raw)
  } catch {
    return invalid()
  }
  if (!input || typeof input !== 'object') return invalid()
  try {
    if (input.action === 'status') {
      if (config.receiptOnly) return reply({ paid: false, receiptOnly: true })
      if (typeof input.ref !== 'string' || !/^[0-9a-f]{64}$/.test(input.ref))
        return invalid()
      const paid = await store.approved(input.ref)
      return reply({
        paid: !!paid,
        receipt: typeof paid === 'object' && paid ? paid : undefined,
      })
    }
    // Require a current checkout screen that disclosed the pickup process.
    if (config.receiptOnly !== (input.receiptOnly === true)) return invalid()
    const order = checkoutBody(input, config)
    if (!order) return invalid()
    const response = await fetch(
      config.api + '/invoicingcheckoutservice/v1/checkouts',
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: {
          'X-Clover-Merchant-Id': config.merchant,
          Authorization: 'Bearer ' + config.key,
          'User-Agent': 'RedZoneBurger/1.0',
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(order.body),
      },
    )
    if (!response.ok) {
      console.error('Clover checkout HTTP status', response.status)
      return unavailable()
    }
    const { href, checkoutSessionId } = await response.json()
    const url = new URL(href)
    if (
      url.protocol !== 'https:' ||
      !url.hostname.endsWith('.clover.com') ||
      url.username ||
      url.password ||
      url.port ||
      !shortText(checkoutSessionId, 128)
    )
      return unavailable()
    if (config.receiptOnly) return reply({ url: url.href, receiptOnly: true })
    const ref = reference(config, checkoutSessionId)
    if (mailSettings()) await store.saveTicket(ref, order.ticket)
    return reply({ url: url.href, ref })
  } catch {
    return unavailable()
  }
}

// Only inspect checkout identifiers in the authenticated envelope. Never
// substitute the payment ID or search customer-controlled notes for an ID.
function checkoutSession(event: Record<string, unknown>) {
  const ids = new Set<string>()
  const field = (key: string) => key.replace(/[_-]/g, '').toLowerCase()
  function collect(
    value: unknown,
    context: 'event' | 'data' | 'session',
    depth = 0,
  ) {
    if (value == null) return
    if (depth > 4) {
      ids.add('')
      return
    }
    if (typeof value === 'string' && context !== 'event') {
      const text = value.trim()
      if (['{', '[', '"'].includes(text[0])) {
        try {
          collect(JSON.parse(text), context, depth + 1)
        } catch {
          ids.add('')
        }
      } else {
        ids.add(/^[A-Za-z0-9_-]{1,128}$/.test(text) ? text : '')
      }
      return
    }
    if (Array.isArray(value)) {
      if (value.length === 1) collect(value[0], context, depth + 1)
      else ids.add('')
      return
    }
    if (typeof value !== 'object') return
    const entries = Object.entries(value)
    for (const [key, entry] of entries) {
      const name = field(key)
      if (context === 'event' && name === 'data') {
        collect(entry, 'data', depth + 1)
      } else if (
        /^(?:hosted)?(?:checkout)?session(?:uuid|id|uid)?$/.test(name) ||
        ((context === 'session' ||
          (context === 'data' && entries.length === 1)) &&
          (name === 'id' || name === 'uuid'))
      ) {
        collect(entry, 'session', depth + 1)
      }
    }
  }
  collect(event, 'event')
  return ids.size === 1 ? [...ids][0] : undefined
}

// The signed callback proves approval. A read-only lookup can supply the
// actual cents charged, but must never delay or suppress orders on failure.
async function paidReceipt(
  config: Config,
  event: Record<string, unknown>,
  ticket: KitchenTicket,
  signedAt: number,
): Promise<Receipt> {
  const subtotal = ticket.items.reduce((sum, i) => sum + i.price * i.unitQty, 0)
  const rate = config.taxRates?.[0]?.rate || 0
  const tax = Math.round((subtotal * rate) / 10_000_000)
  const receipt: Receipt = {
    items: ticket.items,
    paidAt: signedAt,
    pickupAt: signedAt + 20 * 60_000,
    tax,
    total: subtotal + tax,
    estimated: true,
    sandbox: config.mode === 'sandbox',
  }
  if (typeof event.id !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(event.id))
    return receipt
  try {
    const response = await fetch(
      config.api +
        '/v3/merchants/' +
        encodeURIComponent(config.merchant) +
        '/payments/' +
        event.id,
      {
        headers: {
          Authorization: 'Bearer ' + config.key,
          Accept: 'application/json',
          'User-Agent': 'RedZoneBurger/1.0',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(1800),
      },
    )
    if (!response.ok) {
      console.warn('Clover receipt lookup HTTP status', response.status)
      return receipt
    }
    const payment = await response.json()
    const { amount, taxAmount, tipAmount = 0 } = payment
    if (
      payment.id === event.id &&
      payment.result === 'SUCCESS' &&
      Number.isSafeInteger(amount) &&
      Number.isSafeInteger(taxAmount) &&
      taxAmount >= 0 &&
      amount === subtotal + taxAmount &&
      !tipAmount
    ) {
      receipt.tax = taxAmount
      receipt.total = amount
      receipt.estimated = false
    }
  } catch {
    console.warn('Clover receipt lookup unavailable')
  }
  return receipt
}

type OrderStore = typeof receipts & {
  claimPrint?: (ref: string) => Promise<boolean>
}

// Keep the printer path independent of the customer receipt and both emails.
// Only Clover's payment lookup can supply an order ID, never the browser.
async function printTicket(
  config: Config,
  paymentId: unknown,
  ref: string,
  receipt: Receipt,
  claim: (ref: string) => Promise<boolean>,
) {
  const number = ref.slice(0, 8).toUpperCase()
  const base =
    config.api + '/v3/merchants/' + encodeURIComponent(config.merchant)
  const headers = {
    Authorization:
      'Bearer ' + (process.env.CLOVER_PRINT_TOKEN?.trim() || config.key),
    Accept: 'application/json',
    'User-Agent': 'RedZoneBurger/1.0',
  }
  if (typeof paymentId !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(paymentId)) {
    console.error('Clover print missing payment ID', number)
    return
  }
  const subtotal = receipt.items.reduce(
    (sum, i) => sum + i.unitQty * i.price,
    0,
  )
  // Retry a transient read while Clover finishes associating the order.
  for (let i = 0; i < 2; i++) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 500))
    const response = await fetch(
      base + '/payments/' + paymentId + '?expand=order',
      {
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(2000),
      },
    ).catch(() => null)
    if (!response?.ok) {
      const status = response?.status ?? 0
      if (!i && (!status || status === 404 || status >= 500)) continue
      console.error('Clover print lookup failed', number, status)
      return
    }
    const payment = await response.json()
    const id = payment.order?.id
    if (!id && !i) continue
    if (
      payment.id !== paymentId ||
      payment.result !== 'SUCCESS' ||
      payment.voided ||
      !Number.isSafeInteger(payment.amount) ||
      payment.amount < subtotal ||
      (!receipt.estimated && payment.amount !== receipt.total) ||
      typeof id !== 'string' ||
      !/^[a-z0-9_-]{1,64}$/i.test(id)
    ) {
      console.error('Clover print order could not be verified', number)
      return
    }
    // Reserve atomically before the only POST. A timeout can mean Clover
    // has already queued the ticket. Never automatically repeat that POST.
    if (!(await claim(ref))) return
    const result = await fetch(base + '/print_event', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderRef: { id } }),
    })
    const job = result.ok ? await result.json() : null
    if (!job?.id || job.state === 'FAILED') {
      console.error('Clover print request failed', number, result.status)
      return
    }
    console.info('Clover print request accepted', number)
    return
  }
}

export async function webhook(request: Request, store: OrderStore = receipts) {
  if (request.method !== 'POST') return reply({}, 405)
  const config = settings(store === receipts)
  if (!config || !config.secret || config.receiptOnly) return unavailable()
  const parts = request.headers.get('clover-signature')?.split(/,\s*/) ?? []
  const timestamp = parts.find((p) => p.startsWith('t='))?.slice(2)
  const signature = parts.find((p) => p.startsWith('v1='))?.slice(3)
  if (
    !timestamp ||
    !/^\d{10}(\d{3})?$/.test(timestamp) ||
    !signature ||
    !/^[a-f0-9]{64}$/i.test(signature)
  )
    return reply({}, 401)
  const time = Number(timestamp) * (timestamp.length === 10 ? 1000 : 1)
  if (Math.abs(Date.now() - time) > 300000) return reply({}, 401)
  const raw = Buffer.from(await request.arrayBuffer())
  const digest = createHmac('sha256', config.secret)
    .update(timestamp + '.')
    .update(raw)
    .digest()
  if (!timingSafeEqual(digest, Buffer.from(signature, 'hex')))
    return reply({}, 401)
  let event
  try {
    event = JSON.parse(raw.toString().replace(/^\uFEFF/, ''))
  } catch {
    console.warn('Clover signed callback was not valid JSON')
    return invalid()
  }
  if (event?.merchantId !== config.merchant) return reply({}, 403)
  if (event.type !== 'PAYMENT' || event.status !== 'APPROVED')
    return reply({ received: true })
  const session = checkoutSession(event)
  if (!session) {
    // Log structure only. Keep payment, customer and session values private.
    const shape = !event.data
      ? 'missing'
      : Array.isArray(event.data)
        ? 'array'
        : typeof event.data
    console.warn('Clover approval lacks a unique checkout session', shape)
    return invalid()
  }
  const ref = reference(config, session)
  let ticket: KitchenTicket | null
  let receipt: Receipt
  let printing: Promise<void> | undefined
  try {
    ticket = await store.readTicket(ref)
    if (!ticket) {
      if (!(await store.approved(ref))) {
        if (mailSettings()) {
          console.warn('Clover approval has no matching website ticket')
          return reply({ received: true })
        }
        await store.markPaid(ref)
      }
      return reply({ received: true })
    }
    // Reuse the original pickup time, totals and message content on retries.
    const previous = await store.approved(ref)
    if (previous && typeof previous === 'object') receipt = previous
    else {
      receipt = await paidReceipt(config, event, ticket, time)
      await store.markPaid(ref, receipt)
      if (config.mode === 'production' && store.claimPrint) {
        printing = printTicket(
          config,
          event.id,
          ref,
          receipt,
          store.claimPrint,
        ).catch(() =>
          console.error(
            'Clover print unconfirmed',
            ref.slice(0, 8).toUpperCase(),
          ),
        )
      }
    }
  } catch {
    console.error('Clover approval storage unavailable')
    return unavailable()
  }
  try {
    await sendReceipts(ref, receipt, ticket, config.origin, store)
    return reply({ received: true })
  } catch {
    console.error('Order notification failed for order', ref.slice(0, 8))
    return unavailable()
  } finally {
    await printing
  }
}
