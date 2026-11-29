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
  4. Create the gitignored `src/Env.js`: `const OWN_WALLETS = ['<wallet>', '<wallet>'];`. Copy the values from `Env.gs` in the script editor. A push without this file deletes it from Apps Script, and every run then fails.

## Architecture

- `src/Code.js` holds the config constants and the entry points. The editor's Run button can't pass arguments, so every entry point takes none.
  - `TRANSACTION_SENDERS` lists the sender addresses every run reads. To add a sender, add a line, push, and run `firstTimeRun()` to pull in its history.
  - `parsersByDomain()` maps a sender's email domain to its parser. `nabilbank.com` and `esewa.com.np` have one so far. Adding a parser means a new file plus one line here.
  - `logTransactionsBetween(start, end)` reads the mail in that range from `TRANSACTION_SENDERS`, and skips every email whose ID is already in the Raw emails tab. It parses the rest, appends their transactions to the year tabs, then copies each email into Raw with its status. Re-running any range is safe.
    - A parser that throws, or returns a `date` that isn't a valid Date, marks only that email `Not recognised` and logs why. The rest of the run carries on.
  - `withScriptLock(work)` makes runs take turns. `logTransactionsBetween` and `parseRaw` hold the script lock, so a trigger and a hand-run can't interleave. A run that waits longer than `LOCK_WAIT_MS` (2 minutes) fails, and the next one catches up.
  - `dailyRun()` covers the last 7 days. Its trigger fires daily at `DAILY_RUN_HOUR`.
  - `monthlyRun()` covers the last 31 days. Its trigger fires on day `MONTHLY_RUN_DAY` at `MONTHLY_RUN_HOUR`.
  - `firstTimeRun()` is run by hand. It reads 10 years of history through `walkHistory`. Once a walk has finished, running it again after adding a sender pulls in that sender's history. A sender added while a walk is part way misses the stretch already walked.
  - `parseRaw()` is run by hand after a parser is added, or extended to recognise emails it missed. It re-parses every Raw email that isn't Parsed, from the saved text, without reading Gmail. Parsed rows are never re-parsed: to redo one, delete its year-tab row and set its Raw status to `Not recognised`.
  - `installTriggers()` is run by hand. It deletes every trigger in the project, then creates the daily and monthly ones.
- `src/HistoryWalk.js` holds `walkHistory(runnerName, visitRange)`, used by `firstTimeRun`.
  - It walks back `HISTORY_YEARS` in 30-day chunks.
  - It stops after about 5 minutes and saves how far it got in the Script Property `<runnerName>ReachedDate`.
  - Run the same runner again until the log says `Finished`. The property is cleared then.
- `src/GmailMessageReader.js` works only with Gmail and knows nothing about banks or the sheet.
  - `GmailMessageReader.fromSenders(senders)` builds a reader for specific senders. Each entry is either a full address or a bare domain. An empty list never searches Gmail.
  - `messagesBetween(start, end)` makes one `in:anywhere` search, padded by a day on each side, and pages until a page comes back empty. Each page starts after the threads already returned, because Gmail can return a short page; stepping by the page size skips mail.
  - Search returns whole threads, so it keeps only the messages whose own date is in the window and whose sender matches. It then drops duplicate IDs and sorts the rest oldest first.
- `src/RawEmailTab.js` owns the Raw emails tab: Date, Sender, Subject, Status, Email ID, Text.
  - Status is `Parsed`, `Not recognised` (the sender has a parser, but it found no transaction) or `No parser yet`. Rows that aren't Parsed are the to-do list for parsers.
  - Text keeps the first 49,000 characters of the plain body, because a cell holds 50,000. Parsers get exactly this text, on the first read and in `parseRaw()`.
  - The Email ID column is the record of what has been read.
