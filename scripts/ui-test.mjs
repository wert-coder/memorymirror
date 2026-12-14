import { mkdirSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
const outDir = '.screenshots'
mkdirSync(outDir, { recursive: true })

const browser = await launchBrowser({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'en-GB',
  acceptDownloads: true,
})
const page = await context.newPage()

// Delay the camera so the test can leave the mirror while permission is
// still resolving, then confirm the stream is not left running.
await page.addInitScript(() => {
  const mediaDevices = navigator.mediaDevices
  if (!mediaDevices?.getUserMedia) return
  const original = mediaDevices.getUserMedia.bind(mediaDevices)
  const streams = []
  window.__mmCameraStreams = streams
  window.__mmGetUserMediaCalls = 0
  mediaDevices.getUserMedia = async (constraints) => {
    window.__mmGetUserMediaCalls++
    await new Promise((resolve) => setTimeout(resolve, 1200))
    const stream = await original(constraints)
    streams.push(stream)
    return stream
  }
})

const errors = []
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`)
})

let failures = 0
function check(condition, message) {
  if (condition) {
    console.log('ok -', message)
  } else {
    failures++
    console.error('FAIL -', message)
  }
}

async function shot(name) {
  await page.screenshot({ path: `${outDir}/${name}.png` })
}

async function waitToastGone() {
  await page
    .locator('.toast')
    .waitFor({ state: 'visible', timeout: 6000 })
    .catch(() => {})
  await page
    .locator('.toast')
    .waitFor({ state: 'detached', timeout: 7000 })
    .catch(() => {})
}

async function nav(name) {
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name }).click()
  await page.waitForTimeout(250)
}

try {
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Explore with the demo library/i }).click()
  await page.locator('.mirror-stage').waitFor()

  // Moments and search.
  await nav('Moments')
  await page.locator('.memory-card').first().waitFor()
  check((await page.locator('.memory-card').count()) === 8, 'demo timeline shows 8 moments')

  await page.getByLabel('Search memories').fill('garden')
  await page.waitForTimeout(300)
  const gardenMatches = await page.locator('.memory-card').count()
  check(gardenMatches >= 2, `search finds garden memories (${gardenMatches})`)
  await page.getByRole('button', { name: 'Clear search' }).click()
  await page.waitForTimeout(200)

  await page.locator('.page-scroll .chip', { hasText: 'Notes' }).click()
  await page.waitForTimeout(200)
  const noteCount = await page.locator('.memory-card').count()
  check(noteCount === 4, `Notes filter shows only notes (${noteCount})`)
  await page.locator('.page-scroll .chip', { hasText: 'All' }).click()
  await page.waitForFunction(() => document.querySelectorAll('.memory-card').length === 8)

  // Recording consent gate and multi-person picker.
  await page.getByLabel('Record a conversation').click()
  await page.locator('.sheet').waitFor()
  const startButton = page.getByRole('button', { name: 'Start recording' })
  check(await startButton.isDisabled(), 'recording stays off until everyone consents')
  await page.getByText('Everyone here knows this may be recorded.').click()
  check(await startButton.isEnabled(), 'consent unlocks recording')
  await page.locator('.sheet .chip', { hasText: 'Demo-A' }).click()
  await page.locator('.sheet .chip', { hasText: 'Demo-B' }).click()
  check(
    await page.getByText('2 people in this moment').isVisible(),
    'a moment can include more than one person',
  )
  await shot('20b-record-consent')
  await page.getByRole('button', { name: 'Close' }).click()
  await page.locator('.sheet').waitFor({ state: 'detached' })

  // Open and close a memory.
  await page.locator('.memory-card').first().click()
  await page.locator('.sheet').waitFor()
  check(await page.getByText('Worth keeping').first().isVisible(), 'memory sheet shows highlights')
  await shot('20-memory-detail')
  await page.getByRole('button', { name: 'Close' }).click()
  await page.locator('.sheet').waitFor({ state: 'detached' })

  // People and profiles.
  await nav('People')
  await page.locator('.person-card').first().waitFor()
  check((await page.locator('.person-card').count()) === 4, 'demo people library shows 4 people')
  await shot('21-people')

  await page.getByLabel('Search people').fill('Demo-A')
  await page.waitForTimeout(250)
  check((await page.locator('.person-card').count()) === 1, 'people search narrows to Demo-A')
  await page.locator('.person-card').first().click()
  await page.getByRole('heading', { name: 'Demo-A' }).waitFor()
  check(await page.getByText('2', { exact: true }).first().isVisible(), 'Demo-A has 2 memories')
  await shot('22-person')

  // Consent withdrawal must stop face recognition for that person.
  await page.getByRole('button', { name: 'Edit Demo-A' }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await waitToastGone()

  const facesAdded = await page.evaluate(async () => {
    const request = indexedDB.open('memorymirror')
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const peopleRequest = db.transaction('people').objectStore('people').getAll()
    const people = await new Promise((resolve, reject) => {
      peopleRequest.onsuccess = () => resolve(peopleRequest.result)
      peopleRequest.onerror = () => reject(peopleRequest.error)
    })
    const demoA = people.find((person) => person.name === 'Demo-A')
    const tx = db.transaction('faces', 'readwrite')
    tx.objectStore('faces').add({
      id: 'consent-test-face',
      personId: demoA.id,
      embedding: Array(128).fill(0),
      embeddingVersion: 2,
      thumbnail: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
      createdAt: Date.now(),
    })
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
    const countRequest = db
      .transaction('faces')
      .objectStore('faces')
      .index('by-person')
      .count(demoA.id)
    const count = await new Promise((resolve, reject) => {
      countRequest.onsuccess = () => resolve(countRequest.result)
      countRequest.onerror = () => reject(countRequest.error)
    })
    db.close()
    return count
  })
  check(facesAdded === 1, `consented person has a saved face (${facesAdded})`)

  // A second open tab must pick up the withdrawal without a reload. Its
  // in-memory gallery would otherwise keep a paused face live.
  const otherPage = await context.newPage()
  await otherPage.goto(base, { waitUntil: 'networkidle' })
  await otherPage.locator('.mirror-stage').waitFor()
  await otherPage
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'People' })
    .click()
  await otherPage.getByLabel('Search people').fill('Demo-A')
  await otherPage.waitForTimeout(250)
  await otherPage.locator('.person-card').first().click()
  await otherPage.getByRole('heading', { name: 'Demo-A' }).waitFor()
  await otherPage.getByText('Consent noted', { exact: true }).waitFor()
  const otherStatsBefore = await otherPage.locator('.detail-hero .stat-value').allTextContents()
  check(
    otherStatsBefore[1] === '1',
    `a second tab sees the saved face (${otherStatsBefore.join('/')})`,
  )

  await page.getByRole('button', { name: 'Edit Demo-A' }).click()
  await page.getByRole('checkbox').uncheck()
  check(
    await page.getByText(/Saving removes their saved faces/i).isVisible(),
    'withdrawing consent explains that faces are removed',
  )
  await page.getByRole('button', { name: 'Save changes' }).click()
  await waitToastGone()

  await otherPage.waitForFunction(
    () => {
      const values = document.querySelectorAll('.detail-hero .stat-value')
      return values[1]?.textContent?.trim() === '0'
    },
    null,
    { timeout: 10_000 },
  )
  check(
    (await otherPage.getByText('Consent noted', { exact: true }).count()) === 0,
    'a second tab clears consent and face views without a reload',
  )
  await otherPage.close()

  const facesAfter = await page.evaluate(async () => {
    const request = indexedDB.open('memorymirror')
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const peopleRequest = db.transaction('people').objectStore('people').getAll()
    const people = await new Promise((resolve, reject) => {
      peopleRequest.onsuccess = () => resolve(peopleRequest.result)
      peopleRequest.onerror = () => reject(peopleRequest.error)
    })
    const demoA = people.find((person) => person.name === 'Demo-A')
    const countRequest = db
      .transaction('faces')
      .objectStore('faces')
      .index('by-person')
      .count(demoA.id)
    const count = await new Promise((resolve, reject) => {
      countRequest.onsuccess = () => resolve(countRequest.result)
      countRequest.onerror = () => reject(countRequest.error)
    })
    db.close()
    return count
  })
  check(facesAfter === 0, `withdrawing consent removes the saved face (${facesAfter})`)
  const statsAfterConsent = await page.locator('.detail-hero .stat-value').allTextContents()
  check(
    statsAfterConsent[0] === '2' && statsAfterConsent[1] === '0',
    `memories stay while face views clear (${statsAfterConsent.join('/')})`,
  )
  check((await page.getByText('Consent noted').count()) === 0, 'consent note is cleared')

  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByLabel('Search people').fill('')

  // Add, edit, delete a person.
  await page.getByRole('button', { name: 'Add a person' }).click()
  await page.getByLabel('Name').fill('Test Neighbour')
  await page.getByLabel('Relationship').fill('Neighbour')
  await page.getByLabel('A note about them').fill('Brings round the post.')
  await page.getByRole('button', { name: 'Add this person' }).click()
  await waitToastGone()
  const peopleAfterAdd = await page.locator('.person-card').count()
  check(peopleAfterAdd === 5, `new person appears in the circle (${peopleAfterAdd})`)

  await page.getByLabel('Search people').fill('Test Neighbour')
  await page.waitForTimeout(250)
  await page.locator('.person-card').first().click()
  await page.getByRole('button', { name: 'Edit Test Neighbour' }).click()
  await page.getByLabel('A note about them').fill('Brings round the post and the milk.')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await waitToastGone()
  check(await page.getByText('Brings round the post and the milk.').isVisible(), 'person notes update')
  await page.getByRole('button', { name: 'Edit Test Neighbour' }).click()
  await page.getByRole('button', { name: 'Remove person' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await waitToastGone()
  await page.getByLabel('Search people').fill('Test Neighbour')
  await page.waitForTimeout(250)
  check((await page.locator('.person-card').count()) === 0, 'deleted person leaves the circle')

  // Attach a note to Demo-A and see it on her profile.
  await nav('Moments')
  await page.getByRole('button', { name: 'Write a note' }).click()
  await page.getByLabel(/What would you like to remember/).fill('She likes the blue chair by the window.')
  await page.locator('.sheet .chip', { hasText: 'Demo-A' }).click()
  await page.getByRole('button', { name: 'Save note' }).click()
  await waitToastGone()
  check(await page.getByText('She likes the blue chair').first().isVisible(), 'new note appears on timeline')

  await nav('People')
  await page.getByLabel('Search people').fill('Demo-A')
  await page.waitForTimeout(250)
  await page.locator('.person-card').first().click()
  check(await page.getByText('She likes the blue chair by the window.').isVisible(), 'note is linked to Demo-A')
  check(await page.getByText('3', { exact: true }).first().isVisible(), 'Demo-A now has 3 memories')
  await page.getByText('She likes the blue chair by the window.').click()
  await page.getByRole('button', { name: 'Remove this moment' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await waitToastGone()
  await page.locator('.sheet').waitFor({ state: 'detached' }).catch(() => {})
  const leftover = await page.locator('.memory-card', { hasText: 'She likes the blue chair' }).count()
  check(leftover === 0, 'note is removed')
  await page.getByRole('button', { name: 'Back' }).click()

  // Settings, export, clear demo, restore.
  await nav('Settings')
  const aiStatus = page.getByText(/Quiet local mode|Connected to Cloudflare AI/)
  await aiStatus.waitFor({ timeout: 10_000 })
  const aiStatusText = (await aiStatus.textContent())?.trim()
  check(Boolean(aiStatusText), `AI status is reported (${aiStatusText})`)
  await page.getByRole('button', { name: 'Model details' }).click()
  check(await page.getByText('whisper-large-v3-turbo').isVisible(), 'model details expand')
  await page.getByRole('button', { name: 'Hide model details' }).click()
  check(
    await page.getByText(/Live captions are not used/).isVisible(),
    'settings disclose exactly what leaves the device',
  )
  check(
    await page.getByText(/not a medical device/).isVisible(),
    'settings include the medical disclaimer',
  )

  // Leaving the mirror while the camera is still opening must release the
  // stream once it resolves, rather than leaving the camera on in the background.
  await context.grantPermissions(['camera'], { origin: base })
  await nav('Mirror')
  const cameraButton = page.getByRole('button', { name: 'Turn on the mirror' })
  if (await cameraButton.isVisible().catch(() => false)) {
    await cameraButton.click({ timeout: 3_000 }).catch(() => undefined)
  }
  await page.waitForFunction(() => window.__mmGetUserMediaCalls > 0, null, { timeout: 5000 })
  await nav('Moments')
  await page.waitForTimeout(1800)
  const camera = await page.evaluate(() => {
    const streams = window.__mmCameraStreams ?? []
    return {
      streams: streams.length,
      liveTracks: streams.reduce(
        (count, stream) =>
          count + stream.getTracks().filter((track) => track.readyState === 'live').length,
        0,
      ),
    }
  })
  check(
    camera.streams > 0 && camera.liveTracks === 0,
    `leaving the mirror stops a pending camera (${camera.streams} stream, ${camera.liveTracks} live tracks)`,
  )
  await nav('Settings')

  const unconsentedFace = await page.evaluate(async () => {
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
    const person = people.find((candidate) => !candidate.consentAt)
    if (!person) {
      db.close()
      return null
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction('faces', 'readwrite')
      tx.objectStore('faces').add({
        id: 'backup-consent-face',
        personId: person.id,
        embedding: Array(128).fill(0),
        embeddingVersion: 2,
        thumbnail: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
        createdAt: Date.now(),
      })
      tx.oncomplete = () => resolve(undefined)
      tx.onerror = () => reject(tx.error)
    })
    db.close()
    return person.name
  })
  check(Boolean(unconsentedFace), `backup check has an unconsented face (${unconsentedFace})`)

  const downloadPromise = page
    .waitForEvent('download', { timeout: 15_000 })
    .catch(() => null)
  await page.getByRole('button', { name: /Export a backup/ }).click()
  const download = await downloadPromise
  const downloadPath = download ? await download.path() : null
  check(Boolean(downloadPath), 'backup downloads as a JSON file')
  check(
    Boolean(download && download.suggestedFilename().endsWith('.json')),
    'backup filename ends in .json',
  )

  await waitToastGone()
  await page.getByRole('button', { name: /Clear the demo library/ }).click()
  await waitToastGone()
  const stats = await page.locator('.card .grid .display').allTextContents()
  check(stats[0] === '0' && stats[1] === '0', `demo library clears (people ${stats[0]}, memories ${stats[1]})`)

  if (downloadPath) {
    const restorePath = path.join(tmpdir(), 'memorymirror-e2e-backup.json')
    const backup = JSON.parse(await readFile(downloadPath, 'utf8'))
    check(
      Array.isArray(backup.faces) && backup.faces.length === 0,
      `backup omits unconsented faces (${backup.faces?.length ?? 'missing'})`,
    )

    // A backup with no version must be rejected before it wipes the library.
    const noVersionPath = path.join(tmpdir(), 'memorymirror-e2e-no-version.json')
    const noVersion = { ...backup }
    delete noVersion.version
    await writeFile(noVersionPath, JSON.stringify(noVersion))
    await page.locator('input[type=file]').setInputFiles(noVersionPath)
    await page.locator('.toast').getByText(/different version/).waitFor()
    check(true, 'a backup with no version is rejected')
    await waitToastGone()

    // A hand-edited or older backup must not reintroduce a face without consent.
    const unconsented = Array.isArray(backup.people)
      ? backup.people.find((person) => !person.consentAt)
      : undefined
    if (unconsented) {
      backup.faces = [
        {
          id: 'restore-consent-face',
          personId: unconsented.id,
          embedding: Array(128).fill(0),
          embeddingVersion: 2,
          thumbnail: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
          createdAt: Date.now(),
        },
      ]
    }

    // Older backups can omit fields that the current UI expects.
    const partialPerson = Array.isArray(backup.people) ? backup.people[0] : undefined
    if (partialPerson) {
      backup.people[0] = { id: partialPerson.id, name: partialPerson.name }
    }
    const partialMemory = Array.isArray(backup.memories) ? backup.memories[0] : undefined
    if (partialMemory) {
      backup.memories[0] = { id: partialMemory.id, title: 'Older backup moment' }
    }
    backup.settings = { id: 'app', recognitionThreshold: 0.5 }

    await writeFile(restorePath, JSON.stringify(backup))
    await page.locator('input[type=file]').setInputFiles(restorePath)
    await page.waitForTimeout(900)
    const restored = await page.locator('.card .grid .display').allTextContents()
    check(
      restored[0] === '4' && restored[1] === '8',
      `backup restores people and memories (people ${restored[0]}, memories ${restored[1]})`,
    )
    const restoredFaces = await page.evaluate(async () => {
      const request = indexedDB.open('memorymirror')
      const db = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      const count = await new Promise((resolve, reject) => {
        const req = db.transaction('faces').objectStore('faces').count()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      db.close()
      return count
    })
    check(restoredFaces === 0, `restore drops unconsented faces (${restoredFaces})`)

    if (partialMemory) {
      const restoredMemory = await page.evaluate(async (id) => {
        const request = indexedDB.open('memorymirror')
        const db = await new Promise((resolve, reject) => {
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
        const memory = await new Promise((resolve, reject) => {
          const req = db.transaction('memories').objectStore('memories').get(id)
          req.onsuccess = () => resolve(req.result)
          req.onerror = () => reject(req.error)
        })
        db.close()
        return memory
      }, partialMemory.id)
      check(
        Boolean(
          restoredMemory &&
            Array.isArray(restoredMemory.highlights) &&
            Array.isArray(restoredMemory.followUps) &&
            Array.isArray(restoredMemory.tags) &&
            typeof restoredMemory.summary === 'string' &&
            typeof restoredMemory.createdAt === 'number',
        ),
        'restore fills missing memory fields',
      )

      await nav('Moments')
      await page.getByText('Older backup moment').waitFor()
      check(true, 'a partial backup memory renders without crashing')
      await nav('Settings')
    }
  }

  await shot('23-settings-restored')

  // Erase everything and return to onboarding.
  await page.getByRole('button', { name: 'Erase all data on this device' }).click()
  await page.getByRole('button', { name: 'Erase', exact: true }).click()
  await page.getByRole('heading', { name: /Keep the people you love/i }).waitFor({ timeout: 10_000 })
  check(true, 'erasing all data returns to onboarding')
  await shot('24-erased-welcome')

  const overflow = await page.evaluate(() => ({
    body: document.body.scrollWidth,
    viewport: window.innerWidth,
  }))
  check(overflow.body === overflow.viewport, `no horizontal overflow (${overflow.body}/${overflow.viewport})`)
} catch (error) {
  failures++
  console.error('Test aborted:', error)
  await shot('29-ui-test-failure').catch(() => {})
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

console.log(failures === 0 ? '\nUI test passed.' : `\nUI test finished with ${failures} failure(s).`)
process.exitCode = failures === 0 ? 0 : 1
