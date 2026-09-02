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
7. In the Apps Script editor (`npm run open`), run `setup()` once — creates the `Transactions`
   tab, headers, formats, and a daily 01:00 trigger for `sync()`.

If `appsscript.json` changed, clasp prompts to confirm the overwrite and `npm run push` will
appear to hang — run `npx clasp push -f` instead.

## Layout

```
Gmail ──> EmailFetcher ──> Code.js: sync() ──> TransactionSheet
           (from,                                (schema,
        start, end)                           reads, writes)
```

| File | Concern |
|------|---------|
| [src/Code.js](src/Code.js) | `sync()` — the nightly job — plus personal config |
| [src/EmailFetcher.js](src/EmailFetcher.js) | Gmail queries and date windows |
| [src/TransactionSheet.js](src/TransactionSheet.js) | sheet schema, dedupe read, `setup` |
| [src/NabilEmailExtractor.js](src/NabilEmailExtractor.js) | the Nabil parser. One file per bank. |

## Running it

| Function  | When | Expect |
|-----------|------|--------|
| `setup()` | once | creates the `Transactions` tab, headers, formats, daily 01:00 trigger |
| `sync()`  | nightly, automatic | `added N` |
| `sync()`  | immediately again | `added 0` — the dedupe check |

`sync()` asks for Gmail + Sheets authorisation on its first manual run.
