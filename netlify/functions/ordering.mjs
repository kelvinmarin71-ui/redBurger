import { getStore } from '@netlify/blobs'
import { checkout, webhook, settings } from '../../server/clover.ts'
import { mailSettings } from '../../server/kitchen.ts'

export const config = { path: ['/api/clover', '/api/clover-webhook'] }

const day = 86_400_000

// Hosted Checkout needs the merchant's tax ID. Never infer one from a
// percentage, create a rate, or fall back to untaxed sales on lookup failure.
let lookup
async function lookupTax(merchant, key, rate) {
  try {
    const response = await fetch(
      'https://api.clover.com/v3/merchants/' + encodeURIComponent(merchant) + '/tax_rates?limit=1000',
      {
        headers: {
          Authorization: 'Bearer ' + key,
          Accept: 'application/json',
          'User-Agent': 'RedZoneBurger/1.0',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      },
    )
    if (!response.ok) {
      console.warn('Clover tax lookup HTTP status', response.status)
      return
    }
    const { elements } = await response.json()
    if (!Array.isArray(elements) || elements.length >= 1000) return
    const matches = elements.filter(t => t?.rate === rate && !t.taxAmount &&
      !t.deleted && typeof t.id === 'string' && t.id.trim() &&
      typeof t.name === 'string' && t.name.trim())
    if (matches.length !== 1) {
      console.warn('Clover tax lookup requires a unique percentage match')
      return
    }
    const { id, name } = matches[0]
    return { id, name, rate }
  } catch {
    console.warn('Clover tax lookup unavailable')
  }
}

async function pickupSettings(origin) {
  const configured = settings(false)
  if (configured) return configured
  const env = process.env
  const merchant = env.CLOVER_MERCHANT_ID
  const key = env.CLOVER_PRIVATE_KEY
  const percent = env.CLOVER_TAX_PERCENT
  if (env.CLOVER_TAX_LOOKUP !== 'true' || env.CLOVER_ENVIRONMENT !== 'production' ||
      env.CLOVER_RECEIPT_PICKUP !== 'true' || origin !== env.SITE_ORIGIN ||
      !origin.startsWith('https://') || !merchant || !key || env.CLOVER_TAX_ID ||
      env.CLOVER_TAX_NAME || !/^\d{1,3}(\.\d{1,5})?$/.test(percent)) return
  const rate = Math.round(Number(percent) * 100000)
  if (rate <= 0 || rate > 10000000) return
  // Share a single in-flight lookup and cache failures too. Each new deploy
  // starts fresh, and explicit merchant tax settings always take precedence.
  if (!lookup || lookup.merchant !== merchant || lookup.rate !== rate ||
      lookup.expires <= Date.now()) {
    lookup = { merchant, rate, expires: Date.now() + 600_000, result: lookupTax(merchant, key, rate) }
  }
  const tax = await lookup.result
  return tax && settings(false, tax)
}

// Netlify provides a private site store across deploys. A strong read lets
// the customer see the approval immediately after the webhook writes it.
function receipts(autoPrint = false) {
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
    // Shared across concurrent webhook deliveries and production deploys.
    claimPrint: autoPrint ? async (ref) => {
      const { modified } = await store.set('print/' + ref, 'reserved', {
        onlyIfNew: true,
        metadata: { expires: Date.now() + 7 * day },
      })
      return modified === true
    } : undefined,
    saveTicket: (ref, ticket) => write('ticket/' + ref, ticket, day),
    readTicket: (ref) => read('ticket/' + ref),
    removeTicket: (ref) => store.delete('ticket/' + ref),
    markPaid: (ref, receipt = true) => write('paid/' + ref, receipt, 7 * day),
    approved: async (ref) => (await read('paid/' + ref)) || false,
  }
}

export default async function ordering(request, context) {
  const url = new URL(request.url)
  // Use the truck's default Clover printer. Disable with CLOVER_AUTO_PRINT=false.
  const autoPrint = context?.deploy?.context === 'production' &&
    process.env.CLOVER_ENVIRONMENT === 'production' &&
    process.env.CLOVER_AUTO_PRINT !== 'false'
  if (url.pathname === '/api/clover-webhook') {
    // Only the signed callback can mark a session paid.
    return webhook(request, receipts(autoPrint))
  }
  if (url.pathname !== '/api/clover') return new Response(null, { status: 404 })
  if (!['GET', 'POST'].includes(request.method)) return new Response(null, { status: 405 })
  const clover = await pickupSettings(url.origin)
  const mail = mailSettings()
  const available = !!clover && url.origin === clover.origin &&
    (clover.receiptOnly || (!!mail &&
      (clover.mode === 'sandbox' || !mail.from.toLowerCase().endsWith('@resend.dev'))))
  const kitchenEmail = available && !clover.receiptOnly && !!mail
  const headers = { 'Cache-Control': 'no-store' }
  if (request.method === 'GET') {
    return Response.json({
      available,
      sandbox: process.env.CLOVER_ENVIRONMENT !== 'production',
      kitchenEmail,
      autoPrint: kitchenEmail && autoPrint,
      receiptOnly: available && clover.receiptOnly,
    }, { headers })
  }
  if (!available) return Response.json({ error: 'unavailable' }, { status: 503, headers })
  return checkout(request, receipts(), clover)
}
