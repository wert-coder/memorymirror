import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/fraunces'
import './index.css'
import App from './App'

// When a new service worker takes over, load the matching page bundle once.
// Without this an installed PWA can keep running an old build for days.
if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller)
  let reloading = false
  const reloadWhenSafe = () => {
    if (reloading) return
    // Never interrupt an open sheet: it may be a recording in progress.
    if (document.querySelector('.sheet')) {
      window.setTimeout(reloadWhenSafe, 2_000)
      return
    }
    reloading = true
    window.location.reload()
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) reloadWhenSafe()
  })
  void navigator.serviceWorker.ready.then((registration) => {
    const checkForUpdate = () => {
      if (!document.hidden) void registration.update().catch(() => undefined)
    }
    checkForUpdate()
    document.addEventListener('visibilitychange', checkForUpdate)
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
