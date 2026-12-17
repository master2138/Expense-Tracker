# Ledger

A private, offline-first expense tracker you can install on your phone. Every entry is stored on your device in IndexedDB. There is no server, no account and no analytics.

## Stack

React + TypeScript + Vite · Tailwind CSS · Dexie (IndexedDB) · vite-plugin-pwa

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
npm run preview  # serve the build locally
```

To install it on a phone, deploy `dist/` to any static host that serves over HTTPS (Cloudflare Pages, Vercel, Netlify). Open the site, then use "Add to Home screen".

## Screens

| Tab | What it does |
| --- | --- |
| Home | A greeting, this week or month with bars against "a usual day", a plain-language line on today, income, net worth, bills coming up, who owes whom, top categories and the latest entries |
| Activity | Search (shop, note, category, account or amount), type/category/account filters, month swipe, day-grouped list |
| + (Add) | Keypad-first sheet: amount, payee suggestions, auto-category, account, Today/Yesterday/pick date, note and one-off under "More". Physical keyboard works too |
| Insights | Month summary vs last month, day-by-day bars with the usual-day line, category donut with budgets, plain-language highlights |
| Money | Three views: **Net worth** (accounts, set balance, move money, a line chart over time), **People** (lent and borrowed, part repayments, forgive), **Bills** (bills, EMIs, cards and subscriptions with due days, mark paid, optional auto-log on the due day) |
| Settings (gear on Home) | Your name, dark/light/system theme, hide amounts, monthly and per-category budgets, edit categories and accounts, CSV export, JSON backup and restore, erase |

Amounts are stored as integer paise. Everything stays in IndexedDB on the device; nothing is uploaded.

`standalone/index.html` is the earlier single-file version, kept for reference. It needs no build step.

## Install it on any device

Open **https://master2138.github.io/Expense-Tracker/** (once GitHub Pages is on), then:

| Device | How |
| --- | --- |
| Android (Chrome, Edge) | Tap **Install** on the tip on Home, or in Settings → *Install the app*. Or browser menu ⋮ → *Install app* |
| iPhone / iPad | In Safari: Share button → *Add to Home Screen* → *Add* |
| Windows, Linux, ChromeOS (Chrome, Edge) | **Install Ledger** in Settings, or the install icon at the right of the address bar |
| Mac | Safari: File → *Add to Dock*. Or use Chrome or Edge as above |

Settings → *Install the app* shows the right steps for the browser you're in, a one-tap button where the browser allows it, and a QR code and link for setting it up on another device. After the first visit Ledger works offline. Each device keeps its own entries; move them with Export backup → Restore.

## Live site

Every push to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`). Turn Pages on once: repo Settings → Pages → Source: **GitHub Actions**.

## Security

- No accounts, servers, analytics or third-party code at runtime. Entries live only in the browser's IndexedDB.
- Production builds carry a strict Content Security Policy (`script-src 'self'`, no inline scripts, no outside connections).
- Backups are checked field by field before restore; a damaged or tampered file is refused and nothing is replaced. Unknown fields are dropped. Files over 25 MB are refused.
- CSV export guards against spreadsheet formula injection.
- `npm audit` reports 0 vulnerabilities (a patched `glob` is pinned via `overrides`).

## Next

See the build plan: templates, encrypted backup, and imports. Lent & borrowed, bills and net worth are done.

## Code map

| File | Purpose |
| --- | --- |
| `src/db.ts` | Dexie schema (every table from the plan), default seed data, persistence request |
| `src/money.ts` | Converts between paise and rupees, and formats amounts |
| `src/logic.ts` | Auto-category rules and the "usual day" calculation |
| `src/ledger.ts` | Pure, tested maths: account and person balances, net worth over time, bill due dates |
| `src/autolog.ts` | Logs auto-log bills once on their due day |
| `src/voice.ts` | The plain-language sentences (greeting, today, week, budget) |
| `src/hooks.ts` | Shared data hooks (settings, catalog, month entries, budgets), date helpers, swipe |
| `src/ui.tsx` | Shared components: icons, cards, chips, sheet, transaction list, toast |
| `src/App.tsx` | App shell, bottom tabs, theme |
| `src/screens/` | Home, Activity, AddSheet, Insights, MoneyHub (NetWorth, People, Bills), EntrySheet, Settings |
| `src/charts/` | Hand-written SVG daily bars and donut, insight calculations |
| `src/backup.ts` | CSV export, JSON backup and restore with strict validation |
| `src/install.ts` | Install prompt, platform detection, per-browser install steps |
| `src/screens/Install.tsx` | Install card, Home tip, QR code and share link |
