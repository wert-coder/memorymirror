import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'

const base = process.env.BASE_URL || 'https://memorymirror-app.pages.dev'
const audioPath = process.env.FAKE_AUDIO || 'scripts/fixtures/speech.wav'
const outDir = '.screenshots'
mkdirSync(outDir, { recursive: true })

const fallbackChromium =
  '/Users/anup/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const executablePath =
  process.env.CHROME_PATH || (existsSync(fallbackChromium) ? fallbackChromium : undefined)

const browser = await chromium.launch({
  executablePath,
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-audio-capture=${audioPath}`,
  ],
})
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'en-GB',
})
await context.grantPermissions(['microphone'], { origin: base })
const page = await context.newPage()

const errors = []
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('Failed to load resource')) {
    errors.push(`console: ${message.text()}`)
  }
})

let failures = 0
function check(condition, message) {
  if (condition) console.log('ok -', message)
  else {
    failures++
    console.error('FAIL -', message)
  }
}

async function shot(name) {
  await page.screenshot({ path: `${outDir}/${name}.png` })
}

async function waitToastGone() {
  await page.locator('.toast').waitFor({ state: 'visible', timeout: 90_000 }).catch(() => {})
  await page.locator('.toast').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {})
}

try {
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Explore with the demo library/i }).click()
  await page.getByRole('heading', { name: /Let the mirror see/i }).waitFor()

  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Moments' })
    .click()
  await page.locator('.memory-card').first().waitFor()
  check((await page.locator('.memory-card').count()) === 8, 'demo timeline is ready')

  await page.getByRole('button', { name: 'Record a conversation' }).click()
  await page.getByRole('heading', { name: 'What would you like to remember?' }).waitFor()
  await page.locator('.sheet .chip', { hasText: 'Margaret' }).click()
  await page.getByText('Everyone here knows this may be recorded.').click()

  await page.getByRole('button', { name: 'Start recording' }).click()
  await page.getByText('Recording', { exact: true }).waitFor({ timeout: 10_000 })
  await page.waitForTimeout(9500)
  await page.getByRole('button', { name: 'Stop recording' }).click()

  await page.getByRole('heading', { name: 'Does this look right?' }).waitFor({ timeout: 120_000 })
  const transcript = (await page.getByLabel('Transcript').inputValue()).trim()
  check(
    /margaret|garden|secateurs/i.test(transcript),
    `Cloudflare Whisper transcribes the recording (${JSON.stringify(transcript)})`,
  )
  check(
    (await page.locator('.sheet').getByText(/type what you remember/i).count()) === 0,
    'no fallback warning on the live deployment',
  )
  await shot('40-live-review')

  await page.getByRole('button', { name: 'Save this memory' }).click()
  await page.locator('.sheet').waitFor({ state: 'detached', timeout: 120_000 })
  const toastText = (await page.locator('.toast').textContent().catch(() => ''))?.trim()
  check(toastText === 'The moment is kept.', `Llama extraction saves without a warning (${toastText})`)
  await waitToastGone()

  const cards = page.locator('.memory-card')
  await page.waitForFunction(() => document.querySelectorAll('.memory-card').length === 9)
  check(true, 'recorded moment is added to the timeline')

  await cards.first().click()
  await page.locator('.sheet').waitFor()
  await page.locator('.sheet').getByText('Full transcript').click()
  check(
    await page.getByText(/I had tea with Margaret today/).first().isVisible(),
    'the live transcript is stored with the memory',
  )
  check(
    (await page.locator('.sheet').getByText('Worth keeping').count()) > 0,
    'the AI extraction produced highlights',
  )
  await page.waitForTimeout(450)
  await shot('41-live-memory')

  await page.getByRole('button', { name: 'Remove this moment' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await waitToastGone()
  check(
    (await page.locator('.memory-card').count()) === 8,
    'test memory can be removed again',
  )
} catch (error) {
  failures++
  console.error('Test aborted:', error)
  await shot('49-live-test-failure').catch(() => {})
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

console.log(failures === 0 ? '\nLive AI test passed.' : `\nLive AI test finished with ${failures} failure(s).`)
process.exitCode = failures === 0 ? 0 : 1
