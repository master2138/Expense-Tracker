import qrcode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import { APP_URL, guideFor, shareUrl, useInstall, type Browser, type Platform } from '../install'
import { Icon, PrimaryButton, Sheet, toast } from '../ui'

/** A QR code drawn as one SVG path; dark modules on a white tile so any camera can read it in either theme. */
export function QrCode({ text, size = 168 }: { text: string; size?: number }) {
  const { n, d } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const n = qr.getModuleCount()
    let d = ''
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`
    return { n, d }
  }, [text])
  const q = 4 // quiet zone
  return (
    <svg role="img" aria-label={`QR code for ${text}`} width={size} height={size} viewBox={`${-q} ${-q} ${n + 2 * q} ${n + 2 * q}`}
      className="rounded-xl" shapeRendering="crispEdges">
      <rect x={-q} y={-q} width={n + 2 * q} height={n + 2 * q} fill="#fff" />
      <path d={d} fill="#111" />
    </svg>
  )
}

const ALL: { label: string; platform: Platform; browser: Browser }[] = [
  { label: 'iPhone / iPad', platform: 'ios', browser: 'safari' },
  { label: 'Android', platform: 'android', browser: 'chrome' },
  { label: 'Windows, Linux, ChromeOS', platform: 'desktop', browser: 'chrome' },
  { label: 'Mac', platform: 'mac', browser: 'safari' },
]

function Steps({ platform, browser }: { platform: Platform; browser: Browser }) {
  const g = guideFor(platform, browser)
  return (
    <div>
      <p className="text-sm font-semibold">{g.title}</p>
      <ol className="mt-2 space-y-2">
        {g.steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-sm">
            <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-card2 text-xs font-semibold" aria-hidden="true">{i + 1}</span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      {g.note && <p className="mt-2 text-xs text-mut">{g.note}</p>}
    </div>
  )
}

function ShareLink() {
  const url = shareUrl()
  const canShare = typeof navigator.share === 'function'
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast('Link copied') } catch { toast('Couldn’t copy. Long-press the link to copy it.') }
  }
  const share = async () => {
    try { await navigator.share({ title: 'Ledger', text: 'A private expense tracker that keeps everything on your phone.', url }) } catch { /* closed the share sheet */ }
  }
  return (
    <div className="mt-4 border-t border-line pt-4">
      <p className="text-sm font-semibold">Put it on another device</p>
      <p className="mt-1 text-xs text-mut">Scan with the phone's camera, or send the link. Each device keeps its own entries.</p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <QrCode text={url} />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="break-all rounded-xl bg-card2 px-3 py-2 font-mono text-xs" data-testid="install-url">{url}</p>
          <div className="flex gap-2">
            <button onClick={copy} className="press flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm"><Icon name="copy" size={16} />Copy link</button>
            {canShare && <button onClick={share} className="press flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm"><Icon name="share" size={16} />Share</button>}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Everything about installing: one-tap button, or steps for this browser, plus other devices. */
export function InstallPanel() {
  const st = useInstall()
  const [others, setOthers] = useState(false)
  const onInstall = async () => {
    const r = await st.install()
    if (r === 'accepted') toast('Installed. Find Ledger with your apps.')
  }

  let top
  if (st.installed) {
    top = (
      <p className="flex items-center gap-2 text-sm">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-grn/15 text-grn"><Icon name="check" size={16} /></span>
        Ledger is installed on this device.
      </p>
    )
  } else if (st.framed) {
    top = (
      <div className="space-y-3 text-sm">
        <p>You're looking at a preview, and browsers can't install from a preview. Open Ledger's own page, then install it from there.</p>
        <a href={APP_URL} target="_blank" rel="noopener noreferrer" className="press block w-full rounded-2xl bg-acc py-3.5 text-center font-semibold text-white">Open Ledger's page</a>
      </div>
    )
  } else if (st.canPrompt) {
    top = (
      <div className="space-y-3">
        <p className="text-sm text-mut">Add Ledger to this {st.mobile ? 'phone' : 'computer'}. It opens in its own window, works offline and keeps your entries here.</p>
        <PrimaryButton onClick={onInstall}><span className="inline-flex items-center gap-2"><Icon name="download" size={18} />Install Ledger</span></PrimaryButton>
      </div>
    )
  } else {
    top = (
      <div className="space-y-3">
        <p className="text-sm text-mut">Add Ledger to this device so it opens like an app and works offline. Your browser does this in a few taps:</p>
        <Steps platform={st.platform} browser={st.browser} />
      </div>
    )
  }

  return (
    <div>
      {top}
      <button onClick={() => setOthers((v) => !v)} aria-expanded={others}
        className="press mt-4 flex w-full items-center justify-between text-sm text-acc">
        Steps for other devices <Icon name={others ? 'chevronL' : 'chevronR'} size={16} className={others ? '-rotate-90' : 'rotate-90'} />
      </button>
      {others && (
        <div className="anim-fade mt-3 space-y-4">
          {ALL.map((o) => <Steps key={o.label} platform={o.platform} browser={o.browser} />)}
        </div>
      )}
      <ShareLink />
    </div>
  )
}

export function InstallSheet({ onClose }: { onClose: () => void }) {
  return <Sheet title="Install Ledger" onClose={onClose}><div className="px-1 pb-2"><InstallPanel /></div></Sheet>
}

/** A gentle nudge on Home, only where installing is possible and not yet done. */
export function InstallHint({ onDismiss }: { onDismiss: () => void }) {
  const st = useInstall()
  const [open, setOpen] = useState(false)
  if (st.installed || st.framed || !(st.canPrompt || st.mobile)) return null
  const onTap = async () => {
    if (st.canPrompt) {
      const r = await st.install()
      if (r === 'accepted') toast('Installed. Find Ledger with your apps.')
    } else setOpen(true)
  }
  return (
    <>
      <div className="anim-rise mx-4 mt-4 flex items-center gap-3 rounded-2xl border border-line bg-gradient-to-br from-sun to-card p-4">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-card2 text-acc" aria-hidden="true"><Icon name="phone" size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Keep Ledger on your home screen</p>
          <p className="text-xs text-mut">Opens like an app and works offline.</p>
        </div>
        <button onClick={onTap} className="press rounded-xl bg-acc px-3 py-2 text-sm font-semibold text-white">Install</button>
        <button onClick={onDismiss} aria-label="Hide install tip" className="press -mr-1 grid h-8 w-8 place-items-center rounded-full text-mut"><Icon name="close" size={16} /></button>
      </div>
      {open && <InstallSheet onClose={() => setOpen(false)} />}
    </>
  )
}
