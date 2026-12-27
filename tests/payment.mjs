import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { mock } from 'node:test'
import { preview, runnerImport } from 'vite'
import { chromium } from 'playwright'

const {
  module: { checkout, webhook },
} = await runnerImport('./server/clover.ts')
delete process.env.CLOVER_RECEIPT_PICKUP
const origin = 'https://food.example'
const merchant = 'TESTMERCHANT'
const secret = 'test-only'
const session = '83dc3a05-a38a-406e-a983-dcdc9cfac4fe'
const href = 'https://checkout.clover.com/test'
const markers = new Map()
const pending = new Map()
const claimed = new Set()
const store = {
  async claimPrint(ref) {
    if (claimed.has(ref)) return false
    claimed.add(ref)
    return true
  },
  async saveTicket(ref, ticket) {
    pending.set(ref, ticket)
  },
  async readTicket(ref) {
    return pending.get(ref)
  },
  async removeTicket(ref) {
    pending.delete(ref)
  },
  async approved(ref) {
    return markers.get(ref) ?? false
  },
  async markPaid(ref, receipt = true) {
    markers.set(ref, receipt)
  },
}
const post = (data, source = origin) =>
  checkout(
    new Request(origin + '/api/clover', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: source },
      body: JSON.stringify(data),
    }),
    store,
  )
const order = {
  items: [['burger', 2]],
  notes: 'No onion',
  accepted: true,
  firstName: 'Test',
  lastName: 'Guest',
  email: 'guest@example.com',
  subtotal: 3744,
}
const notify = (
  changes = {},
  key = secret,
  time = Math.floor(Date.now() / 1000),
) => {
  const body = JSON.stringify({
    merchantId: merchant,
    type: 'PAYMENT',
    status: 'APPROVED',
    data: session,
    ...changes,
  })
  const hash = createHmac('sha256', key)
    .update(time + '.' + body)
    .digest('hex')
  return webhook(
    new Request(origin + '/api/clover-webhook', {
      method: 'POST',
      headers: { 'clover-signature': 't=' + time + ',v1=' + hash },
      body,
    }),
    store,
  )
}
Object.assign(process.env, {
  RESEND_API_KEY: 'test-mail-key',
  RESEND_FROM_EMAIL: 'orders@food.example',
  ORDER_NOTIFICATION_EMAIL: 'kitchen@food.example',
  CLOVER_ENVIRONMENT: 'sandbox',
  CLOVER_PRIVATE_KEY: 'test-key',
  CLOVER_MERCHANT_ID: merchant,
  CLOVER_WEBHOOK_SECRET: secret,
  SITE_ORIGIN: origin,
  CLOVER_TAX_NAME: 'Local',
  CLOVER_TAX_PERCENT: '7.45',
  BLOB_READ_WRITE_TOKEN: 'test-storage',
})
delete process.env.CLOVER_TAX_ID
assert.equal((await post(order)).status, 503)
process.env.CLOVER_TAX_ID = 'tax'
assert.equal((await post(order, 'https://wrong.example')).status, 403)
for (const invalid of [
  { items: [] },
  { items: [['burger', -2]] },
  { items: [['burger', 2.1]] },
  { items: [['unknown', 2]] },
  {
    items: [
      ['burger', 1],
      ['burger', 1],
    ],
  },
  { subtotal: 1 },
  { subtotal: 3600 }, // Stale two-burger cart from before the menu price change.
  { accepted: false },
  { email: 'invalid' },
  { email: 'other,guest@example.com' },
  { notes: 'x'.repeat(301) },
])
  assert.equal((await post({ ...order, ...invalid })).status, 400)
