import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'

const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
const outDir = '.screenshots'
mkdirSync(outDir, { recursive: true })

const fallbackChromium =
  '/Users/anup/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const executablePath = process.env.CHROME_PATH || (existsSync(fallbackChromium) ? fallbackChromium : undefined)

const browser = await chromium.launch({ executablePath })
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'en-GB',
  timezoneId: 'Europe/London',
})
const page = await context.newPage()

const errors = []
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`)
})

async function shot(name) {
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${outDir}/${name}.png` })
  console.log('saved', name)
}

await page.goto(base, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /Explore with the demo library/i }).waitFor()
await shot('01-welcome')

await page.getByRole('button', { name: /Explore with the demo library/i }).click()
await page.getByRole('heading', { name: /Let the mirror see/i }).waitFor()
await shot('02-mirror')

await page.getByRole('button', { name: /Moments/i }).click()
await page.locator('.memory-card').first().waitFor()
await shot('03-timeline')

await page.locator('.memory-card').first().click()
await page.locator('.sheet').waitFor()
await shot('04-memory-sheet')
await page.keyboard.press('Escape')

await page.getByRole('button', { name: /People/i }).click()
await page.locator('.person-card').first().waitFor()
await shot('05-people')

await page.locator('.person-card').first().click()
await page.getByRole('button', { name: 'Back' }).waitFor()
await shot('06-person')

await page.getByRole('button', { name: 'Back' }).click()
await page.getByRole('button', { name: /Settings/i }).click()
await shot('07-settings')

await page.locator('.page-scroll').evaluate((element) => {
  element.scrollTop = element.scrollHeight
})
await shot('08-settings-bottom')

const overflow = await page.evaluate(() => ({
  body: document.body.scrollWidth,
  viewport: window.innerWidth,
  app: document.querySelector('.app-shell')?.getBoundingClientRect().width,
}))
console.log('layout', overflow)

if (errors.length) {
  console.log('--- browser errors ---')
  for (const error of errors) console.log(error)
  process.exitCode = 1
} else {
  console.log('no browser errors')
}

await browser.close()
