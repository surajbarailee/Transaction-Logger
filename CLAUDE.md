# Nabil transaction logger

Personal Google Apps Script. Reads Nabil Bank alert emails (`txn-alert@nabilbank.com`) from Gmail
nightly and writes one row per transaction into the `Transactions` tab of a Google Sheet.
Single user, one bank. No web app, no server, no add-on.

## Runtime constraints

- Apps Script V8. Modern JS is fine; there is no module system, no `import`/`require`, no npm at runtime.
  **Every file shares one global scope** - `src/Code.js` can call `parseNabil` with no import, and a
  second extractor must not reuse a name already taken. Prefix per bank (`NABIL_TXN`, `nabilRemark`).
- ~6 minute execution cap per run.
- `GmailApp.search()` returns at most 50 threads unless given explicit `start, max` args.
- `@types/google-apps-script` is dev-only — for editor autocomplete, never uploaded.

## Layout

- `src/Code.js` - Gmail + Sheet plumbing: `sync`, `backfill`, `setup`, `reset`, `audit`, `test`. Bank-agnostic.
  `backfill()` uses the oldest row in the sheet as its cursor - do not give it separate state.
- `src/Nabil.js` - the Nabil extractor: search query, regex, `parseNabil(body)`, its fixtures.
  One file per bank; extractors are pure and touch no Google service.

## Workflow

Edit in `src/`, then `npm run push`. Run functions from the Apps Script editor in the browser
(`npm run open`). `clasp run` needs extra GCP project setup and is deliberately not configured.
`test()` is pure and also runnable under node with `Logger`/`GmailApp`/`SpreadsheetApp` stubbed.

## The invariant: dedupe on Message ID

The Gmail search window is 7 days, so every email is seen on several consecutive nightly runs.
The `Message ID` column holds the Gmail message ID (position derived from `HEADERS`, not hardcoded). Each run reads that column into a `Set` in one range read and
skips any message already there. There is no tracking tab — that column is the record.

Verification: run `sync()` twice in a row; the second run must log `added 0`. If that ever fails,
fix it before anything else. `audit()` checks the other direction - every email the search matches
is in the sheet - and separates `UNLOGGED` (gap) from `UNPARSED` (regex bug).

## Scope boundary

Deliberately small. Already considered and **rejected** — do not reintroduce:
confidence scores; a review queue or status column; a `Processed`/`Runs` tab; a backfill *scheduler* (`backfill()` is run by hand, and is not on a trigger);
a multi-vendor registry; error notification emails; DKIM verification; a list of the owner's own
bank account numbers or any interbank-transfer detection.

Unrecognised remarks are intentionally dumped raw (first 60 chars) with type `PAYMENT`.
Odd raw text is preferred over a guess.

## Adding a second bank later (eSewa, Khalti)

Copy `src/Nabil.js` to `src/Esewa.js`: its own `ESEWA_SEARCH`, `parseEsewa(body)` returning the same
object shape (`date, counterparty, direction, amount, type, balance, raw`), and its own `testEsewa()`
added to `test()`. Then loop the two in `sync()`. Do not build a registry or a base class - two
literal loops is less code than any abstraction over them.
