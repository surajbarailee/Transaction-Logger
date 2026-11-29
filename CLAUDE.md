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
  4. Create the gitignored `src/Env.js` with three constants: `OWN_WALLETS` (eSewa wallet numbers), `OWN_ACCOUNTS` (bank account numbers) and `OWN_NAME`. Copy it from `Env.gs` in the script editor. A push without this file deletes it from Apps Script, and every run then fails.

## Architecture

- `src/Code.js` holds the config constants and the entry points. The editor's Run button can't pass arguments, so every entry point takes none.
  - `TRANSACTION_SENDERS` lists the sender addresses every run reads. To add a sender, add a line, push, and run `firstTimeRun()` to pull in its history.
  - `parsersByDomain()` maps a sender's email domain to its parser: Nabil, eSewa, and NIMB for both `nimb.com.np` and `nibl.com.np`. Every parser gets one `Owner`. Adding a parser means a new file plus one line here.
  - `logTransactionsBetween(start, end)` reads the mail in that range from `TRANSACTION_SENDERS`, and skips every email whose ID is already in the Raw emails tab. It parses the rest, appends their transactions to the Spending and Income tabs, then copies each email into Raw with its status. Re-running any range is safe.
    - A parser that throws, or returns a `date` that isn't a valid Date, marks only that email `Not recognised` and logs why. The rest of the run carries on.
  - `withScriptLock(work)` makes runs take turns. `logTransactionsBetween` and `reparseSavedEmails` hold the script lock, so a trigger and a hand-run can't interleave. A run that waits longer than `LOCK_WAIT_MS` (2 minutes) fails, and the next one catches up.
  - `dailyRun()` covers the last 7 days. Its trigger fires daily at `DAILY_RUN_HOUR`.
  - `monthlyRun()` covers the last 31 days. Its trigger fires on day `MONTHLY_RUN_DAY` at `MONTHLY_RUN_HOUR`.
  - `firstTimeRun()` is run by hand. It reads 10 years of history through `walkHistory`. Once a walk has finished, running it again after adding a sender pulls in that sender's history. A sender added while a walk is part way misses the stretch already walked.
  - `reparseSavedEmails()` is run by hand after a parser is added, or extended to recognise emails it missed. It re-parses every Raw email from the saved text, without reading Gmail, and adds any transaction its tab is missing. Running it again adds nothing.
  - `reparseTabs()` is run by hand after a parser changes how it labels transactions. It re-parses every row in Spending and Income from its saved Raw text and overwrites that row's seven columns in place, then sorts and formats the tab. It never adds or removes rows. A row whose email no longer parses, or parses into the other direction, keeps its values. Columns to the right of Email ID are untouched. Running it again is safe.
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
  - Text keeps the first 49,000 characters of the plain body, because a cell holds 50,000. Parsers get exactly this text, on the first read and in `reparseSavedEmails()`.
  - The Email ID column is the record of what has been read.
- Every parser has the same shape: `parse(text, receivedAt)` returns `{date, account, counterparty, direction, amount, type, remarks}` or `null`. `receivedAt` is the email's own date, for formats that carry none. Each parser collapses whitespace first, so line breaks in the saved text don't matter.
  - `type` is `TRANSFER` for a move between the owner's own accounts and `PAYMENT` for everything else, in or out. `direction` says which way the money went and picks the tab: `OUT` goes to Spending, `IN` to Income.
  - A counterparty comes from an ordered list of `[pattern, nameOf]` rules (`namedCounterparty` in `src/ParserText.js`). A row that matches no rule gets the first 60 characters of the bank's text.
  - Loads into Khalti are `PAYMENT`: Khalti sends no receipts, so the load is the only record of that spending.
- `src/Owner.js` decides what belongs to the owner, from `OWN_WALLETS`, `OWN_ACCOUNTS` and `OWN_NAME` in `src/Env.js`. `isIn(counterparty)` matches an own account number, the full name, or a name cut short at the end of the text (at least 8 characters, as banks truncate it). Only test the extracted counterparty, never the whole bank text: Nabil's text also carries the owner's own source account.
- `src/ParserText.js` holds the shared helpers: `amountFrom`, `localDate`, `bankNameOf` (a few SWIFT codes, the rest shown as is), `asPayment`, `asTransfer` and `namedCounterparty`.
- `src/NabilAlertParser.js` reads Nabil alerts. QR payments name the merchant. Own transfers are eSewa loads into `OWN_WALLETS`, transfers to `OWN_ACCOUNTS` or to the owner's name, and fixed deposit funding and closure.
- `src/EsewaParser.js` reads four eSewa formats. The transaction code goes in Remarks.
  - Payment ("Thank you for the payment"): `OUT` to the merchant.
  - Bank load ("Your fund load from bank"): `IN`, always `TRANSFER`, because only the owner's own bank account can be linked.
  - Fund transfer ("You have transferred"): `OUT` to a wallet number or a name, `TRANSFER` when it is the owner's.
  - Withdraw to bank ("Account Name : … Account Number :"): `OUT` to that account. It has no date, so it uses `receivedAt`.
  - One-time codes, promotions and the partial refund notice stay `Not recognised`.
