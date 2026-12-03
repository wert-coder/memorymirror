import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'

const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
const videoPath =
  process.env.FACE_VIDEO ||
  '/private/var/folders/xw/y9v8xfz97hb19jqf5mt4nsrw0000gn/T/opencode/face.y4m'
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
    `--use-file-for-fake-video-capture=${videoPath}`,
  ],
})
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'en-GB',
})
await context.grantPermissions(['camera'], { origin: base })
const page = await context.newPage()

const logs = []
page.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`))
page.on('console', (message) => {
  if (['error', 'warning'].includes(message.type())) {
    logs.push(`${message.type()}: ${message.text()}`)
  }
})

async function shot(name) {
  await page.waitForTimeout(350)
  await page.screenshot({ path: `${outDir}/${name}.png` })
  console.log('saved', name)
}

function printLogs() {
  if (!logs.length) return
  console.log('--- browser logs ---')
  for (const log of logs) console.log(log)
}

try {
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Explore with the demo library/i }).click()
  await page
    .locator('video, h2:has-text("Let the mirror see")')
    .first()
    .waitFor({ timeout: 20_000 })
  const startButton = page.getByRole('button', { name: /Turn on the mirror/i })
  if (await startButton.isVisible().catch(() => false)) {
    await startButton.click({ timeout: 3_000 }).catch(() => undefined)
  }

  const video = page.locator('video')
  await video.waitFor({ timeout: 20_000 })
  await page.waitForFunction(
    () => {
      const element = document.querySelector('video')
      return Boolean(element && element.readyState >= 2 && element.videoWidth > 0)
    },
    { timeout: 20_000 },
  )
  console.log('video ready')
  await shot('09-camera-on')

  const faceBox = page.locator('.face-box').first()
  await faceBox.waitFor({ timeout: 90_000 })
  console.log('face detected')
  await shot('10-face-detected')

  const status = page.locator('.status-pill')
  console.log('status:', (await status.innerText()).replaceAll('\n', ' '))

  const remember = page.getByRole('button', { name: 'Remember', exact: true })
  await remember.waitFor({ timeout: 150_000 })
  console.log('recognizer ready')
  console.log('status:', (await status.innerText()).replaceAll('\n', ' '))
  await remember.click()

  const nameInput = page.getByLabel('Their name')
  await nameInput.waitFor()
  await nameInput.fill('Test Person')
  await page.getByRole('button', { name: 'Friend', exact: true }).click()
  await shot('11-enrollment')
  await page.getByRole('button', { name: /Remember this person/i }).click()

  const person = page.getByText('Test Person').first()
  try {
    await person.waitFor({ timeout: 45_000 })
    console.log('person enrolled and recognised')
  } catch {
    const error = await page.locator('.text-coral').last().innerText().catch(() => '(none)')
    console.log('enrollment did not complete. visible error:', error)
    console.log('sheet text:', await page.locator('.sheet').last().innerText().catch(() => '(none)'))
    await shot('11-enrollment-error')
    throw new Error('Enrollment failed')
  }
  await shot('12-recognised')

  const stored = await page.evaluate(async () => {
    const request = indexedDB.open('memorymirror')
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction(['people', 'faces'], 'readonly')
    const people = await new Promise((resolve, reject) => {
      const req = tx.objectStore('people').getAll()
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const faces = await new Promise((resolve, reject) => {
      const req = tx.objectStore('faces').getAll()
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    return {
      people: people.map((person) => ({ name: person.name, encounters: person.encounterCount })),
      faces: faces.map((face) => ({
        personId: face.personId,
        dims: face.embedding.length,
        thumbPrefix: face.thumbnail.slice(0, 22),
      })),
    }
  })
  console.log('stored', JSON.stringify(stored))

  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('video').waitFor({ timeout: 20_000 })
  await page.getByText('Test Person').first().waitFor({ timeout: 150_000 })
  console.log('recognised again after reload')
  await shot('13-recognised-reload')
} catch (error) {
  console.error(error)
  await shot('99-face-test-failure').catch(() => {})
  process.exitCode = 1
} finally {
  printLogs()
  await browser.close()
}
