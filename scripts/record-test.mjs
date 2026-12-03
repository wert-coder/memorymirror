import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'

const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
const audioPath = process.env.FAKE_AUDIO || 'scripts/fixtures/tone.wav'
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
  await page.locator('.toast').waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
  await page.locator('.toast').waitFor({ state: 'detached', timeout: 7000 }).catch(() => {})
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

  // A slow transcription must not reappear after the sheet is closed and
  // reopened; its text belongs to the recording that was discarded.
  let releaseStt
  let sttIntercepted = false
  let markSttReached
  const sttReached = new Promise((resolve) => {
    markSttReached = resolve
  })
  await page.route('**/api/stt', async (route) => {
    sttIntercepted = true
    markSttReached()
    await new Promise((resolve) => {
      releaseStt = resolve
    })
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { text: 'This transcript belonged to the closed recording.' },
      }),
    })
  })
  await page.getByRole('button', { name: 'Record a conversation' }).click()
  await page.getByRole('heading', { name: 'What would you like to remember?' }).waitFor()
  await page.getByText('Everyone here knows this may be recorded.').click()
  await page.getByRole('button', { name: 'Start recording' }).click()
  await page.getByText('Recording', { exact: true }).waitFor({ timeout: 10_000 })
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: 'Stop recording' }).click()
  await page.getByRole('heading', { name: 'Listening back…' }).waitFor({ timeout: 10_000 })
  await sttReached
  await page.locator('.sheet').getByRole('button', { name: 'Close' }).click()
  await page.locator('.sheet').waitFor({ state: 'detached' })

  await page.getByRole('button', { name: 'Record a conversation' }).click()
  await page.getByRole('heading', { name: 'What would you like to remember?' }).waitFor()
  check(sttIntercepted, 'the closed recording reached transcription')
  releaseStt?.()
  await page.waitForTimeout(1200)
  check(
    await page.getByRole('heading', { name: 'What would you like to remember?' }).isVisible(),
    'a closed recording cannot overwrite a new recording session',
  )
  check(
    (await page.getByText('This transcript belonged to the closed recording.').count()) === 0,
    'the stale transcript is not shown in the new session',
  )
  await page.locator('.sheet').getByRole('button', { name: 'Close' }).click()
  await page.locator('.sheet').waitFor({ state: 'detached' })
  await page.unroute('**/api/stt')

  await page.getByRole('button', { name: 'Record a conversation' }).click()
  await page.getByRole('heading', { name: 'What would you like to remember?' }).waitFor()
  await page.locator('.sheet .chip', { hasText: 'Margaret' }).click()
  await page.getByText('Everyone here knows this may be recorded.').click()
  await shot('30-record-idle')

  await page.getByRole('button', { name: 'Start recording' }).click()
  await page.getByText('Recording', { exact: true }).waitFor({ timeout: 10_000 })
  await page.waitForTimeout(1800)
  await shot('31-recording')
  await page.getByRole('button', { name: 'Stop recording' }).click()

  await page.getByRole('heading', { name: 'Does this look right?' }).waitFor({ timeout: 130_000 })
  check(true, 'recording reaches review after transcription attempt')
  const warning = await page.locator('.text-amber, [class*="text-\\[\\#f5d9a8\\]"]').first().textContent().catch(() => '')
  check(
    Boolean(warning && warning.includes('type what you remember')),
    'local transcription failure falls back to typing',
  )
  await shot('32-record-review')

  const textarea = page.getByLabel('Transcript')
  await textarea.fill('We talked about the blue chair and the tea. She asked me to bring the secateurs next time.')
  await page.getByRole('button', { name: 'Save this memory' }).click()
  await waitToastGone()

  const card = page.locator('.memory-card', { hasText: 'A moment with Margaret' })
  await card.first().waitFor({ timeout: 10_000 })
  check(true, 'recorded memory is saved on the timeline')

  await card.first().click()
  await page.locator('.sheet').waitFor()
  check(
    await page.getByText('We talked about the blue chair and the tea.').first().isVisible(),
    'recorded transcript is kept',
  )
  await page.getByRole('button', { name: 'Remove this moment' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await waitToastGone()
  check(
    (await page.locator('.memory-card', { hasText: 'A moment with Margaret' }).count()) === 0,
    'recorded memory can be removed',
  )
} catch (error) {
  failures++
  console.error('Test aborted:', error)
  await shot('39-record-test-failure').catch(() => {})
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

console.log(failures === 0 ? '\nRecording test passed.' : `\nRecording test finished with ${failures} failure(s).`)
process.exitCode = failures === 0 ? 0 : 1
