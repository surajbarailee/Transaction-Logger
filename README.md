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
| [src/SingleDayExecutor.js](src/SingleDayExecutor.js) | one day → rows. The only writer. |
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
| `backfill()` | once, repeatedly, for history | `added N before <date> - run backfill() again`, eventually `backfill complete` |
| `audit()` | after a backfill | `N emails matched, N logged, 0 missing` |

`audit()` re-walks the same search read-only and reports anything missing from the sheet — `UNLOGGED`
(never imported) or `UNPARSED` (the regex missed a real alert, i.e. a bug). It only covers whatever
`audit()` takes the same optional date argument as `backfill()`.

`sync()` asks for Gmail + Sheets authorisation on its first manual run.

## Backfill

`sync()` only covers the last week. For history, run `backfill()` — repeatedly, until it says
complete. No code change, no query editing.

```
backfill()                 // last 2 years
backfill('2023-04-01')     // back to a date you choose
```

It walks backwards a day at a time from the oldest row already in the sheet and stops itself at
4.5 minutes, before Apps Script kills the run at 6. Each run resumes where the last one stopped.

```
added 289, reached 2025/02/11 - run backfill() again
backfill complete back to 2023/04/01, added 96
```

Then `audit()` — same date argument — to confirm nothing was missed.
