# nabil-txn-logger

Logs Nabil Bank transaction alert emails into a Google Sheet, nightly.

## Setup

1. `npm install`
2. `npx clasp login`
3. Enable the Apps Script API: https://script.google.com/home/usersettings
4. Create a Google Sheet → `Extensions → Apps Script` → name it → copy the script ID from
   Project Settings.
5. Create `.clasp.json` (gitignored):
   ```json
   { "scriptId": "YOUR_SCRIPT_ID", "rootDir": "src" }
   ```
6. `npm run push`

If `appsscript.json` changed, clasp prompts to confirm the overwrite and `npm run push` will
appear to hang — run `npx clasp push -f` instead.

## Layout

```
Gmail ──> EmailFetcher ──> SingleDayExecutor ──> TransactionSheet
              (from,          (one day,               (schema,
           start, end)      the only writer)        reads, writes)
                                  ^
                                  │
                    Code.js: sync() cron · backfill() · audit()
```

| File | Concern |
|------|---------|
| [src/Code.js](src/Code.js) | entry points you run from the editor, plus personal config |
| [src/EmailFetcher.js](src/EmailFetcher.js) | Gmail queries and date windows |
| [src/SingleDayExecutor.js](src/SingleDayExecutor.js) | messages → rows. The only writer. `runDay()` redoes a single day. |
| [src/TransactionSheet.js](src/TransactionSheet.js) | sheet schema, dedupe read, `setup`, `reset` |
| [src/NabilEmailExtractor.js](src/NabilEmailExtractor.js) | the Nabil parser and its fixtures. One file per bank. |

## Run order (Apps Script editor)

| Function  | When | Expect |
|-----------|------|--------|
| `test()`  | after any parser change | `nabil 6/6 passed`, then `all passed` |
| `setup()` | once | creates the `Transactions` tab, headers, formats, daily 01:00 trigger |
| `sync()`  | nightly, automatic | `added N` |
| `sync()`  | immediately again | `added 0` — the dedupe check |
| `reset()` | while iterating on the parser | deletes data rows, keeps the header |
| `backfill('2020-01-01')` | once, for history | `added N in 2020/01/01..2026/08/25` |
| `runDay('2026-08-24')` | to redo one day after a parser fix | `2026/08/24: added N` |
| `audit()` | after a backfill | `N emails matched, N logged, 0 missing` |

`audit()` re-walks the same search read-only and reports anything missing from the sheet — `UNLOGGED`
(never imported) or `UNPARSED` (the regex missed a real alert, i.e. a bug). It only covers whatever
`audit()` takes the same optional date argument as `backfill()`.

`sync()` asks for Gmail + Sheets authorisation on its first manual run.

## Backfill

One Gmail query for the whole range:

```
backfill('2020-01-01')                  // that date until the oldest row already logged
backfill('2020-01-01', '2021-01-01')    // an explicit window
backfill()                              // last 2 years
```

If it dies on the 6 minute execution cap, run it again — each page is written before the next is
fetched, and with no `end` argument the range stops at the oldest row already in the sheet, so a
re-run resumes rather than re-reading what it already did.

Then `audit()` — same date argument — to confirm nothing was missed.
