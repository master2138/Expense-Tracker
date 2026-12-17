# Ledger: plan to finish every part

Written 17 Dec 2026. Live app: https://master2138.github.io/Expense-Tracker/

This plan picks up from the original build plan (12 Dec 2026) and lists everything still to build, in order. Each part says what you will see, how it is built, how it is tested, and when it counts as done. Time estimates are rough guesses for one person working with Claude, not promises.

---

## Where things stand

| Original phase | Status |
| --- | --- |
| 0. Setup | ✅ Done. Vite + React + TS + Tailwind + Dexie + PWA; installs and works offline; live on GitHub Pages with auto-deploy |
| 1. Core ledger | ✅ Done. Quick add, categories, accounts, Activity search/filter, week/month charts, "a usual day", hide amounts, themes, CSV export |
| 2. Fast logging | 🟡 Mostly done. Payee memory, auto-category rules, last-used account/category, "Add expense" home-screen shortcut. **Missing: templates** |
| 3. Money relationships | ✅ Done. Lent & borrowed, bills & EMIs with "Coming up" and auto-log, net worth with chart |
| 4. Backup & import | 🟡 Partly done. JSON backup/restore with strict checks. **Missing: encryption, Google Drive, imports, backup reminders** |
| 5. Extras | 🟡 Mostly done. Budgets, editable categories, insights. **Missing: split payments, net-worth snapshots** |
| 6. Polish & launch | 🟡 Started. Animations, install guide, QR code, security audit. **Missing: tests in the repo, onboarding, accessibility pass, privacy page, speed, real-phone checks, app lock** |
| 7. Android app | ⬜ Not started |

---

## The order, at a glance

| Step | Part | Why this order | Estimate |
| --- | --- | --- | --- |
| A | Tests in the repo + CI | Protects every later change from breaking what works | 1 session |
| B | Backup reminders + storage health | Cheapest protection against losing data | 1 session |
| C | Encrypted backups | Backup files are readable by anyone today | 1–2 sessions |
| D | App lock (PIN) | Stops someone holding your phone | 1–2 sessions |
| E | Templates | Finishes "log a spend in under 5 seconds" | 1 session |
| F | Split payments | Most-requested gap in the reference app | 1–2 sessions |
| G | Import (generic CSV, then other apps) | Lets people bring their history | 2–3 sessions |
| H | Net-worth snapshots + investment values | Chart stays right when values change | 1–2 sessions |
| I | Onboarding | Good first five minutes | 1 session |
| J | Accessibility, speed, clean-up | Quality before wider sharing | 2 sessions |
| K | Privacy page + name check | Needed before telling strangers about it | 1 session + your time |
| L | Google Drive backup (optional) | Needs a Google Cloud project you own | 2–3 sessions |
| M | Real-phone test round | Browsers on real phones differ from test browsers | Your time, ~1 hour |
| N | Android app (Capacitor) + Play Store (optional) | Notifications and a widget need a real app | 3–5 sessions + review time |

A "session" is one focused working block with Claude, roughly 1–3 hours.

---

## A. Tests in the repo + CI

**Why:** today the 6 unit tests, the 24-step QA script and the 25-step audit live in a temporary folder that disappears with this session. Nothing stops a future change from breaking the app.

**Build:**
1. Add `tests/unit/` (ledger maths, voice sentences, backup validation, paise rounding) using Vitest.
2. Add `tests/e2e/` with Playwright: first run, add/edit/delete, Activity, Insights, net worth, people, bills, settings, backup → erase → restore, install card, offline, hostile backups, 360 px no-overflow in both themes.
3. Add `npm test` and `npm run e2e` scripts.
4. Change `.github/workflows/deploy.yml`: run type-check, lint, unit and e2e tests before building; **don't deploy if anything fails**.

**Done when:** a push with a deliberately broken sum fails CI and the live site stays on the last good version.

---

## B. Backup reminders + storage health

**You'll see:** a gentle card on Home ("Last backup 21 days ago. Save one now?") and in Settings the date of the last backup and whether the browser has promised to keep your data.

