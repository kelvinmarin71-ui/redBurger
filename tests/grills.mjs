import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({
  preview: { port: 4189, host: '127.0.0.1', strictPort: true },
})
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
})
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await p.goto(base + '#menu')
  await p.getByRole('button', { name: 'English', exact: true }).click()
  const tab = p.locator('.categories button').nth(1)
  assert.equal((await tab.textContent()).trim(), 'Grills')
  await tab.click()
  assert.equal(new URL(p.url()).hash, '#menu/grills')
  const plates = p.locator('.items article:visible')
  assert.deepEqual(await plates.locator('.plate-name').allTextContents(), [
    '2 Pinchos Mixtos',
    'Parrilla Personal',
    'Parrilla Para Dos',
    'Parrilla Familiar',
  ])
  assert.deepEqual(await plates.locator('strong').allTextContents(), [
    '$15.00',
    '$22.00',
    '$40.00',
    '$80.00',
  ])
  await p.reload()
  await p.evaluate(() => document.fonts.ready)
  assert.equal(await tab.getAttribute('aria-pressed'), 'true')
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1024, 768],
    [844, 390],
    [768, 1024],
    [390, 844],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(100)
    const box = await p
      .locator('.items')
      .evaluate((el) => [
        el.clientWidth,
        el.scrollWidth,
        el.clientHeight,
        el.scrollHeight,
      ])
    if (width === 1440 || width === 390)
      await p.screenshot({
        path:
          width === 1440 ? 'previews/grills.png' : 'previews/grills-mobile.png',
      })
    assert(box[1] <= box[0] + 1, 'Horizontal overflow at ' + width)
    if (width >= 1024)
      assert(box[3] <= box[2] + 1, 'Unexpected vertical scroll at ' + width)
  }
  await plates.last().locator('[data-step="1"]').click()
  await plates.last().locator('.add').click()
  await p.locator('#cart').click()
  assert.equal(await p.locator('.summary strong').innerText(), '$160.00')
  await p.locator('#close').click()
  await p.locator('.all-dishes').click()
  assert.equal(await plates.count(), 18)
  assert.deepEqual(errors, [])
  console.log(
    'Grills passed for 7 screen sizes, dish names, prices, direct link, cart and menu return.',
  )
} finally {
  await browser.close()
  server.httpServer.close()
}
