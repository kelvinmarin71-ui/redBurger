import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({
  preview: { port: 4191, host: '127.0.0.1', strictPort: true },
})
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.url())
  })
  await page.goto(server.resolvedUrls.local[0] + '#order')
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.evaluate(() => document.fonts.ready)
  const chef = page.locator('.order-chef')
  assert.equal(
    await page.locator('#order-poses').getAttribute('href'),
    '/assets/order-flip.jpg',
  )
  assert.equal(
    await page.locator('#home [href="/assets/order-flip.jpg"]').count(),
    0,
  )
  // Check the rendered poses, since an SVG definition can animate while
  // its visible instances remain frozen.
  const poses = new Set()
  async function frame(ms) {
    await chef.evaluate((el, time) => {
      for (const animation of el.getAnimations({ subtree: true })) {
        animation.pause()
        animation.currentTime = time
      }
    }, ms)
    return (await chef.screenshot()).toString('base64')
  }
  for (const ms of [0, 550, 740, 860, 1000, 1310]) poses.add(await frame(ms))
  assert.equal(poses.size, 6)
  assert.equal(await frame(1650), poses.values().next().value)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(
    await chef.evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await frame(860)
  const total = page.locator('.summary strong')
  assert.equal(await total.innerText(), '$0.00')
  assert(await page.locator('#browse').isVisible())
  assert(await page.locator('#checkout').isHidden())
  await page.screenshot({ path: 'previews/order-empty.png' })
  await page.click('[data-add="burger"]')
  assert.equal(await total.innerText(), '$18.00')
  await page.click('#order .more')
  await page.click('[data-group="3"]')
  await page.click('[data-id="fries"] [data-step="1"]')
  await page.click('[data-id="fries"] .add')
  await page.click('[data-group="5"]')
  await page.click('[data-id="chicken"] .add')
  await page.click('#cart')
  assert.equal(await total.innerText(), '$65.00')
  await page.click('#close')
  await page.waitForURL('**/#menu/extras')
  await page.click('#cart')
  await page.reload()
  await page.evaluate(() => document.fonts.ready)
  await frame(860)
  assert.equal(await page.locator('#cart b').innerText(), '4')
  assert.equal(await total.innerText(), '$65.00')
  await page.screenshot({ path: 'previews/order.png' })
  const note = 'Please pack separately. <b>Thank you!</b>'
  await page.fill('#notes', note)
  await page.click('#checkout')
  assert.equal(await page.locator('#review-note').innerText(), note)
  assert.equal(await page.locator('#review-note b').count(), 0)
  assert.equal(await page.locator('#ticket strong').innerText(), '$65.00')
  await page.keyboard.press('Escape')
  await page.locator('#review').waitFor({ state: 'hidden' })
  await page.click('[data-item="fries"] .remove')
  assert.equal(await total.innerText(), '$23.00')
  await page.click('[data-item="chicken"] [data-step="-1"]')
  assert.equal(await total.innerText(), '$18.00')
  await page.fill('#notes', '')
  await page.locator('#notes').blur()
  for (const [width, height] of [
    [1024, 768],
    [912, 740],
    [844, 390],
    [768, 1024],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('#order').evaluate((el) => (el.scrollTop = 0))
    await page.waitForTimeout(80)
    const fits = await page.evaluate(() => {
      const order = document.querySelector('#order')
      const chef = [...order.querySelectorAll('.order-chef')]
        .find((el) => el.getClientRects().length)
        .getBoundingClientRect()
      return (
        order.scrollWidth <= order.clientWidth + 1 &&
        chef.width > 0 &&
        Math.abs(chef.width - chef.height) <= 1 &&
        [...order.querySelectorAll('button, a, textarea')].every((el) => {
          const r = el.getBoundingClientRect()
          return r.left >= 0 && r.right <= innerWidth + 1
        })
      )
    })
    assert(fits, 'Order overflow or chef image missing at ' + width)
    if (width === 390)
      await page.screenshot({ path: 'previews/order-mobile.png' })
  }
  await page.mouse.move(130, 270)
  await page.mouse.wheel(0, 400)
  await page.waitForFunction(
    () => document.querySelector('#order').scrollTop > 0,
  )
  assert.equal(new URL(page.url()).hash, '#order')
  await page.click('.line .remove')
  assert(await page.locator('#empty-order').isVisible())
  assert.equal(await total.innerText(), '$0.00')
  await page.click('#browse')
  await page.locator('#menu:not([inert])').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Order passed for empty and populated carts, reload, quantity updates, removal, notes, review, menu return and responsive sizing.',
  )
} finally {
  await browser.close()
  server.httpServer.close()
}