const network = globalThis.fetch
let sent
const emails = []
const prints = []
const merchantUrl = 'https://api.clover.com/v3/merchants/' + merchant
let printStatus = 200
let lookupStatus = 200
let printOrder = 'ORDER123'
delete process.env.CLOVER_PRINT_TOKEN
let mailStatus = 200
try {
  globalThis.fetch = async (url, init) => {
    if (url === merchantUrl + '/payments/soda?expand=order') {
      return Response.json(
        {
          id: 'soda',
          amount: 225,
          result: 'SUCCESS',
          order: { id: printOrder },
        },
        { status: lookupStatus },
      )
    }
    if (url === merchantUrl + '/print_event') {
      prints.push({
        method: init.method,
        headers: init.headers,
        body: JSON.parse(init.body),
      })
      if (!printStatus) throw new Error('lost response')
      return Response.json(
        { id: 'event', state: 'CREATED' },
        { status: printStatus },
      )
    }
    if (
      url === 'https://api.clover.com/v3/merchants/TESTMERCHANT/payments/soda'
    ) {
      return Response.json({
        id: 'soda',
        amount: 225,
        taxAmount: 17,
        result: 'SUCCESS',
      })
    }
    if (url === 'https://api.resend.com/emails') {
      emails.push({ headers: init.headers, body: JSON.parse(init.body) })
      return Response.json(mailStatus === 200 ? { id: 'email-id' } : {}, {
        status: mailStatus,
      })
    }
    sent = { url, headers: init.headers, body: JSON.parse(init.body) }
    return Response.json({ href, checkoutSessionId: session })
  }
  const { ref, url } = await (await post({ ...order, price: 1 })).json()
  assert.equal(url, href)
  assert.equal(emails.length, 0)
  assert.equal(pending.size, 1)
  assert(!JSON.stringify(pending.get(ref)).includes(order.email))
  assert.equal(
    sent.url,
    'https://apisandbox.dev.clover.com/invoicingcheckoutservice/v1/checkouts',
  )
  assert.equal(sent.headers.Authorization, 'Bearer test-key')
  assert.equal(sent.headers['X-Clover-Merchant-Id'], merchant)
  assert.equal(sent.body.redirectUrls.success, origin + '/?checkout=return')
  assert.deepEqual(sent.body.shoppingCart.lineItems, [
    {
      price: 1872,
      unitQty: 2,
      name: 'Triple-Protein Grilled Burger',
      note: 'Pickup / Retiro: No onion',
      taxRates: [{ name: 'Local', rate: 745000, id: 'tax' }],
    },
  ])
  const status = async () =>
    (await (await post({ action: 'status', ref })).json()).paid
  assert.equal((await notify({}, 'wrong')).status, 401)
  assert.equal((await notify({}, secret, 1700000000)).status, 401)
  assert.equal((await notify({ merchantId: 'other' })).status, 403)
  await notify({ status: 'DECLINED' })
  await notify({ data: 'other-session' })
  const warnings = mock.method(console, 'warn', () => {})
  try {
    for (const data of [
      null,
      {},
      { note: session },
      { paymentId: session },
      { checkoutSessionId: session, sessionId: 'other-session' },
      [session, 'other-session'],
    ]) {
      assert.equal((await notify({ data, id: session })).status, 400)
    }
    assert(!JSON.stringify(warnings.mock.calls).includes(session))
  } finally {
    warnings.mock.restore()
  }
  assert.equal(await status(), false)
  assert.equal(emails.length, 0)
  assert.equal(markers.size, 0)
  await notify({ data: { checkoutSessionUuid: session } })
  await notify()
  await notify({ status: 'DECLINED' })
  assert.equal(await status(), true)
  assert.equal(markers.size, 1)
  assert.equal(emails.length, 1)
  assert.equal(pending.size, 0)
  assert.equal(emails[0].headers.Authorization, 'Bearer test-mail-key')
  assert.equal(emails[0].headers['Idempotency-Key'], 'kitchen/' + ref)
  assert.deepEqual(emails[0].body.to, ['kitchen@food.example'])
  assert.match(emails[0].body.subject, /TEST/)
  assert.match(
    emails[0].body.text,
    /2 × Hamburguesa parrillera triple .*\$37\.44/,
  )
  assert.match(emails[0].body.text, /Test Guest/)
  assert.match(emails[0].body.text, /No onion/)
  assert(!JSON.stringify(emails[0].body).includes(order.email))
  assert.equal(prints.length, 0)
  assert.equal(claimed.size, 0)

  // First check the receipt-only storage adapter without a printer.
  const claimPrint = store.claimPrint
  delete store.claimPrint
  process.env.CLOVER_ENVIRONMENT = 'production'
  const next = await (
    await post({
      ...order,
      language: 'es',
      notes: '<b>Sin cebolla</b>',
      items: [
        ['hotdog', 1],
        ['burger', 2],
        ['sprite', 1],
        ['nestea-durazno', 2],
      ],
      subtotal: 5616,
      to: 'wrong@example.com',
    })
  ).json()
  assert.equal(emails.length, 1)
  assert.deepEqual(
    sent.body.shoppingCart.lineItems
      .slice(2)
      .map(({ name, price, unitQty }) => [name, price, unitQty]),
    [
      ['Sprite', 208, 1],
      ['Nestea Durazno', 312, 2],
    ],
  )
  mailStatus = 403
  const log = mock.method(console, 'error', () => {})
  try {
    assert.equal((await notify()).status, 503)
    assert.deepEqual(log.mock.calls[0].arguments, [
      'Order notification failed for order',
      next.ref.slice(0, 8),
    ])
  } finally {
    log.mock.restore()
  }
  assert.equal(
    (await (await post({ action: 'status', ref: next.ref })).json()).paid,
    true,
  )
  assert(pending.has(next.ref))
  mailStatus = 200
  assert.equal((await notify()).status, 200)
  assert.equal(emails.length, 5)
  assert.deepEqual(emails[1], emails[3])
  assert.deepEqual(emails[2], emails[4])
  assert.deepEqual(emails[4].body.to, [order.email])
  assert.equal(emails[4].headers['Idempotency-Key'], 'customer/' + next.ref)
  assert.match(emails[4].body.subject, /Order confirmed/)
  assert.match(emails[4].body.html, /20 minutes/)
  assert.match(emails[4].body.text, /Estimated total/)
  assert(!emails[4].body.text.includes('Sin cebolla'))
  assert.match(emails[3].body.subject, /1 new order/)
  for (const mail of emails.slice(3)) {
    assert(mail.body.html.includes(origin + '/#receipt=' + next.ref))
    assert(mail.body.text.includes('#' + next.ref.slice(0, 8).toUpperCase()))
  }
  const saved = await (await post({ action: 'status', ref: next.ref })).json()
  assert.equal(saved.receipt.pickupAt - saved.receipt.paidAt, 1200000)
  assert(!JSON.stringify(saved).includes(order.email))
  assert(!JSON.stringify(saved).includes('Guest'))
  assert(!JSON.stringify(saved).includes('cebolla'))
  assert.deepEqual(emails[3].body.to, ['kitchen@food.example'])
  assert.doesNotMatch(emails[3].body.subject, /TEST/)
  assert.match(emails[3].body.html, /&lt;b&gt;Sin cebolla&lt;\/b&gt;/)
  assert.match(emails[3].body.text, /1 × Perro Parrillero/)
  assert.match(emails[3].body.text, /2 × Nestea Durazno .*\$6\.24/)
  assert.match(emails[3].body.text, /\$56\.16/)
  assert.equal(pending.size, 0)
  for (const data of [
    { checkoutSessionId: session },
    { checkout_session_id: session },
    { checkoutSession: { id: session } },
    [{ sessionId: session }],
    JSON.stringify({ checkoutSessionUUID: session }),
  ]) {
    markers.clear()
    const before = emails.length
    const drink = await (
      await post({
        ...order,
        items: [['coca-cola', 1]],
        subtotal: 208,
      })
    ).json()
    assert(pending.has(drink.ref))
    assert.equal((await notify({ data, status: 'DECLINED' })).status, 200)
    assert.equal(emails.length, before)
    assert.equal((await notify({ data, id: 'soda' })).status, 200)
    assert(markers.has(drink.ref))
    assert.equal((await notify({ data, id: 'soda' })).status, 200)
    assert.equal(emails.length, before + 2)
    assert.equal(markers.get(drink.ref).total, 225)
    assert.equal(markers.get(drink.ref).estimated, false)
    for (const mail of emails.slice(before)) {
      assert.match(mail.body.text, /Total paid .*\$2\.25/)
      assert.match(mail.body.text, /Tax .*\$0\.17/)
    }
    assert.match(emails.at(-1).body.text, /1 × Coca-Cola .*\$2\.08/)
  }
  assert.equal(prints.length, 0)
  store.claimPrint = claimPrint
  const buyDrink = async () => {
    markers.clear()
    claimed.clear()
    return (
      await post({ ...order, items: [['coca-cola', 1]], subtotal: 208 })
    ).json()
  }
  const paid = { id: 'soda' }
  const drink = await buyDrink()
  await notify(paid, 'wrong')
  await notify({ ...paid, status: 'DECLINED' })
  await notify({ ...paid, data: 'other-session' })
  await post({ action: 'status', ref: drink.ref })
  assert.equal(prints.length, 0)
  const printerErrors = mock.method(console, 'error', () => {})
  try {
    // Mail retries and concurrent confirmations must never create extra tickets.
    mailStatus = 403
    await Promise.all([notify(paid), notify(paid)])
    assert.equal(prints.length, 1)
    assert.equal(prints[0].method, 'POST')
    assert.deepEqual(prints[0].body, { orderRef: { id: printOrder } })
    assert.equal(prints[0].headers.Authorization, 'Bearer test-key')
    mailStatus = 200
    await notify(paid)
    await notify(paid)
    assert.equal(prints.length, 1)
    assert(!pending.has(drink.ref))
    assert(!JSON.stringify(markers.get(drink.ref)).includes(printOrder))
    process.env.CLOVER_PRINT_TOKEN = 'print-only-test'
    for (const failure of ['permission', 'invalid', 'rejected', 'timeout']) {
      const before = emails.length
      const jobs = prints.length
      const { ref } = await buyDrink()
      lookupStatus = failure === 'permission' ? 403 : 200
      printOrder = failure === 'invalid' ? '../invalid' : 'ORDER123'
      printStatus = failure === 'timeout' ? 0 : 403
      assert.equal((await notify(paid)).status, 200)
      await notify(paid)
      assert.equal(emails.length, before + 2)
      assert.equal(markers.get(ref).total, 225)
      assert.equal(
        prints.length,
        jobs + Number(['rejected', 'timeout'].includes(failure)),
      )
    }
    assert.equal(prints.at(-1).headers.Authorization, 'Bearer print-only-test')
    assert(
      !JSON.stringify(printerErrors.mock.calls).includes('print-only-test'),
    )
  } finally {
    delete process.env.CLOVER_PRINT_TOKEN
    printerErrors.mock.restore()
  }
  delete process.env.RESEND_API_KEY
  assert.equal((await post(order)).status, 200)
  assert.equal(pending.size, 0)
  delete process.env.CLOVER_WEBHOOK_SECRET
  assert.equal((await post(order)).status, 503)
  process.env.CLOVER_RECEIPT_PICKUP = 'true'
  process.env.RESEND_API_KEY = 'test-mail-key'
  const manual = { ...order, receiptOnly: true }
  const count = emails.length
  assert.equal((await post(order)).status, 400)
  assert.equal((await post({ ...manual, subtotal: 1 })).status, 400)
  assert.deepEqual(await (await post(manual)).json(), {
    url: href,
    receiptOnly: true,
  })
  assert.equal(sent.body.redirectUrls, undefined)
  assert.equal(sent.body.shoppingCart.lineItems[0].taxRates[0].id, 'tax')
  assert.equal(sent.body.shoppingCart.lineItems[0].unitQty, 2)
  assert.equal(sent.body.shoppingCart.lineItems[0].price, 1872)
  assert.equal((await notify()).status, 503)
  assert.equal(await status(), false)
  assert.equal(pending.size, 0)
  assert.equal(emails.length, count)
  delete process.env.CLOVER_TAX_ID
  assert.equal((await post(manual)).status, 503)
  process.env.CLOVER_TAX_ID = 'tax'
  delete process.env.CLOVER_RECEIPT_PICKUP
  process.env.CLOVER_WEBHOOK_SECRET = secret
  delete process.env.RESEND_API_KEY
  globalThis.fetch = async () =>
    Response.json({ href: 'https://wrong.example', checkoutSessionId: session })
  assert.equal((await post(order)).status, 503)
} finally {
  globalThis.fetch = network
}

