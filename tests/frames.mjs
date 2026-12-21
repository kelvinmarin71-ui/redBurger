import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const server = await preview({
  preview: { host: '127.0.0.1', port: 4186, strictPort: true },
})
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
})
const target = await mkdtemp(join(tmpdir(), 'red-zone-'))
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.addInitScript(() => localStorage.setItem('rz-language', 'en'))
  await page.clock.install({ time: new Date(0) })
  await page.clock.pauseAt(new Date(1000))
  await page.goto(base)
  await page.evaluate(() => document.fonts.ready)
  const snapshots = [340, 820, 1900, 2500, 3200, 3840, 4200, 4660, 5500]
  const frames = process.argv.includes('--video')
    ? Array.from({ length: 201 }, (_, i) => Math.round((i * 1000) / 30))
    : []
  let now = 0
  for (const ms of [...new Set([...snapshots, ...frames])].sort(
    (a, b) => a - b,
  )) {
    await page.clock.runFor(ms - now)
    now = ms
    if (snapshots.includes(ms))
      await page.screenshot({ path: 'previews/' + ms + '.png' })
    if (frames.includes(ms))
      await page.screenshot({
        path: join(target, frames.indexOf(ms) + '.jpg'),
        quality: 96,
      })
  }
  assert(!(await page.locator('#skip').isVisible()))
  await page.clock.resume()
  await page.click('[data-dish=burger]')
  await page.waitForTimeout(600)
  await page.screenshot({ path: 'previews/serving.png' })
  await page.click('nav a[href="#menu"]')
  await page.locator('#menu:not([inert])').waitFor()
  await page.screenshot({ path: 'previews/menu.png' })
  await page.click('nav a[href="#home"]')
  await page.locator('#home:not([inert])').waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  await page.screenshot({ path: 'previews/mobile.png' })
  await page.click('[data-dish=burger]')
  await page.waitForTimeout(350)
  await page.screenshot({ path: 'previews/hero-mobile.png' })
  if (frames.length)
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-framerate',
      '30',
      '-i',
      join(target, '%d.jpg'),
      '-c:v',
      'libx264',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      'previews/Red-Zone-Burger.mp4',
    ])
} finally {
  await browser.close()
  server.httpServer.close()
  await rm(target, { recursive: true, force: true })
}
