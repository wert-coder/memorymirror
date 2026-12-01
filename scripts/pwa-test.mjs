import { chromium } from 'playwright'
import { existsSync } from 'node:fs'

const base = process.env.BASE_URL || 'http://127.0.0.1:4173'

const fallbackChromium =
  '/Users/anup/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const executablePath =
  process.env.CHROME_PATH || (existsSync(fallbackChromium) ? fallbackChromium : undefined)

const browser = await chromium.launch({ executablePath })
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
})
const page = await context.newPage()

const errors = []
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))

let failures = 0
function check(condition, message) {
  if (condition) console.log('ok -', message)
  else {
    failures++
    console.error('FAIL -', message)
  }
}

try {
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: /Keep the people you love/i }).waitFor()

  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]')
    if (!link) return null
    const response = await fetch(link.href)
    return response.ok ? await response.json() : null
  })
  check(Boolean(manifest), 'manifest is linked and readable')
  check(manifest?.display === 'standalone', 'manifest launches standalone')
  check(manifest?.icons?.length >= 3, 'manifest lists any and maskable icons')

  const icons = await page.evaluate(async (entries) => {
    const results = []
    for (const entry of entries) {
      const response = await fetch(entry.src)
      results.push({
        src: entry.src,
        purpose: entry.purpose,
        ok: response.ok,
        type: response.headers.get('content-type'),
      })
    }
    return results
  }, manifest?.icons ?? [])
  for (const icon of icons) {
    check(icon.ok && icon.type?.includes('image/png'), `${icon.src} is a PNG (${icon.purpose})`)
  }

  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload({ waitUntil: 'networkidle' })
  const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller))
  check(controlled, 'service worker controls the page')

  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { name: /Keep the people you love/i }).waitFor({ timeout: 15_000 })
  check(true, 'app shell boots offline from the precache')
  await context.setOffline(false)
} catch (error) {
  failures++
  console.error('Test aborted:', error)
} finally {
  if (errors.length) {
    failures++
    console.log('--- browser errors ---')
    for (const error of errors) console.log(error)
  } else {
    console.log('no browser errors')
  }
  await browser.close()
}

console.log(failures === 0 ? '\nPWA test passed.' : `\nPWA test finished with ${failures} failure(s).`)
process.exitCode = failures === 0 ? 0 : 1
