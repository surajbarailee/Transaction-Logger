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

- `src/Code.js` holds the config constants and the entry points. The editor's Run button can't pass arguments, so every entry point is a no-argument wrapper around `logTransactionsBetween(start, end)`.
  - `logTransactionsBetween(start, end)` reads the mail from `TRANSACTION_SENDERS` in that range. It skips every email whose ID is already in the sheet, parses the rest, and appends one row each. Re-running any range is safe. An alert it can't parse is logged and skipped, and a later run over the same range tries it again.
  - `dailyRun()` covers the last 7 days. Its trigger fires daily at `DAILY_RUN_HOUR`.
  - `monthlyRun()` covers the last 31 days. Its trigger fires on day `MONTHLY_RUN_DAY` at `MONTHLY_RUN_HOUR`.
  - `firstTimeRun()` is run by hand. It walks back 10 years in 30-day chunks.
    - It stops after about 5 minutes and saves how far it got in the Script Property `firstTimeRunReachedDate`.
    - Run it again until the log says `Finished`. It then clears that property and sorts the tab by date.
  - `installTriggers()` is run by hand. It deletes every trigger in the project, then creates the daily and monthly ones.
- `src/GmailMessageReader.js` works only with Gmail and knows nothing about banks or the sheet.
  - An email counts as a transaction email because of its sender. Each sender entry is either a full address or a bare domain.
  - `messagesBetween(start, end)` makes one `in:anywhere` search, padded by a day on each side, and pages until a page comes back empty.
  - Search returns whole threads, so it keeps only the messages whose own date is in the window and whose sender matches. It then drops duplicate IDs and sorts the rest oldest first.
- `src/NabilAlertParser.js` turns one Nabil alert body into a transaction, or `null` when the body isn't an alert. `OWN_WALLETS` in `Code.js` marks eSewa loads into the owner's own wallets as `TRANSFER`. Today `logTransactionsBetween` passes every message to this parser.
- `src/TransactionSheet.js` owns the `Transactions` tab. On first use it creates the tab with headers. It reads the logged email IDs and appends rows.
  - The column order lives in both `TRANSACTION_HEADERS` and `rowOf`, so change them together.
  - The Email ID column is the only record of what has been logged. It is read by position, so new columns go to the right of it.
- `src/appsscript.json` sets the time zone to `Asia/Kathmandu`, and the trigger hour uses that zone. `atHour(1)` fires once a day at some point between 01:00 and 02:00.

Apps Script gotchas:
- All files in `src/` share one global scope. There is no `import` or `require`, and files call each other by bare name.
- Never define the same top-level name in two files. A duplicate `const` or `class` throws when the project loads, and a duplicate `function` silently replaces the other one.
- Use another file's `const` or `class` only inside functions. At the top level, it depends on the order the files load in.
- Each execution is capped at about 6 minutes.

## Conventions

- Source files contain no comments, including `ponytail:` notes. Names and small functions carry the meaning. Caveats go in chat.

## Status (2026-11-13)

Nabil alerts now go all the way from Gmail to the `Transactions` tab, and every run skips emails whose Gmail message ID is already logged. There are three runners:
- `dailyRun()` covers 7 days.
- `monthlyRun()` covers 31 days.
- `firstTimeRun()` imports up to 10 years of history.

Not built yet: any sender beyond Nabil, such as eSewa or Khalti. Each one needs:
- its alert address in `TRANSACTION_SENDERS`
- its own parser
- a way for `logTransactionsBetween` to send each message to the right parser

The first version was deleted on 2026-09-02. You can read it at commit `b431658`. It used the same nine columns in the same order, so a `Transactions` tab it left behind still works with this code.