**Build:**
1. Save `lastBackupAt` in settings when an export or backup succeeds.
2. Show the reminder after 14 days (setting: 7 / 14 / 30 / never), only when there are new entries since the last backup.
3. On iPhone, when not installed, explain that Safari may clear website data after a period of no use and suggest installing. (The exact period isn't confirmed; the original plan guessed around 7 days. Check Apple/WebKit docs before stating a number.)

**Tests:** reminder appears and disappears with the right dates; never shows on a fresh install.

---

## C. Encrypted backups

**You'll see:** "Protect this backup with a passphrase" when saving; restoring asks for it. Unencrypted backups still restore.

**Build:**
1. `src/crypto.ts`: derive a key from the passphrase with PBKDF2 (Web Crypto, SHA-256, high iteration count, random 16-byte salt), encrypt the JSON with AES-GCM (random 12-byte IV).
2. File format: `{ app: "ledger", enc: "aes-gcm", kdf: { name, iterations, salt }, iv, data }`, all base64.
3. Wrong passphrase → "That passphrase didn't open this backup." Nothing is replaced.
4. Passphrase strength hint; never stored anywhere.

**Tests:** round trip; wrong passphrase refused; tampered file refused (AES-GCM detects it); old plain backups still work.

**Risk:** a forgotten passphrase means the backup can't be opened. The screen says so plainly.

---

## D. App lock (PIN)

**You'll see:** Settings → "Lock with a PIN". When on, Ledger asks for a 4–6 digit PIN when opened and after 1 / 5 / 15 minutes in the background. Optional fingerprint/face unlock where the device supports it.

**Build:**
1. Store only a salted PBKDF2 hash of the PIN, never the PIN.
2. Lock screen covers the app before any amounts render; "Hide amounts" turns on automatically while locked.
3. Fingerprint/face: WebAuthn platform authenticator (passkey stored on the device only). Support differs by browser, so it stays optional with the PIN as fallback.
4. Slow down after 5 wrong tries (30 s, then longer).
5. "Forgot PIN" → the only way back is "Erase and restore from backup".

**Important limit:** a PIN lock stops someone tapping through your phone. It does **not** encrypt the database, so someone with developer tools on an unlocked computer could still read it. Full at-rest encryption is listed under "Later ideas" because it makes search slower and a forgotten PIN would lose everything.

**Tests:** lock appears on open and after the timeout; wrong PIN refused; no amount is visible in the page before unlocking.

---

## E. Templates (one-tap repeat spends)

**You'll see:** a row of chips at the top of Add, such as "Milk ₹60", "Fuel ₹500", "Rent ₹18,000". One tap fills everything; tap Save. Long-press a chip to edit or delete it. "Save as template" in the Add sheet.

**Build:** the `templates` table already exists (no data change). Add `src/screens/templates/` (chips, editor), sort by most used, and allow up to 12.

**Tests:** create → use → edit → delete; a template spend logs in 2 taps.

---

## F. Split payments

**You'll see:** in Add, "Split with…". Pick friends and how to split (equally, by amount, or by share). Example: you paid ₹1,200 for dinner with Ravi and Asha, split equally.

**How it's recorded:**
- An expense of **your share** (₹400) counts in your spending.
- A **lend** of ₹400 to Ravi and ₹400 to Asha shows in People.
- All three are linked by a `splitId`, so editing or deleting one updates the whole group.
- Your account goes down by the full ₹1,200.

**Data change:** Dexie version 2 adds `splitId` to transactions (index). Old data upgrades automatically; backups include the new field (update backup checks).

**Tests:** totals, People balances, deleting the group, rounding (₹100 split 3 ways = 33.34 / 33.33 / 33.33, summing exactly).

---

## G. Import

**Step 1, generic CSV (works with any bank or app export):**
1. Pick a file → preview the first rows → match columns (date, amount, type or debit/credit, category, account, note) with guesses filled in.
2. Choose the date format (DD/MM/YYYY vs MM/DD/YYYY) and see sample dates read back.
3. Unknown categories and accounts: create them, or map them to existing ones.
4. Duplicate check (same date + amount + payee) with "skip duplicates" on by default.
5. Import as `source: "import"` with an "Undo this import" button.

**Step 2, presets for Money Manager, Monefy and Bluecoins:** column mappings saved as presets. **Needs real sample exports from you**; their formats aren't documented here and may change.

**Tests:** sample files for each format, Excel's BOM, commas inside quotes, Indian number formats (1,23,456.50), negative amounts, 10,000-row file stays responsive.

---

## H. Net-worth snapshots + investment values

**Why:** today "Set balance" changes an account's opening balance, which also rewrites its past on the chart. Investments go up and down without a transaction.

**Build:**
1. "Update value" for savings/investment accounts records a dated valuation instead of changing the opening balance.
2. Write one `netWorthSnapshots` row per day when the app opens (table already exists).
3. Chart uses snapshots + valuations, so history stays as it was.

**Tests:** past points don't move after a value update; one snapshot per day.

---

## I. Onboarding

**You'll see (first run only, skippable, 3 short steps):** "What should we call you?" → "Where do you keep money?" (tick Cash, Bank, Card; optional balances) → "A monthly budget?" (optional) → install tip.

**Done when:** a new user logs their first spend within a minute of opening the app.

---

## J. Accessibility, speed, clean-up

1. **Accessibility:** screen-reader labels on every chart (with a text summary), focus order in sheets, 44 px touch targets, colour contrast checked in both themes, works at 200 % text size.
2. **Speed:** split the app so Insights, Money and Settings load when opened (the first load is about 520 KB today); target a fast first open on a mid-range Android phone.
3. **Clean-up:** fix the 13 lint warnings; remove the old `standalone/` copy if you don't need it.

---

## K. Privacy page + name check

1. A short `privacy.html`, linked from Settings: what's stored (on your device only), what's sent (nothing), backups, how to erase.
2. **Name:** "Ledger" is a common word and may clash with other products (for example, a well-known crypto wallet company uses that name). Pick a final name and check trademarks and app-store names before any public launch. **Your decision.**
3. **Law:** the original plan flagged India's DPDP Act 2023. Duties are lighter if you never receive personal data, which is the case today. **Not legal advice; confirm with a lawyer before a public launch.**

---

## L. Google Drive backup (optional)

**You'll see:** "Back up to Google Drive" with automatic weekly encrypted backups into a hidden app folder that only Ledger can see.

**Needs from you:** a Google Cloud project, an OAuth client ID for the site's address, and Google's app verification if many people will use it.

**Build:** Google Identity Services sign-in, Drive API `appDataFolder` scope, encrypted files only (uses part C). The security policy must allow Google's sign-in and Drive addresses; that is the only time Ledger would talk to another site.

**Decision:** worth it only if you want automatic backups; file backups (B + C) cover most needs.

---

## M. Real-phone test round (you)

A 1-hour checklist on your own phones:
- Android Chrome: install, flight mode, add 5 spends, reboot, everything still there.
- iPhone Safari: Add to Home Screen, same test.
- Backup → erase → restore on both, totals identical.
- Report anything odd with a screenshot.

---

## N. Android app (optional)

**Why:** a web app can't reliably send bill reminders when closed or add a home-screen widget. A real Android app can.

**Build:**
1. Wrap the same code with Capacitor; app ID, icons, splash.
2. Local notifications for bills ("Internet bill ₹799 due tomorrow") scheduled on the phone, with no server.
3. A simple home-screen widget (today's spend + Add button).
4. Signed release build; Play Store listing with screenshots and a privacy policy (part K).

**Needs from you:** a Google Play developer account (Google charges a one-time registration fee; check the current amount on Google's site) and the final app name.

**iPhone:** an App Store app needs a Mac and a paid Apple developer membership. The installed web app already works on iPhone, so this can wait.

---

## Decisions you need to make

| # | Decision | Needed before |
| --- | --- | --- |
| 1 | Final app name (and whether to keep "Ledger") | K, N |
| 2 | Google Drive backup: yes or no | L |
| 3 | Sample export files from Money Manager / Monefy / Bluecoins (if you use them) | G step 2 |
| 4 | Fingerprint/face unlock: yes or PIN only | D |
| 5 | Android app on the Play Store: yes or no | N |
| 6 | Keep or delete `standalone/index.html` | J |

---

## Later ideas (not planned yet)

- Full on-device database encryption (everything unreadable without the PIN).
- Recurring income (salary) like recurring bills.
- Multiple currencies for travel.
- Yearly review ("your 2026 in money").
- Receipt photos stored on the device.
- Shared household ledger. This would need syncing between devices, which conflicts with "nothing leaves the device", so only with end-to-end encryption.

---

## How each part gets built

For every part: write it → type-check and lint → unit and e2e tests → screenshots side by side → push to `main` → CI deploys → test on the live site → short note of what changed.