const server = await preview({
  preview: { port: 4193, host: '127.0.0.1', strictPort: true },
})
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
})
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } })
  page.setDefaultTimeout(4500)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base + '#order')
  await page.click('[data-language="es"]')
  await page.click('[data-add="burger"]')
  await page.fill('#notes', 'Sin cebolla')
  await page.click('#checkout')
  await page.getByText(/El pago en línea no está disponible/).waitFor()
  assert(await page.isHidden('#kitchen-email'))
  assert.match(
    await page.locator('.payment-policy').innerText(),
    /No se hacen reembolsos/,
  )
  assert(
    await page
      .locator('#review')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  )
  await page.check('#accept-policy')
  assert(await page.isDisabled('#pay'))
  await page.click('#edit-order')
  let submitted = [],
    paid = false,
    attempts = 0
  await page.route('**/api/clover', async (route) => {
    const data = route.request().postDataJSON()
    if (!data)
      return route.fulfill({
        json: { available: true, sandbox: true, kitchenEmail: true },
      })
    if (data.action === 'status') {
      attempts++
      return route.fulfill({
        json: {
          paid,
          receipt: paid
            ? {
                paidAt: Date.now(),
                pickupAt: Date.now() + 1200000,
                sandbox: true,
                tax: 154,
                total: 2026,
                estimated: false,
                items: [
                  {
                    name: 'Burger',
                    spanish: 'Hamburguesa',
                    unitQty: 1,
                    price: 1872,
                  },
                ],
              }
            : undefined,
        },
      })
    }
    submitted.push(data)
    await new Promise((r) => setTimeout(r, 100))
    await route.fulfill({ json: { url: href, ref: 'a'.repeat(64) } })
  })
  await page.route(href, (route) =>
    route.fulfill({ contentType: 'text/html', body: 'Mock checkout' }),
  )
  await page.click('#checkout')
  await page.locator('#kitchen-email').waitFor()
  assert.match(await page.locator('#kitchen-email').innerText(), /a la cocina/)
  await page.click('#edit-order')
  await page.click('#language-switch')
  async function pay() {
    await page.click('#checkout')
    await page.getByText(/Test mode/).waitFor()
    assert.match(
      await page.locator('#kitchen-email').innerText(),
      /to the kitchen/,
    )
    assert.match(
      await page.locator('.payment-policy').innerText(),
      /No refunds after payment/,
    )
    assert(await page.isDisabled('#pay'))
    await page.fill('[name="firstName"]', 'Test')
    await page.fill('[name="lastName"]', 'Guest')
    await page.fill('[name="email"]', 'guest@example.com')
    await page.check('#accept-policy')
    await page.locator('#pay').evaluate((el) => {
      el.click()
      el.click()
    })
    await page.waitForURL(href)
  }
  await pay()
  assert.equal(submitted.length, 1)
  assert.equal(submitted[0].subtotal, 1872)
  assert.equal(submitted[0].notes, 'Sin cebolla')
  assert.equal(submitted[0].accepted, true)
  await page.goto(base + '?checkout=cancelled')
  assert.equal(await page.locator('#notes').inputValue(), 'Sin cebolla')
  assert.equal(await page.locator('.summary strong').innerText(), '$18.72')
  await pay()
  await page.goto(base + '?checkout=return')
  await page.getByText(/Checking payment/).waitFor()
  assert.equal(await page.locator('.summary strong').innerText(), '$18.72')
  assert(await page.isDisabled('#checkout'))
  await page.getByText(/Do not pay again/).waitFor({ timeout: 22000 })
  assert(await page.isDisabled('#checkout'))
  assert.equal(
    await page.locator('#checkout').innerText(),
    'Awaiting confirmation',
  )
  assert.equal(submitted.length, 2)
  paid = true
  await page.click('#refresh-payment')
  await page.getByText(/Test payment confirmed/).waitFor()
  assert(attempts > 0)
  const receipt = page.locator('#paid-receipt')
  assert.match(await receipt.innerText(), /20 min/)
  assert.match(await receipt.innerText(), /\$20\.26/)
  assert.match(await receipt.innerText(), /#AAAAAAAA/)
  assert(await page.isHidden('.basket'))
  assert(await receipt.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await page.goto('about:blank')
  await page.goto(base + '#receipt=' + 'a'.repeat(64))
  await receipt.waitFor()
  await page.click('#language-switch')
  assert.match(await receipt.innerText(), /Total pagado/)
  await page.click('#language-switch')
  await page.emulateMedia({ media: 'print' })
  assert(await page.isVisible('#paid-receipt'))
  assert(await page.isHidden('#paid-receipt button'))
  await page.emulateMedia({ media: 'screen' })
  assert.equal(await page.locator('.summary strong').innerText(), '$0.00')
  await page.click('#order .more')
  await page.goto(base + '?checkout=cancelled')
  await page.click('[data-add="burger"]')
  await page.goto(base + '?checkout=return')
  assert.equal(await page.locator('.summary strong').innerText(), '$18.72')
  assert.match(
    await page.locator('#payment-result').innerText(),
    /Check your Clover receipt/,
  )
  assert.deepEqual(errors, [])
  console.log(
    'Clover mock checkout, taxes, signed approvals, Resend kitchen notifications, recovery, bilingual disclosure, cancellation and payment return passed.',
  )
} finally {
  await browser.close()
  server.httpServer.close()
}