- `src/NimbAlertParser.js` reads NIMB alerts, and NIBL ones from before the merger, which use the same format. A USD account shows as `NIMB USD`. Amounts can lack a leading zero (`USD .06`). The rules turn the bank's text into names such as `Cash withdrawal`, `ATM charge`, `IPS fee` (the 2-rupee debit on each incoming IPS transfer), `Card fee`, card merchants, dividend payers, `Remittance` and `Khalti wallet`.
- `src/TransactionSheet.js` owns the `Spending` and `Income` tabs, one `TransactionSheet` per tab, each covering every year. `SPENDING_TAB` and `INCOME_TAB` hold each tab's name, direction and headers. `appendToTabs` sends `OUT` transactions to Spending and `IN` ones to Income, and a tab is created with its headers on first use.
  - Both tabs have the same seven columns: Date, Amount, account, counterparty, Type, Remarks, Email ID. Spending calls the account and counterparty `Source` and `Paid to`. Income calls them `Account` and `From`. Direction and Balance aren't written.
  - `append` skips Email IDs already in the tab, then sorts the tab newest first and formats it.
  - `transactions()` reads Date, Amount, account and Type back for the summary.
  - `format()` sets the header, column widths, row banding, the date and money formats, and one conditional formatting rule: `TRANSFER` rows grey italic. It replaces the tab's conditional formatting rules, so a rule added by hand is lost on the next run.
  - `refresh(transactionOf)` backs `reparseTabs()`. Rows it leaves as they are go back through `plainText()`, so a remark that starts with `=` can't turn into a formula.
  - The column order lives in the tab headers, the `*_COLUMN` constants, `TRANSACTION_COLUMN_WIDTHS`, `transactionRowOf` and `transactions()`, so change them together.
  - The Email ID column is read by position, so new columns go to the right of it.
- `src/SpendingSummary.js` owns the `Monthly spending` tab, the first tab in the sheet. `writeSpendingSummary` rebuilds it from the Spending tab after the daily and monthly runs, `reparseSavedEmails()`, `reparseTabs()`, and a finished `firstTimeRun()`.
  - Spending is every row in the Spending tab whose type is `PAYMENT`, so transfers between the owner's accounts are left out. Cash withdrawals, fees, Khalti loads, and money sent or lent to people count.
  - One row per month, newest first, with a column per account in `SUMMARY_ACCOUNTS`, an NPR total, and `NIMB USD` in its own column, because dollars can't be added to rupees. An account missing from `SUMMARY_ACCOUNTS` is left out.
  - `spendingRows(transactions)` is the pure part: rows of transactions in, summary rows out.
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

Every run reads mail from the senders in `TRANSACTION_SENDERS` and copies each new email into the Raw emails tab. Each email goes to the parser for its sender's domain, and its transaction lands in the Spending tab (money out) or the Income tab (money in). On 2026-11-29 these two tabs replaced the year tabs, which mixed both directions across nine columns. One `reparseSavedEmails()` fills them from the saved emails. The year tabs and the older `Transactions` tab are no longer written and can be deleted from the sheet.

Nabil, eSewa and NIMB (with NIBL) all have parsers. On 2026-11-29 the history import read 4,000 emails back to 2016: 3,961 are Parsed, and the 39 `Not recognised` are promotions, one-time codes, card notices and a partial refund notice with no refund amount. All three senders write Gregorian dates. The owner uses eSewa, Khalti, NIMB and Nabil, and Khalti has no parser on purpose.

Left out of `TRANSACTION_SENDERS` on purpose:
- Khalti, which sends payment codes, not receipts.
- `sys-alert@nabilbank.com`, which sends fixed deposit receipts. The savings debit already arrives as a Nabil alert.
- Standard Chartered, an old account.
- Shops and subscriptions. The same purchase already shows up as a bank or wallet debit, so they would count it twice.

The Senders tab and `scanSenders()` were removed on 2026-11-19, because the senders are known. The tab can be deleted from the sheet.

Change a parser against real texts from the Raw emails tab, then push and run `reparseTabs()` so existing rows pick up the change. The Raw tab can be read without downloading it, through the sheet's `gviz/tq?tqx=out:html` query URL.

The first version was deleted on 2026-09-02. You can read it at commit `9ab6af9`. It used the nine columns the year tabs later had.
