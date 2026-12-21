import { createHmac, timingSafeEqual } from 'node:crypto'
import { get, put } from '@vercel/blob'
import { getDish, menu } from '../src/menu.js'
import {
  mailSettings,
  notifyKitchen,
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
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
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
    redirectUrls: config.receiptOnly ? undefined : {
      success: redirect('return'),
      failure: redirect('failed'),
      cancel: redirect('cancelled'),
    },
  }
  return { body, ticket }
}

// Keep a single anonymous marker per approved session. Browser redirects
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
  async approved(ref: string) {
    const result = await get(path(ref), { access: 'private', useCache: false })
    if (!result) return false
    await result.stream?.cancel()
    return true
  },
  async markPaid(ref: string) {
    await put(path(ref), 'approved', {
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
      return reply({ paid: await store.approved(input.ref) })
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

export async function webhook(request: Request, store = receipts) {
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
    event = JSON.parse(raw.toString())
  } catch {
    return invalid()
  }
  if (event?.merchantId !== config.merchant) return reply({}, 403)
  if (event.type !== 'PAYMENT' || event.status !== 'APPROVED')
    return reply({ received: true })
  const session =
    typeof event.data === 'string' ? event.data : event.data?.checkoutSessionId
  if (!shortText(session, 128)) return invalid()
  const ref = reference(config, session)
  try {
    await store.markPaid(ref)
  } catch {
    return unavailable()
  }
  try {
    await notifyKitchen(ref, config.mode === 'sandbox', store)
    return reply({ received: true })
  } catch {
    // Keep the payment confirmed and the ticket available for another delivery.
    console.error('Kitchen notification failed for order', ref.slice(0, 8))
    return unavailable()
  }
}
