import { chromium } from 'playwright'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'

const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
const facePortrait = `data:image/jpeg;base64,${readFileSync(
  new URL('./fixtures/faces/mae-jemison.jpg', import.meta.url),
).toString('base64')}`
const outDir = '.screenshots'
mkdirSync(outDir, { recursive: true })

const fallbackChromium =
  '/Users/anup/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const executablePath =
  process.env.CHROME_PATH || (existsSync(fallbackChromium) ? fallbackChromium : undefined)

const browser = await chromium.launch({
  executablePath,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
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

await page.addInitScript(
  ({ portrait }) => {
    const WIDTH = 720
    const HEIGHT = 1280
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('The virtual camera needs a 2d canvas')

    let frame = 0
    const image = new Image()
    const ready = new Promise((resolve) => {
      image.onload = resolve
      image.onerror = resolve
      image.src = portrait
    })

    function draw() {
      frame++
      ctx.fillStyle = '#1b2029'
      ctx.fillRect(0, 0, WIDTH, HEIGHT)

      if (image.naturalWidth > 0) {
        const scale = Math.max(WIDTH / image.naturalWidth, HEIGHT / image.naturalHeight)
        const drawWidth = image.naturalWidth * scale
        const drawHeight = image.naturalHeight * scale
        const sway = Math.sin(frame / 34) * 4
        ctx.drawImage(
          image,
          (WIDTH - drawWidth) / 2,
          (HEIGHT - drawHeight) / 2 + sway,
          drawWidth,
          drawHeight,
        )
      }

      // A slight live exposure change keeps the canvas producing frames.
      ctx.fillStyle = `rgba(255,255,255,${0.004 + Math.sin(frame / 20) * 0.003})`
      ctx.fillRect(0, 0, WIDTH, HEIGHT)
    }

    const nativeGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (constraints && constraints.video) {
        await ready
        draw()
        return canvas.captureStream(15)
      }
      return nativeGetUserMedia(constraints)
    }

    window.setInterval(draw, 1000 / 15)
  },
  { portrait: facePortrait },
)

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
  await page.locator('.mirror-stage').waitFor({ timeout: 20_000 })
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
