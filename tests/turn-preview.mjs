import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const server = await preview({
  preview: { host: '127.0.0.1', port: 4187, strictPort: true },
})
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
})
const frames = await mkdtemp(join(tmpdir(), 'truck-turn-'))
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.addInitScript(() => localStorage.setItem('rz-language', 'en'))
  await page.clock.install({ time: new Date(0) })
  await page.clock.pauseAt(new Date(1000))
  await page.goto(server.resolvedUrls.local[0] + '#home')
  await page.evaluate(() => document.fonts.ready)
  await page.clock.runFor(100)
  for (let i = 0; i < 150; i++) {
    if (i === 21) await page.locator('#home .actions a').click()
    await page.clock.runFor(
      Math.round(((i + 1) * 1000) / 30) - Math.round((i * 1000) / 30),
    )
    if (i === 50) {
      assert(await page.locator('.turntable.turning').isVisible())
      await page.screenshot({ path: 'previews/turn.png' })
    }
    if (i === 85) {
      assert(await page.locator('#menu:not([inert])').isVisible())
      await page.screenshot({ path: 'previews/menu.png' })
    }
    await page.screenshot({ path: join(frames, i + '.jpg'), quality: 96 })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.runFor(200)
  await page.screenshot({ path: 'previews/menu-mobile.png' })
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    '30',
    '-i',
    join(frames, '%d.jpg'),
    '-c:v',
    'libx264',
    '-crf',
    '16',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    'previews/Truck-Turn.mp4',
  ])
} finally {
  await browser.close()
  server.httpServer.close()
  await rm(frames, { recursive: true, force: true })
}
