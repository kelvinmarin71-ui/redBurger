import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({
  preview: { port: 4192, host: '127.0.0.1', strictPort: true },
})
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
})
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 620 } })
  await page.goto(base)
  const picker = page.locator('#language-picker')
  assert(await picker.isVisible())
  await page.keyboard.press('PageDown')
  await page.keyboard.press('Escape')
  assert(await picker.isVisible())
  assert(await page.locator('#skip').isHidden())
  assert.equal(new URL(page.url()).hash, '')
  await picker.getByRole('button', { name: 'Español' }).click()
  assert.equal(await page.locator('html').getAttribute('lang'), 'es')
  await page.getByRole('button', { name: 'Saltar introducción' }).click()
  const toggle = page.locator('#language-switch')
  const title = page.locator('.message em')
  assert.equal(await title.textContent(), 'El senor de las hamburgesas')
  await toggle.click()
  assert.equal(await title.textContent(), 'El senor de las hamburgesas')
  await toggle.click()
  for (const action of await page.locator('#home .actions > *').all()) {
    const box = await action.boundingBox()
    assert(box && box.x >= 0 && box.x + box.width <= 320)
  }
  await page.locator('[data-dish="burger"]').click()
  assert.match(await page.locator('.message').innerText(), /¡Buena elección!/)
  await page.getByRole('button', { name: 'Pedir este plato' }).click()
  assert.match(await page.locator('#order-title').innerText(), /Mi pedido/)
  assert.equal(await page.locator('.summary strong').innerText(), '$18.00')
  await page.locator('#notes').fill('Sin cebolla')
  await toggle.click()
  assert.equal(await page.locator('#order-title').innerText(), 'My Order')
  assert.equal(await page.locator('#notes').inputValue(), 'Sin cebolla')
  assert.equal(await page.locator('.summary strong').innerText(), '$18.00')
  await toggle.click()
  await page.getByRole('button', { name: 'Continuar al pago' }).click()
  assert.match(
    await page.locator('#review').innerText(),
    /Subtotal antes de impuestos/,
  )
  assert.equal(await page.locator('#review-note').innerText(), 'Sin cebolla')
  await page.getByRole('button', { name: 'Volver al pedido' }).click()
  await page.reload()
  assert(await picker.isHidden())
  assert.equal(await page.locator('#order-title').innerText(), 'Mi pedido')
  await page.getByRole('link', { name: 'Añadir platos' }).click()
  await page
    .getByRole('button', { name: 'Perros calientes', exact: true })
    .click()
  assert.match(
    await page.locator('[data-id="duo"] .dish-description').innerText(),
    /Dos perros calientes/,
  )
  await toggle.click()
  assert.equal(new URL(page.url()).hash, '#menu/hot-dogs')
  assert.match(
    await page.locator('[data-id="duo"] .dish-description').innerText(),
    /Two sausage hot dogs/,
  )

  const direct = await browser.newPage({ reducedMotion: 'reduce' })
  await direct.goto(base + '#menu/grills')
  await direct.getByRole('button', { name: 'Español' }).click()
  assert.equal(new URL(direct.url()).hash, '#menu/grills')
  assert(await direct.locator('#skip').isHidden())
  assert.match(await direct.locator('.grill-details').innerText(), /yuca frita/)
  await direct.getByRole('link', { name: 'El camión' }).click()
  const contact = direct.locator('.truck-contact')
  const address = '19090 Marsh Ln, Dallas, TX 75287'
  const directions = contact.getByRole('link', { name: /Cómo llegar/ })
  assert((await directions.innerText()).includes(address))
  assert.equal(
    new URL(await directions.getAttribute('href')).searchParams.get(
      'destination',
    ),
    address,
  )
  assert.equal(
    await contact.getByRole('link', { name: /Llámanos/ }).getAttribute('href'),
    'tel:+19453405040',
  )
  assert.equal(
    await contact
      .getByRole('link', { name: /@redzoneburger/ })
      .getAttribute('href'),
    'https://www.instagram.com/redzoneburger/',
  )
  await direct.locator('#language-switch').click()
  assert(
    await contact.getByRole('link', { name: /Get directions/ }).isVisible(),
  )
  assert(await contact.getByRole('link', { name: /Call us/ }).isVisible())
  console.log(
    'Language picker, intro, translations, saved preference, cart state and direct links passed.',
  )
} finally {
  await browser.close()
  server.httpServer.close()
}
