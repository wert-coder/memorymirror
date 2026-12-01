import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const fallbackChromium =
  '/Users/anup/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'
const executablePath =
  process.env.CHROME_PATH || (existsSync(fallbackChromium) ? fallbackChromium : undefined)

const svg = await readFile(path.join(root, 'public/icons/icon-512.svg'), 'utf8')
const browser = await chromium.launch({ executablePath })
const page = await browser.newPage()

async function render(size, file, { square = false } = {}) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<!doctype html><style>
      html, body { margin: 0; width: 100%; height: 100%; }
      body { background: ${square ? '#070b14' : 'transparent'}; }
      svg { display: block; width: ${size}px; height: ${size}px; }
    </style>${svg}`,
  )
  const target = path.join(root, 'public/icons', file)
  await page.screenshot({
    path: target,
    omitBackground: !square,
    clip: { x: 0, y: 0, width: size, height: size },
  })
  console.log('wrote', path.relative(root, target))
}

await render(192, 'icon-192.png')
await render(512, 'icon-512.png')
await render(180, 'apple-touch-icon.png', { square: true })
await render(512, 'icon-maskable-512.png', { square: true })

await browser.close()
