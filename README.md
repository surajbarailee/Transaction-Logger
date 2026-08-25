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

## Run order (Apps Script editor)

| Function  | When | Expect |
|-----------|------|--------|
| `test()`  | after any parser change | `nabil 6/6 passed`, then `all passed` |
| `setup()` | once | creates the `Transactions` tab, headers, formats, daily 01:00 trigger |
| `sync()`  | nightly, automatic | `added N` |
| `sync()`  | immediately again | `added 0` — the dedupe check |
| `reset()` | while iterating on the parser | deletes data rows, keeps the header |

`sync()` asks for Gmail + Sheets authorisation on its first manual run.

## Manual backfill

Widen the window in `NABIL_SEARCH` in [src/Nabil.js](src/Nabil.js) — `newer_than:7d` → `newer_than:90d` —
push, run `sync()` a few times by hand, then change it back. Deduplication makes re-runs safe.
