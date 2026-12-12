import { chromium } from 'playwright'

/**
 * Launch Playwright's bundled Chromium, or the browser at CHROME_PATH when a
 * CI machine keeps it elsewhere. No machine-specific paths live in the repo.
 */
export function launchBrowser(options = {}) {
  return chromium.launch({
    ...options,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  })
}
