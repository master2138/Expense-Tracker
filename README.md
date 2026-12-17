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

## What works now (Phase 0–1, part)

- Installable, works offline (service worker and manifest)
- Quick add with an amount keypad, expense/income, payee, category, account, date, note and a one-off flag
- Remembers your last category and account; auto-category from payee memory, then keyword rules (`src/logic.ts`)
- Home: monthly total, daily bars, "a usual day" (the median of the last 30 days with spending, leaving out bills and one-offs), category breakdown, search, and month switching
- Hide-amounts toggle
- Home-screen shortcut that opens Add (`/?add=1`)
- Amounts are stored as integer paise

## Next

See the build plan: accounts screen, CSV export, templates, lent & borrowed, bills, net worth, encrypted backup, and imports.

## Code map

| File | Purpose |
| --- | --- |
| `src/db.ts` | Dexie schema (every table from the plan), default seed data, persistence request |
| `src/money.ts` | Converts between paise and rupees, and formats amounts |
| `src/logic.ts` | Auto-category rules and the "usual day" calculation |
| `src/Home.tsx` | Home screen |
| `src/AddSheet.tsx` | Add/edit sheet with the keypad |
