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
| Home | This month's spend, "a usual day", today, budget left and safe-to-spend per day, this week's bars, top categories, recent entries |
| Activity | Search (shop, note, category, account or amount), type/category/account filters, month swipe, day-grouped list |
| + (Add) | Keypad-first sheet: amount, payee suggestions, auto-category, account, Today/Yesterday/pick date, note and one-off under "More". Physical keyboard works too |
| Insights | Month summary vs last month, day-by-day bars with the usual-day line, category donut with budgets, plain-language highlights |
| Settings | Dark/light/system theme, hide amounts, monthly and per-category budgets, edit categories and accounts, CSV export, JSON backup and restore, erase |

Amounts are stored as integer paise. Everything stays in IndexedDB on the device; nothing is uploaded.

`standalone/index.html` is the earlier single-file version, kept for reference. It needs no build step.

## Next

See the build plan: templates, lent & borrowed, bills, net worth, encrypted backup, and imports.

## Code map

| File | Purpose |
| --- | --- |
| `src/db.ts` | Dexie schema (every table from the plan), default seed data, persistence request |
| `src/money.ts` | Converts between paise and rupees, and formats amounts |
| `src/logic.ts` | Auto-category rules and the "usual day" calculation |
| `src/hooks.ts` | Shared data hooks (settings, catalog, month entries, budgets), date helpers, swipe |
| `src/ui.tsx` | Shared components: icons, cards, chips, sheet, transaction list, toast |
| `src/App.tsx` | App shell, bottom tabs, theme |
| `src/screens/` | Home, Activity, AddSheet, Insights, Settings |
| `src/charts/` | Hand-written SVG daily bars and donut, insight calculations |
| `src/backup.ts` | CSV export, JSON backup and restore |
