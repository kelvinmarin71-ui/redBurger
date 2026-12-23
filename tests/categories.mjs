import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({
  preview: { port: 4190, host: '127.0.0.1', strictPort: true },
})
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
})
const cases = [
  {
    position: 3,
    tabName: 'Hot Dogs',
    slug: 'hot-dogs',
    names: ['Combo Perros Calientes', 'Perro Parrillero'],
    prices: ['$15.00', '$10.00'],
    subtotal: '$35.00',
    ingredients: [/bacon/i, /beef, chicken and chorizo/i],
  },
  {
    position: 4,
    tabName: 'Salchipapas',
    slug: 'salchipapas',
    names: ['Salchipapa Regular', 'Salchipapa Especial'],
    prices: ['$16.00', '$21.00'],
    subtotal: '$58.00',
    ingredients: [
      /^Fries with sliced sausage, lettuce, corn, bacon, grated cheese and sauces\.$/i,
      /^Fries with beef, chicken, sliced sausage, lettuce, corn, bacon, grated cheese and sauces\.$/i,
    ],
  },
  {
    position: 5,
    tabName: 'Kids',
    slug: 'kids',
    names: [
      'Tequeños (6 pz)',
      'Tenders de Pollo con Papas Fritas',
      'Pollo a la Parrilla con Papas Fritas',
    ],
    prices: ['$12.00', '$11.00', '$11.00'],
    subtotal: '$45.00',
  },
  {
    position: 6,
    tabName: 'Extras',
    slug: 'extras',
    names: ['Carne Asada', 'Pollo', 'Chorizo', 'Porción de Papas Fritas'],
    prices: ['$6.00', '$5.00', '$5.00', '$6.00'],
    subtotal: '$28.00',
  },
  {
    position: 7,
    tabName: 'Drinks',
    slug: 'drinks',
    names: ['Frescolita Grape Soda', 'Frescolita', 'Maltín Polar', 'Sprite', 'Coca-Cola', 'Nestea Lemon', 'Nestea Peach'],
    prices: ['$3.00', '$3.00', '$3.00', '$2.00', '$2.00', '$3.00', '$3.00'],
    subtotal: '$22.00',
  },
]
try {
  for (const {
    position,
    tabName,
    slug,
    names,
    prices,
    subtotal,
    ingredients,
  } of cases) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    })
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(res.url())
    })
    await page.goto(server.resolvedUrls.local[0] + '#menu')
    await page.getByRole('button', { name: 'English', exact: true }).click()
    const tab = page.locator('.categories button').nth(position - 1)
    assert.equal((await tab.textContent()).trim(), tabName)
    await tab.click()
    assert.equal(new URL(page.url()).hash, '#menu/' + slug)
    await page.reload()
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await tab.getAttribute('aria-pressed'), 'true')
    const visible = page.locator('.items article:visible')
    assert.deepEqual(
      await visible.locator(slug === 'drinks' ? 'h3' : '.plate-name').allTextContents(),
      names,
    )
    assert.deepEqual(await visible.locator('strong').allTextContents(), prices)
    for (const index of names.keys()) {
      const item = visible.nth(index)
      if (ingredients)
        assert.match(
          await item.locator('.dish-description').innerText(),
          ingredients[index],
        )
      assert(
        await item
          .locator('img')
          .evaluate(
            (img) =>
              img.complete && img.naturalWidth > 0 && img.clientHeight > 0,
          ),
      )
    }
    for (const [width, height] of [
      [1440, 900],
      [1280, 720],
      [1024, 768],
      [844, 390],
      [768, 1024],
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(120)
      const overflow = await page
        .locator('.items')
        .evaluate((el) => [
          el.scrollWidth - el.clientWidth,
          el.scrollHeight - el.clientHeight,
        ])
      if (width === 1440 || width === 390)
        await page.screenshot({
          path:
            width === 1440
              ? 'previews/' + slug + '.png'
              : 'previews/' + slug + '-mobile.png',
        })
      assert(overflow[0] < 2)
      if (
        width >= 1024 ||
        (['kids', 'extras'].includes(slug) && [768, 390].includes(width))
      )
        assert(overflow[1] < 2)
    }
    await visible.last().locator('[data-step="1"]').click()
    for (const item of await visible.all()) await item.locator('.add').click()
    await page.getByRole('button', { name: 'Grills', exact: true }).click()
    assert.equal(await visible.count(), 4)
    await tab.click()
    assert.equal(await visible.count(), names.length)
    await page.locator('#cart').click()
    assert.equal(await page.locator('.summary strong').innerText(), subtotal)
    await page.locator('#close').click()
    await page.locator('.all-dishes').click()
    assert.equal(await visible.count(), 25)
    assert.equal(await page.locator('.extras article img:visible').count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      tabName +
        ' passed for 7 viewports, names, prices, cross-tab cart and full menu.',
    )
    await page.close()
  }
} finally {
  await browser.close()
  server.httpServer.close()
}
