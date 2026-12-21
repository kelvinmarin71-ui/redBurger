import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({
  preview: { port: 4185, host: '127.0.0.1', strictPort: true },
})
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
})
const errors = []
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  p.setDefaultTimeout(8000)
  await p.goto(base)
  const intro = p.locator('#skip')
  assert(await p.locator('#language-picker').isVisible())
  assert(await intro.isHidden())
  await p.getByRole('button', { name: 'English', exact: true }).click()
  assert(await intro.isVisible())
  await intro.waitFor({ state: 'hidden' })
  const picks = p.locator('.pick')
  assert.equal(await picks.count(), 8)
  assert(await p.locator('.chef').isVisible())
  assert.equal(
    await p.locator('.chef .idle image').getAttribute('href'),
    '/assets/chef-original.jpg',
  )
  assert.equal(await p.locator('header').evaluate((el) => el.inert), false)
  await p.locator('header .replay').click()
  await intro.click()
  assert(!(await intro.isVisible()))
  assert.equal(
    await p
      .locator('.shutter')
      .evaluate(
        (el) =>
          el.getBoundingClientRect().bottom <=
          el.parentElement.getBoundingClientRect().top,
      ),
    true,
  )
  await p.click('#order-this')
  assert.match(await p.locator('.message').innerText(), /pick a dish/i)
  await p.keyboard.press('Enter')
  assert.equal(await picks.first().getAttribute('aria-pressed'), 'true')
  await p.evaluate(() =>
    document.querySelectorAll('.pick').forEach((btn) => btn.click()),
  )
  await p.waitForTimeout(380)
  assert.equal(await p.locator('.pick[aria-pressed=true]').count(), 1)
  assert.equal(
    await p.locator('.serve').evaluate((el) => getComputedStyle(el).opacity),
    '1',
  )
  assert(
    await p
      .locator('.serve img:first-child')
      .evaluate((img) => img.naturalWidth > 0),
  )
  assert.equal(
    await p.locator('.plate').getAttribute('src'),
    '/assets/duo.webp',
  )
  await p.click('#order-this')
  assert.equal(await p.locator('.summary strong').innerText(), '$15.00')
  await p.click('#lines [data-step="1"]')
  assert.equal(await p.locator('.summary strong').innerText(), '$30.00')
  await p.click('#checkout')
  assert.match(
    await p.locator('#review').innerText(),
    /no refunds after payment/i,
  )
  await p.keyboard.press('Escape')
  assert.equal(new URL(p.url()).hash, '#order')
  await p.click('#close')
  await p.click('#home .actions a')
  await p.waitForSelector('.turntable.turning')
  await p.waitForFunction(() =>
    document.querySelector('.turn-side').style.transform.includes('rotateY(-'),
  )
  await p.waitForSelector('.turntable.turning', { state: 'hidden' })
  const all = new Set()
  for (const category of await p.locator('.categories button').all()) {
    await category.click()
    const group = await category.getAttribute('aria-controls')
    const articles = p.locator('#' + group + ' article')
    assert.equal(await category.getAttribute('aria-pressed'), 'true')
    for (const name of await articles.locator('h3').allTextContents())
      all.add(name)
    await articles.first().locator('[data-step="1"]').click()
    await articles.first().locator('.add').click()
    assert.equal(await articles.first().locator('output').innerText(), '1')
  }
  assert.equal(all.size, 18)
  await p.goBack()
  await p.locator('#home:not([inert])').waitFor()
  assert(!(await intro.isVisible()))
  await p.click('#cart')
  assert.equal(await p.locator('.summary strong').innerText(), '$194.00')
  await p.click('#close')
  // Wheel, reverse gestures, interrupted transitions and keyboard navigation.
  await p.locator('#home:not([inert])').waitFor()
  await p.mouse.wheel(0, 180)
  await p.locator('#menu:not([inert])').waitFor()
  assert.equal(
    await p
      .locator('.items')
      .evaluate((el) => el.scrollHeight - el.clientHeight),
    0,
  )
  await p.mouse.wheel(0, -120)
  await p.locator('#home:not([inert])').waitFor()
  assert.equal(await p.locator('.pick[aria-pressed=true]').count(), 1)
  await p.keyboard.press('PageDown')
  await p.waitForSelector('.turntable.turning')
  await p.waitForTimeout(350)
  await p.click('nav a[href="#home"]')
  await p.locator('#home:not([inert])').waitFor()
  await p.click('#cart')
  await p.mouse.wheel(0, 200)
  await p.keyboard.press('Escape')
  await p.waitForURL('**/#home')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.reload()
  assert(!(await intro.isVisible()))
  assert.equal(await p.locator('#cart b').innerText(), '14')
  for (const [width, height] of [
    [1920, 1080],
    [1024, 768],
    [844, 390],
    [768, 1024],
    [390, 844],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(80)
    const within = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          'header a, #cart,#home .actions > *, .bubble,.opening',
        ),
      ].every((el) => {
        const r = el.getBoundingClientRect()
        return (
          r.left >= -1 &&
          r.right <= innerWidth + 1 &&
          r.top >= -1 &&
          r.bottom <= innerHeight + 1
        )
      }),
    )
    assert(within, 'Controls overflow at ' + width)
    if (width < height) {
      const next = p.locator('[aria-label="Next dishes"]')
      for (let i = 0; i < 3; i++) await next.click()
      await p.waitForFunction(
        () => document.querySelector('.pager button:last-child').disabled,
      )
      await picks.last().click()
      await p.locator('.picks').evaluate((el) => (el.scrollLeft = 0))
    }
    await p.click('nav a[href="#menu"]')
    await p.locator('.categories button').last().click()
    await p.locator('.add').last().click()
    await p.click('nav a[href="#home"]')
  }
  // Touchscreen swipes should leave the horizontal dish carousel independent.
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await phone.goto(base + '#home')
  await phone.getByRole('button', { name: 'English', exact: true }).click()
  await phone.locator('#skip').click()
  const client = await phone.context().newCDPSession(phone)
  async function swipe(y, dy) {
    for (let i = 0; i <= 8; i++) {
      await client.send('Input.dispatchTouchEvent', {
        type: i === 0 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x: 175, y: y + (dy * i) / 8 }],
      })
    }
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
  }
  await swipe(550, -180)
  await phone.locator('#menu:not([inert])').waitFor({ timeout: 5000 })
  await swipe(580, -220)
  await phone.waitForFunction(
    () => document.querySelector('.items').scrollTop > 0,
  )
  assert.equal(new URL(phone.url()).hash, '#menu')
  await phone.tap('[data-group="0"]')
  await phone.waitForFunction(
    () => document.querySelector('.items').scrollTop === 0,
  )
  await swipe(330, 160)
  await phone.locator('#home:not([inert])').waitFor({ timeout: 5000 })
  await phone.close()
  assert.deepEqual(errors, [])
  console.log(
    'Passed intro, skip, replay, keyboard, selection, 18 menu items, Y rotation, wheel, touch, navigation, cart, reduced motion and 6 viewport sizes.',
  )
} finally {
  await browser.close()
  server.httpServer.close()
}
