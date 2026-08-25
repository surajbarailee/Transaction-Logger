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

- [src/Code.js](src/Code.js) - sheet + Gmail plumbing, bank-agnostic
- [src/Nabil.js](src/Nabil.js) - the Nabil extractor and its fixtures. One file per bank.

## Columns

`Date | Account | To / From | Direction | Amount | Type | Balance | Remarks | Message ID`

`Remarks` is the bank's remarks field verbatim, so anything `To / From` drops — a note typed at
payment time, a reference number — is still there. `Message ID` is the dedupe key; column positions
are derived from `HEADERS`, so inserting a column will not break it.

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
`NABIL_SEARCH` currently matches, so audit a backfill *before* restoring `newer_than:7d`.

`sync()` asks for Gmail + Sheets authorisation on its first manual run.

## Backfill

`sync()` only looks at the last 7 days. To import everything older, run `backfill()` — repeatedly,
until it logs `backfill complete`. No code change, no query editing.

Each run walks *backwards* from the oldest row already in the sheet, so a run killed by the
6 minute execution cap resumes exactly where it stopped rather than restarting at today's email.
That is the whole reason it is a separate function from `sync()`.

```
added 312 before 2026/08/26 - run backfill() again
added 289 before 2026/04/02 - run backfill() again
backfill complete, nothing older than 2024/11/18
```

Then `audit()` to confirm nothing was missed.
