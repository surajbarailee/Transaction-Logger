# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Transaction Logger

A personal tool. The owner pays mostly through online banking and wallets and wants to see where the money goes. Every night it reads that day's Gmail, picks out the transaction alert emails, and records each transaction as a row in a Google Sheet.

It is a Google Apps Script project (V8) bound to that sheet. You edit it locally and upload it with clasp. There is no server and no build step.

## Commands

- `npm run push` uploads `src/` to Apps Script. `npm run watch` pushes on every save.
- `npm run open` opens the script editor. Run functions there. `Logger.log` output appears in the Execution log, and trigger runs are listed on the Executions page.
- When `src/appsscript.json` has changed, clasp waits for a confirmation and `npm run push` looks stuck. Use `npx clasp push -f` instead.
- `clasp run` and `npm run logs` need a linked GCP project. None is set up: `.clasp.json` has no `projectId`.
- There is no build, lint, or test setup. Don't add tests. `@types/google-apps-script` and `jsconfig.json` exist only for editor autocomplete.
- On a fresh clone:
  1. Run `npm install` and `npx clasp login`.
  2. Turn on the Apps Script API at https://script.google.com/home/usersettings.
  3. Create the gitignored `.clasp.json`: `{ "scriptId": "<id>", "rootDir": "src" }`.

## Architecture

- `src/Code.js` holds the config constants and the entry points.
  - `installTrigger()` is run by hand. It replaces any trigger for `run` with a daily one at `DAILY_RUN_HOUR`.
  - `run()` is the nightly job. It asks `GmailMessageReader` for the mail from `TRANSACTION_SENDERS` sent during `[now - LOOKBACK_MS, now)`.
- `src/GmailMessageReader.js` works only with Gmail and knows nothing about banks or the sheet.
  - An email counts as a transaction email because of its sender. Each sender entry is either a full address or a bare domain.
  - `messagesBetween(start, end)` makes one `in:anywhere` search, padded by a day on each side, and pages until a page comes back empty.
  - Search returns whole threads, so it keeps only the messages whose own date is in the window and whose sender matches. It then drops duplicate IDs and sorts the rest oldest first.
- `src/appsscript.json` sets the time zone to `Asia/Kathmandu`, and the trigger hour uses that zone. `atHour(1)` fires once a day at some point between 01:00 and 02:00.

Apps Script gotchas:
- All files in `src/` share one global scope. There is no `import` or `require`, and files call each other by bare name.
- Never define the same top-level name in two files. A duplicate `const` or `class` throws when the project loads, and a duplicate `function` silently replaces the other one.
- Use another file's `const` or `class` only inside functions. At the top level, it depends on the order the files load in.
- Each execution is capped at about 6 minutes.

## Conventions

- Source files contain no comments, including `ponytail:` notes. Names and small functions carry the meaning. Caveats go in chat.

## Status (2026-11-07)

The project is mid-rebuild. A working Nabil-only version was deleted on 2026-09-02. It had a regex parser, a `Transactions` tab, dedupe on message ID, and `backfill`/`audit`. You can read it at commit `b431658`. For example, `git show b431658:src/NabilEmailExtractor.js` shows the alert email format and sample bodies.

- Built:
  - `installTrigger()`
  - `GmailMessageReader`
  - `run()`, which fetches the last 24 h of mail from `txn-alert@nabilbank.com` and only logs the count
- Not built yet:
  - parsing an email into date, amount, in/out, counterparty and balance
  - writing rows to the sheet
  - any sender beyond Nabil, such as eSewa or Khalti
  - dedupe

Until dedupe exists, the 24 h window has to be exact. A run that fires late or fails skips mail, and a run that fires early reads some mail twice. The old version handled this with a 7-day window plus the message-ID check.
