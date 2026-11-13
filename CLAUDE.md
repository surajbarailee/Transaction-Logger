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
  - `firstTimeRun()` is run by hand. It imports 10 years of history through `walkHistory`, then sorts the tab by date.
  - `scanSenders()` is run by hand. It searches the last 10 years of Gmail for any of `TRANSACTION_WORDS` and records, for each sender, how many matching emails it sent, in the Senders tab. A fresh scan resets the counts and keeps the ticks.
  - `installTriggers()` is run by hand. It deletes every trigger in the project, then creates the daily and monthly ones.
- `src/HistoryWalk.js` holds `walkHistory(runnerName, visitRange)`, used by both `firstTimeRun` and `scanSenders`.
  - It walks back `HISTORY_YEARS` in 30-day chunks.
  - It stops after about 5 minutes and saves how far it got in the Script Property `<runnerName>ReachedDate`.
  - Run the same runner again until the log says `Finished`. The property is cleared then.
- `src/GmailMessageReader.js` works only with Gmail and knows nothing about banks or the sheet. Build it with one of two factories:
  - `GmailMessageReader.fromSenders(senders)` reads mail from specific senders. Each entry is either a full address or a bare domain. An empty list never searches Gmail.
  - `GmailMessageReader.containingAnyOf(words)` reads mail containing any of the words, leaving out Spam, Sent and Chats.
  - `messagesBetween(start, end)` makes one `in:anywhere` search, padded by a day on each side, and pages until a page comes back empty.
  - Search returns whole threads, so it keeps only the messages whose own date is in the window and whose sender matches. It then drops duplicate IDs and sorts the rest oldest first.
- `src/SenderTab.js` owns the Senders tab.
  - Columns: Sender, Name, Emails, Latest subject, First seen, Last seen, and a `Transactions?` checkbox.
  - Rows are sorted by email count, and the owner ticks the real transaction senders.
  - Each update rewrites the whole tab and carries every tick over to the sender's new row.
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
- Text from emails is untrusted. Write every string that comes from an email to a sheet through `plainText()` (`src/SheetText.js`). It stores values that start with `=`, `+`, `-` or `@` as text, so a crafted subject can't run as a formula such as `IMPORTDATA`.

## Conventions

- Source files contain no comments, including `ponytail:` notes. Names and small functions carry the meaning. Caveats go in chat.

## Status (2026-11-13)

Nabil alerts now go all the way from Gmail to the `Transactions` tab, and every run skips emails whose Gmail message ID is already logged. There are three runners:
- `dailyRun()` covers 7 days.
- `monthlyRun()` covers 31 days.
- `firstTimeRun()` imports up to 10 years of history.

`scanSenders()` is step 1 of the planned move away from a hard-coded sender list. The owner's decisions for the next steps:
- A Raw emails tab holds a copy of every email from a ticked sender. Each row has the date, sender, subject, text, Email ID, and a status of Parsed or No parser yet.
- A parse step routes each raw email to its sender's parser. Emails with no parser yet wait in Raw, and that list is the to-do list for writing new parsers.
- Transactions go into one tab per year (`2024`, `2025`, …) instead of the single `Transactions` tab. The plan is to rebuild them by re-running the import rather than writing a migration.

Until then, `TRANSACTION_SENDERS` and the Nabil parser drive the runners.

The first version was deleted on 2026-09-02. You can read it at commit `b431658`. It used the same nine columns in the same order, so a `Transactions` tab it left behind still works with this code.