- `src/NabilAlertParser.js` turns one Nabil alert body into a transaction, or `null` when the body isn't an alert. It marks eSewa loads into the owner's own wallets as `TRANSFER`. Their numbers are `OWN_WALLETS` in the gitignored `src/Env.js`. A new parser has the same shape: `parse(text)` returns `{date, account, counterparty, direction, amount, type, balance, remarks}` or `null`.
- `src/EsewaParser.js` reads eSewa's payment emails ("Thank you for the payment"): merchant, date, transaction code and amount. It uses `amountFrom` from `NabilAlertParser.js`.
  - eSewa sends no balance, so Balance is blank. The transaction code goes in Remarks.
  - The emails are HTML only, and Apps Script turns them into the plain text Raw keeps. The parser collapses whitespace, so it doesn't depend on how the table cells are separated.
  - eSewa's other emails, such as loads and money sent or received, stay `Not recognised` until the parser learns them.
- `src/TransactionSheet.js` owns the year tabs (`2025`, `2026`, …), one `TransactionSheet` per tab. `appendToYearTabs` splits transactions by the year of their date, and a tab is created with headers on first use.
  - `append` skips Email IDs already in the tab, then sorts the tab by date.
  - The column order lives in both `TRANSACTION_HEADERS` and `transactionRowOf`, so change them together.
  - The Email ID column is read by position, so new columns go to the right of it.
- `src/SheetRows.js` holds `firstAppendRow`, which adds rows before an append that would pass the end of a tab (a new tab has 1,000), and `textsBelowHeader`.
- `src/appsscript.json` sets the time zone to `Asia/Kathmandu`, and the trigger hour uses that zone. `atHour(1)` fires once a day at some point between 01:00 and 02:00.

Apps Script gotchas:
- All files in `src/` share one global scope. There is no `import` or `require`, and files call each other by bare name.
- Never define the same top-level name in two files. A duplicate `const` or `class` throws when the project loads, and a duplicate `function` silently replaces the other one. Generic helper names such as `dateAt` or `amountFrom` are the likeliest to clash when a parser is added. This lists any duplicates: `grep -h -o -E "^(function|const|class|let|var) [A-Za-z_][A-Za-z0-9_]*" src/*.js | awk '{print $2}' | sort | uniq -d`.
- Use another file's `const` or `class` only inside functions. At the top level, it depends on the order the files load in.
- Each execution is capped at about 6 minutes.
- Text from emails is untrusted. Write every string that comes from an email to a sheet through `plainText()` (`src/SheetText.js`). It stores values that start with `=`, `+`, `-` or `@` as text, so a crafted subject can't run as a formula such as `IMPORTDATA`.

## Conventions

- Source files contain no comments, including `ponytail:` notes. Names and small functions carry the meaning. Caveats go in chat.
- Keep personal values, such as wallet and account numbers, out of the repo. Put them in the gitignored `src/Env.js`, which clasp still pushes. Docs and commit messages use made-up examples.

## Status (2026-11-29)

Every run reads mail from the senders in `TRANSACTION_SENDERS` and copies each new email into the Raw emails tab. Each email goes to the parser for its sender's domain, and its transaction lands in that year's tab. The old `Transactions` tab is no longer written, and the year tabs are filled by running `firstTimeRun()`.

Nabil has a parser, and eSewa has one for payments. The owner uses eSewa, Khalti, NIMB and Nabil. Parsers still to write, in this order:
1. The rest of `esewa.com.np`: loads, money sent and received, and withdrawals to a bank. eSewa payment emails use Gregorian dates.
2. `nimb.com.np`, plus `nibl.com.np`: NIBL merged into NIMB in 2023, so it is the same account

Left out of `TRANSACTION_SENDERS` on purpose:
- Khalti, which sends payment codes, not receipts.
- `sys-alert@nabilbank.com`, which sends fixed deposit receipts. The savings debit already arrives as a Nabil alert.
- Standard Chartered, an old account.
- Shops and subscriptions. The same purchase already shows up as a bank or wallet debit, so they would count it twice.

The Senders tab and `scanSenders()` were removed on 2026-11-19, because the senders are known. The tab can be deleted from the sheet.

Write each parser against real texts from the Raw emails tab. Two things to settle on the way:
- Whether a sender writes dates in Bikram Sambat. A parser's `date` must be the Gregorian one.
- Mark both sides of a move between the owner's own accounts as `TRANSFER`, as Nabil does for loads into the owner's eSewa wallets, so the move isn't counted as spending twice.

The first version was deleted on 2026-09-02. You can read it at commit `b431658`. It used the same nine columns in the same order.
