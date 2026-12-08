import { chromium } from 'playwright'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
const outDir = '.screenshots'
mkdirSync(outDir, { recursive: true })

const here = path.dirname(fileURLToPath(import.meta.url))
const faceFile = (name) => path.join(here, 'fixtures', 'faces', name)
const asDataUrl = (name) =>
  `data:image/jpeg;base64,${readFileSync(faceFile(name)).toString('base64')}`

const faces = {
  mae: asDataUrl('synthetic-01.jpg'),
  guion: asDataUrl('synthetic-02.jpg'),
  sally: asDataUrl('synthetic-03.jpg'),
  ellison: asDataUrl('synthetic-05.jpg'),
  kalpana: asDataUrl('synthetic-04.jpg'),
  john: asDataUrl('synthetic-06.jpg'),
}

const fallbackChromium =
  '~/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const executablePath =
  process.env.CHROME_PATH || (existsSync(fallbackChromium) ? fallbackChromium : undefined)

const browser = await chromium.launch({ executablePath })
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'en-GB',
})
await context.grantPermissions(['camera'], { origin: base })
const page = await context.newPage()

const errors = []
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
page.on('console', (message) => {
  if (message.type() !== 'error') return
  const text = message.text()
  // ONNX Runtime and MediaPipe are noisy on the console even when healthy.
  if (
    /onnxruntime|XNNPACK|OpenGL|GL Driver|FaceBlendshapesGraph|INFO:|Created TensorFlow/i.test(text)
  ) {
    return
  }
  errors.push(`console: ${text}`)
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
  await page.waitForTimeout(350)
  await page.screenshot({ path: `${outDir}/${name}.png` })
  console.log('saved', name)
}

async function setScene(scene, target = page) {
  await target.evaluate((next) => window.__virtualCamera.setScene(next), scene)
}

/** Frames without a face so the tracker starts a new identity cleanly. */
async function clearScene() {
  await setScene('none')
  await page.waitForTimeout(1600)
}

async function expectName(name, { timeout = 25_000, absent = [], target = page } = {}) {
  await target.locator('.presence-card').filter({ hasText: name }).waitFor({ timeout })
  const text = await target.locator('.presence-card').first().innerText()
  for (const other of absent) {
    if (other !== name) check(!text.includes(other), `the card does not say ${other}`)
  }
  check(text.includes(name), `the mirror recognises ${name}`)
  return text
}

async function expectUnknown(label = 'an unknown face') {
  await page.getByText('Someone new').waitFor({ timeout: 25_000 })
  const card = await page.locator('.presence-card').first().innerText()
  check(!card.includes('Synthetic One'), `${label} is not mistaken for Synthetic One`)
  check(!card.includes('Synthetic Two'), `${label} is not mistaken for Synthetic Two`)
  check(card.includes('Someone new'), `${label} offers to be remembered`)
}

async function enroll(name, relationship) {
  await page.locator('.presence-card').getByRole('button', { name: 'Remember', exact: true }).click()
  await page.getByRole('heading', { name: 'Who is this?' }).waitFor()
  await page.locator('#enroll-name').fill(name)
  await page.locator('.sheet .chip', { hasText: relationship }).click()
  const savePerson = page.getByRole('button', { name: 'Remember this person' })
  if (!(await savePerson.isDisabled())) throw new Error('Face memory did not wait for consent')
  await page.getByRole('checkbox').check()
  await savePerson.click()
  await page.locator('.sheet').waitFor({ state: 'detached', timeout: 20_000 })
  await page.getByText(`${name} is remembered.`).waitFor({ timeout: 20_000 })
}

async function waitForMirror(target = page) {
  const startButton = target.getByRole('button', { name: /Turn on the mirror/i })
  if (await startButton.isVisible().catch(() => false)) {
    await startButton.click({ timeout: 3_000 }).catch(() => undefined)
  }
  await target.locator('video').waitFor({ timeout: 20_000 })
  await target.waitForFunction(() => {
    const video = document.querySelector('video')
    return video instanceof HTMLVideoElement && video.videoWidth > 0
  })
  // First use downloads the MediaPipe WASM runtime; allow for a slow network.
  // Once a face is recognised the pill says "Someone familiar", so treat any
  // state other than the two loading labels as ready.
  await target.waitForFunction(
    () => {
      const text = document.querySelector('.status-pill')?.textContent?.trim() ?? ''
      return text.length > 0 && !/Waking the mirror|Learning names/i.test(text)
    },
    null,
    { timeout: 90_000 },
  )
}

try {
  const installVirtualCamera = ({ faces }) => {
      const WIDTH = 720
      const HEIGHT = 1280
      const canvas = document.createElement('canvas')
      canvas.width = WIDTH
      canvas.height = HEIGHT
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('The virtual camera needs a 2d canvas')

      let scene = 'none'
      let frame = 0
      const loaded = {}
      const ready = Promise.all(
        Object.entries(faces).map(
          ([key, src]) =>
            new Promise((resolve) => {
              const image = new Image()
              image.onload = () => {
                loaded[key] = image
                resolve()
              }
              image.onerror = () => resolve()
              image.src = src
            }),
        ),
      )

      function drawCover(image, x, y, width, height, offsetY = 0) {
        const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
        const drawWidth = image.naturalWidth * scale
        const drawHeight = image.naturalHeight * scale
        ctx.drawImage(
          image,
          x + (width - drawWidth) / 2,
          y + (height - drawHeight) / 2 + offsetY,
          drawWidth,
          drawHeight,
        )
      }

      function draw() {
        frame++
        ctx.fillStyle = '#1b2029'
        ctx.fillRect(0, 0, WIDTH, HEIGHT)

        const sway = Math.sin(frame / 34) * 4
        if (scene === 'pair') {
          // Two people at normal webcam distance, each in their own half.
          const drawContained = (image, x) => {
            const maxWidth = 320
            const maxHeight = 820
            const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight)
            const drawWidth = image.naturalWidth * scale
            const drawHeight = image.naturalHeight * scale
            ctx.drawImage(image, x + (maxWidth - drawWidth) / 2, 70, drawWidth, drawHeight)
          }
          if (loaded.mae) drawContained(loaded.mae, 20)
          if (loaded.guion) drawContained(loaded.guion, 380)
        } else if (scene === 'mae-alt' && loaded.mae) {
          ctx.save()
          ctx.translate(WIDTH / 2, HEIGHT / 2)
          ctx.rotate(0.035)
          ctx.translate(-WIDTH / 2, -HEIGHT / 2)
          drawCover(loaded.mae, -18, -26, WIDTH * 1.08, HEIGHT * 1.08, sway)
          ctx.restore()
          ctx.fillStyle = 'rgba(255, 214, 170, 0.06)'
          ctx.fillRect(0, 0, WIDTH, HEIGHT)
        } else if (scene !== 'none' && loaded[scene]) {
          drawCover(loaded[scene], 0, 0, WIDTH, HEIGHT, sway)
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

      window.__virtualCamera = {
        setScene(next) {
          scene = next
          draw()
        },
      }

      window.setInterval(draw, 1000 / 15)
  }
  await page.addInitScript(installVirtualCamera, { faces })

  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Explore with the demo library/i }).click()
  await page.locator('.mirror-stage').waitFor({ timeout: 20_000 })
  await waitForMirror()
  console.log('virtual camera ready')

  if (process.env.CALIBRATE) {
    await setScene('mae')
    await expectUnknown()
    await enroll('Synthetic One', 'Friend')

    const rows = []
    for (const scene of [
      'mae',
      'mae-alt',
      'guion',
      'sally',
      'ellison',
      'kalpana',
      'john',
      'mae-alt',
      'mae',
    ]) {
      await clearScene()
      await setScene(scene)
      await page.waitForTimeout(6500)
      const log = await page.evaluate(() => window.__mirrorFaceDebug ?? [])
      const last = log[log.length - 1]
      const row = { scene, score: last?.score, margin: last?.margin, matched: last?.matched }
      rows.push(row)
      console.log('calibration', JSON.stringify(row))
    }
    const log = await page.evaluate(() => window.__mirrorFaceDebug ?? [])
    writeFileSync('/tmp/mm-face-calibration.json', JSON.stringify(log, null, 2))
    console.log('wrote /tmp/mm-face-calibration.json')
    await browser.close()
    process.exit(0)
  }

  await setScene('mae')
  await expectUnknown()
  await enroll('Synthetic One', 'Friend')
  await expectName('Synthetic One')
  await shot('30-virtual-mae')

  // Pretend this sample came from the old 0–1 preprocessing build. The
  // thumbnail is enough to rebuild it in the corrected embedding space.
  await page.evaluate(async () => {
    const open = indexedDB.open('memorymirror')
    const db = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const tx = db.transaction('faces', 'readwrite')
    const store = tx.objectStore('faces')
    const getAll = store.getAll()
    const faces = await new Promise((resolve, reject) => {
      getAll.onsuccess = () => resolve(getAll.result)
      getAll.onerror = () => reject(getAll.error)
    })
    for (const face of faces) {
      const request = store.put({
        ...face,
        embedding: face.embedding.map(() => 0),
        embeddingVersion: undefined,
      })
      await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(undefined)
        request.onerror = () => reject(request.error)
      })
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(undefined)
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  })
  await page.reload({ waitUntil: 'networkidle' })
  await waitForMirror()
  await setScene('mae')
  await expectName('Synthetic One')
  const migrated = await page.evaluate(async () => {
    const open = indexedDB.open('memorymirror')
    const db = await new Promise((resolve, reject) => {
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const getAll = db.transaction('faces').objectStore('faces').getAll()
    const faces = await new Promise((resolve, reject) => {
      getAll.onsuccess = () => resolve(getAll.result)
      getAll.onerror = () => reject(getAll.error)
    })
    db.close()
    return faces.map((face) => ({
      version: face.embeddingVersion,
      nonzero: face.embedding.some((value) => value !== 0),
    }))
  })
  check(
    migrated.length > 0 && migrated.every((face) => face.version >= 2 && face.nonzero),
    'a face sample from the old build is rebuilt from its thumbnail',
  )

  await page.getByRole('button', { name: 'Not them?' }).click()
  await page.getByText('Someone new').waitFor({ timeout: 5_000 })
  check(
    (await page.locator('.presence-card').first().innerText()).includes('Someone new'),
    'a rejected match becomes a new face that can be enrolled',
  )
  await shot('30b-virtual-not-them')

  await clearScene()
  await setScene('guion')
  await expectUnknown()
  await shot('31-virtual-unknown')
  await enroll('Synthetic Two', 'Friend')
  await expectName('Synthetic Two')
  await shot('32-virtual-guion')

  await clearScene()
  await setScene('sally')
  await expectUnknown()
  check(
    !(await page.locator('.mirror-bottom').innerText()).includes('Synthetic One'),
    'a third, unenrolled face is not swapped for a known person',
  )
  await shot('33-virtual-third-face')

  for (const [scene, label] of [
    ['ellison', 'Synthetic Five'],
    ['kalpana', 'Synthetic Four'],
    ['john', 'Synthetic Six'],
  ]) {
    await clearScene()
    await setScene(scene)
    await expectUnknown(label)
  }
  await shot('33b-virtual-more-unknown-faces')

  await clearScene()
  await setScene('mae')
  await expectName('Synthetic One', { absent: ['Synthetic Two'] })
  await shot('34-virtual-mae-again')

  await clearScene()
  await setScene('pair')
  const hint = page.locator('.mirror-hint')
  await page.getByText('2 familiar faces in view').waitFor({ timeout: 30_000 })
  check(await hint.innerText().then((text) => text.includes('2 familiar faces in view')), 'the mirror counts both people')
  const bottom = await page.locator('.mirror-bottom').innerText()
  check(bottom.includes('Synthetic One'), 'Synthetic One appears in the two-person scene')
  check(bottom.includes('Synthetic Two'), 'Synthetic Two appears in the two-person scene')
  await shot('35-virtual-two-faces')

  await page.reload({ waitUntil: 'networkidle' })
  await setScene('mae')
  await waitForMirror()
  await expectName('Synthetic One', { absent: ['Synthetic Two'] })
  await shot('36-virtual-reload')

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'People' }).click()
  await page.getByText('Synthetic One', { exact: true }).first().waitFor()
  await page.getByText('Synthetic Two', { exact: true }).first().waitFor()
  check(true, 'both recognised people are saved in the circle')

  // A second tab must stop recognising a person whose face consent is
  // withdrawn in the first tab, without a reload.
  const otherPage = await context.newPage()
  await otherPage.addInitScript(installVirtualCamera, { faces })
  await otherPage.goto(base, { waitUntil: 'networkidle' })
  await otherPage.locator('.mirror-stage').waitFor({ timeout: 20_000 })
  await waitForMirror(otherPage)
  await setScene('mae', otherPage)
  await expectName('Synthetic One', { target: otherPage, timeout: 40_000 })
  check(true, 'a second tab recognises Synthetic One')

  await page.locator('.person-card').filter({ hasText: 'Synthetic One' }).first().click()
  await page.getByRole('heading', { name: 'Synthetic One' }).waitFor()
  await page.getByRole('button', { name: 'Edit Synthetic One' }).click()
  await page.getByRole('checkbox').uncheck()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.locator('.sheet').waitFor({ state: 'detached', timeout: 10_000 })

  // The second tab was in the background while the edit happened, so bring it
  // forward as a person would. Recognition resumes against the fresh gallery.
  await otherPage.bringToFront()
  await otherPage.getByText('Someone new').waitFor({ timeout: 30_000 })
  const otherCard = await otherPage.locator('.presence-card').first().innerText()
  check(!otherCard.includes('Synthetic One'), 'consent withdrawal stops recognition in another tab')
  await otherPage.close()
  await shot('37-cross-tab-consent')
} catch (error) {
  failures++
  console.error(error)
  const debug = await page
    .evaluate(() => window.__mirrorFaceDebug ?? [])
    .catch(() => [])
  if (debug.length) {
    console.log('--- recognition scores ---')
    for (const entry of debug.slice(-25)) console.log(JSON.stringify(entry))
  }
  await shot('99-virtual-face-failure').catch(() => {})
} finally {
  if (errors.length) {
    console.log('--- browser errors ---')
    for (const error of errors) console.log(error)
    failures += errors.length
  }
  await browser.close()
}

if (failures > 0) {
  console.error(`\nFace identity test finished with ${failures} failure(s).`)
  process.exitCode = 1
} else {
  console.log('\nFace identity test passed.')
}
