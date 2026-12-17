import { useEffect, useState } from 'react'

/** Where the full app lives. Shared links and QR codes point here. */
export const APP_URL = 'https://master2138.github.io/Expense-Tracker/'

/** Chromium's install prompt event (not in the standard DOM types). */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
let installedNow = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((f) => f())

// Listen from the moment this module loads: the browser may fire the event before React mounts.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // keep it for our own button instead of the browser's mini-bar
    deferred = e as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installedNow = true
    notify()
  })
}

export type Platform = 'ios' | 'android' | 'mac' | 'desktop'
export type Browser = 'safari' | 'chrome' | 'edge' | 'firefox' | 'samsung' | 'other'

export interface InstallState {
  /** Running as an installed app (home screen / dock / start menu). */
  installed: boolean
  /** The browser handed us an install prompt: one tap installs. */
  canPrompt: boolean
  /** Inside a frame (e.g. a preview page), where browsers will not install. */
  framed: boolean
  platform: Platform
  browser: Browser
  mobile: boolean
}

function detect(): Omit<InstallState, 'canPrompt'> {
  const ua = navigator.userAgent
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const android = /Android/i.test(ua)
  const platform: Platform = ios ? 'ios' : android ? 'android' : /Macintosh/.test(ua) ? 'mac' : 'desktop'
  const browser: Browser =
    /SamsungBrowser/.test(ua) ? 'samsung'
    : /Edg(A|iOS)?\//.test(ua) ? 'edge'
    : /Firefox|FxiOS/.test(ua) ? 'firefox'
    : /Chrome|CriOS/.test(ua) ? 'chrome'
    : /Safari/.test(ua) ? 'safari'
    : 'other'
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  let framed = false
  try { framed = window.self !== window.top } catch { framed = true }
  return { installed: standalone || installedNow, framed, platform, browser, mobile: ios || android }
}

export function useInstall(): InstallState & { install: () => Promise<'accepted' | 'dismissed' | 'unavailable'> } {
  const [, bump] = useState(0)
  useEffect(() => {
    const f = () => bump((n) => n + 1)
    listeners.add(f)
    return () => { listeners.delete(f) }
  }, [])
  const install = async () => {
    const ev = deferred
    if (!ev) return 'unavailable' as const
    deferred = null // a prompt can only be used once
    await ev.prompt()
    const { outcome } = await ev.userChoice
    notify()
    return outcome
  }
  return { ...detect(), canPrompt: !!deferred, install }
}

/** The link to share: this page when it is the real hosted app, otherwise the canonical address. */
export function shareUrl(): string {
  const here = location.href.split(/[?#]/)[0]
  return /^https:/.test(here) && !/localhost|127\.0\.0\.1/.test(here) && !detect().framed ? here : APP_URL
}

export interface Guide { title: string; steps: string[]; note?: string }

/** Step-by-step install instructions for browsers that give no install prompt. */
export function guideFor(platform: Platform, browser: Browser): Guide {
  if (platform === 'ios') {
    return browser === 'safari'
      ? { title: 'On iPhone or iPad (Safari)', steps: ['Tap the Share button (the square with an arrow) in the toolbar.', 'Scroll down and tap “Add to Home Screen”.', 'Tap “Add”. Ledger appears on your home screen.'] }
      : { title: 'On iPhone or iPad', steps: ['Tap the Share button (in Chrome and Edge it sits next to the address bar).', 'Tap “Add to Home Screen”, then “Add”.'], note: 'If you don’t see “Add to Home Screen”, open this link in Safari and try there.' }
  }
  if (platform === 'android') {
    return browser === 'firefox'
      ? { title: 'On Android (Firefox)', steps: ['Tap the menu (⋮).', 'Tap “Install” or “Add to Home screen”.', 'Confirm. Ledger appears with your apps.'] }
      : browser === 'samsung'
        ? { title: 'On Android (Samsung Internet)', steps: ['Tap the menu (☰) at the bottom.', 'Tap “Add page to” → “Home screen”, or the install icon in the address bar.', 'Confirm.'] }
        : { title: 'On Android', steps: ['Tap the browser menu (⋮).', 'Tap “Install app” or “Add to Home screen”.', 'Confirm. Ledger appears with your apps.'] }
  }
  if (platform === 'mac' && browser === 'safari') {
    return { title: 'On Mac (Safari)', steps: ['In the menu bar, choose File → “Add to Dock…”.', 'Click “Add”. Ledger opens in its own window from the Dock.'], note: 'Needs a recent macOS. On older versions, use Chrome or Edge.' }
  }
  if (browser === 'firefox') {
    return { title: 'On a computer (Firefox)', steps: ['Firefox on computers may not offer an install option.', 'Open this link in Chrome, Edge or Safari, then install from there.'], note: 'You can still use Ledger in Firefox as a normal tab and bookmark it.' }
  }
  return { title: 'On a computer (Chrome or Edge)', steps: ['Look for the install icon at the right end of the address bar and click it.', 'Or open the browser menu (⋮ or …) and choose the option to install Ledger as an app.', 'Click “Install”. Ledger opens in its own window.'] }
}
