import { chromium } from 'playwright'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'

const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
const facePortrait = `data:image/jpeg;base64,${readFileSync(
  new URL('./fixtures/faces/synthetic-01.jpg', import.meta.url),
).toString('base64')}`
const outDir = '.screenshots'
mkdirSync(outDir, { recursive: true })

const fallbackChromium =
  '~/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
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
  const savePerson = page.getByRole('button', { name: /Remember this person/i })
  if (!(await savePerson.isDisabled())) throw new Error('Face memory did not wait for consent')
  await page.getByRole('checkbox').check()
  if (await savePerson.isDisabled()) throw new Error('Consent did not unlock face memory')
  await shot('11-enrollment')
  await savePerson.click()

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
      people: people.map((person) => ({
        name: person.name,
        encounters: person.encounterCount,
        consent: Boolean(person.consentAt),
      })),
      faces: faces.map((face) => ({
        personId: face.personId,
        dims: face.embedding.length,
        thumbPrefix: face.thumbnail.slice(0, 22),
      })),
    }
  })
  console.log('stored', JSON.stringify(stored))
  if (!stored.people.some((person) => person.consent)) {
    throw new Error('Enrollment did not record consent')
  }

  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('video').waitFor({ timeout: 20_000 })
  await page.getByText('Test Person').first().waitFor({ timeout: 150_000 })
  console.log('recognised again after reload')
  await shot('13-recognised-reload')

  // A face sample can outlive consent after a restore or an older build.
  // Recognition must stop even when that sample is still in the database.
  const afterRevoke = await page.evaluate(async () => {
    const request = indexedDB.open('memorymirror')
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const people = await new Promise((resolve, reject) => {
      const req = db.transaction('people').objectStore('people').getAll()
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const person = people.find((candidate) => candidate.name === 'Test Person')
    if (!person) throw new Error('Test Person is missing from the database')
    delete person.consentAt
    await new Promise((resolve, reject) => {
      const tx = db.transaction('people', 'readwrite')
      tx.objectStore('people').put(person)
      tx.oncomplete = () => resolve(undefined)
      tx.onerror = () => reject(tx.error)
    })
    const faceCount = await new Promise((resolve, reject) => {
      const req = db.transaction('faces').objectStore('faces').index('by-person').count(person.id)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return { faces: faceCount, consent: Boolean(person.consentAt) }
  })
  if (afterRevoke.faces < 1) {
    throw new Error('The face sample should remain in the database for this check')
  }
  if (afterRevoke.consent) throw new Error('Consent was not removed for this check')

  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('video').waitFor({ timeout: 20_000 })
  await page.waitForFunction(() => {
    const video = document.querySelector('video')
    return video instanceof HTMLVideoElement && video.videoWidth > 0
  })
  await page.getByText('Someone new').waitFor({ timeout: 150_000 })
  // Recognition runs every 1.6s. Stay on this frame long enough that a
  // matching sample would have replaced the unknown card.
  await page.waitForTimeout(8_000)
  const cardText = await page.locator('.presence-card').first().innerText()
  if (cardText.includes('Test Person')) {
    throw new Error('An unconsented face sample was still recognized')
  }
  if (!cardText.includes('Someone new')) {
    throw new Error('The unconsented face disappeared instead of staying unknown')
  }
  console.log(`unconsented face sample is ignored (${afterRevoke.faces} stored)`)
  await shot('14-consent-gate')

  // The profile explains why recognition paused and can restore consent.
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'People' })
    .click()
  await page.locator('.person-card').filter({ hasText: 'Test Person' }).first().click()
  await page.getByRole('heading', { name: 'Test Person' }).waitFor()
  await page.getByText('Face memory is paused').waitFor()
  await page.getByRole('button', { name: 'Confirm consent' }).click()
  await page.getByText('Consent noted', { exact: true }).waitFor({ timeout: 10_000 })
  console.log('consent can be restored from the profile')
  await shot('15-consent-restored')
} catch (error) {
  console.error(error)
  await shot('99-face-test-failure').catch(() => {})
  process.exitCode = 1
} finally {
  printLogs()
  await browser.close()
}
